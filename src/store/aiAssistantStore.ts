import { create } from 'zustand';
import {
  clearAiAssistantHistory,
  loadAiAssistantHistory,
  saveAiAssistantHistory,
  sendAiAssistantFeedback,
  streamAiAssistantReply,
  type AiAssistantChatRequest,
} from '../services/aiAssistant';
import {
  clearCachedAiAssistantMessages,
  createAiAssistantConversation,
  deleteAiAssistantConversation,
  getAiAssistantImportState,
  importAiAssistantHistory,
  isAiAssistantConversationsUnsupported,
  listAiAssistantConversations,
  listAiAssistantMessages,
  loadCachedAiAssistantConversations,
  recordAiAssistantAction,
  loadCachedAiAssistantMessages,
  saveCachedAiAssistantConversations,
  saveCachedAiAssistantMessages,
  setAiAssistantImportState,
} from '../services/aiAssistantConversations';
import {
  buildRequestMessages,
  createAiAssistantMessage,
  describeAiAssistantError,
} from '../utils/aiAssistant';
import {
  adoptAiAssistantServerIds,
  createAiAssistantUuid,
  mergeAiAssistantServerMessages,
} from '../utils/aiAssistantConversations';
import {
  insertAiAssistantStreamedCard,
  stripAiAssistantCardLines,
} from '../utils/aiAssistantParts';
import type {
  AiAssistantCardAction,
  AiAssistantContextStatuses,
  AiAssistantConversation,
  AiAssistantFeedbackRating,
  AiAssistantMessage,
} from '../types/aiAssistant';
import type { AiAssistantUiPart } from '../types/aiAssistantUi';
import type { ApiError } from '../types';
import { forgetAiAssistantStatus } from '../services/aiAssistantConsent';
import { isAiAssistantConsentRequiredError } from '../utils/aiAssistantConsent';

/**
 * local: one conversation kept on the phone, for a backend from before
 * server conversations. server: many conversations kept on the server, with
 * the phone as a cache.
 */
export type AiAssistantMode = 'unknown' | 'local' | 'server';

/** How long Deshacer stays before a conversation is deleted for good. */
export const AI_ASSISTANT_DELETE_UNDO_MS = 5000;

type PendingDeletion = {
  conversation: AiAssistantConversation;
  index: number;
  memories: 'keep' | 'delete';
};

type AiAssistantState = {
  userId: string | null;
  mode: AiAssistantMode;
  messages: AiAssistantMessage[];
  isSending: boolean;
  isHydrated: boolean;
  /** Message shown under the conversation when the last request failed. */
  errorMessage: string | null;
  /** How each context source fared for the last answer; null before the first answer. */
  lastContext: AiAssistantContextStatuses | null;
  /** The assistant message still receiving text; not saved until it is complete. */
  streamingMessageId: string | null;
  /** The answer being typed out on screen; older answers show whole. */
  animatedMessageId: string | null;

  /** Server mode: the client's conversations, newest first. */
  conversations: AiAssistantConversation[];
  conversationsCursor: string | null;
  isLoadingConversations: boolean;
  /** Server mode: the open conversation; null for a new one not yet created. */
  activeConversationId: string | null;
  /** Server mode: id of the oldest loaded message when there are older ones. */
  olderMessagesBefore: string | null;
  isLoadingMessages: boolean;
  /** A conversation waiting out its Deshacer before it is deleted. */
  pendingDeletion: PendingDeletion | null;

  hydrate: (userId: string) => Promise<void>;
  send: (text: string) => Promise<void>;
  retry: () => Promise<void>;
  /** Local mode only: empties the conversation kept on the phone. */
  clear: () => Promise<void>;
  /** Called by the bubble once the typed-out answer is fully shown. */
  finishAnimation: (messageId: string) => void;
  /**
   * Thumbs up or down on an answer. Shown at once; taken back if the backend
   * does not accept it. Tapping the same rating again does nothing.
   */
  rate: (messageId: string, rating: AiAssistantFeedbackRating) => Promise<void>;

  refreshConversations: () => Promise<void>;
  loadMoreConversations: () => Promise<void>;
  /** Opens a conversation, or a new one with null. */
  openConversation: (conversationId: string | null) => Promise<void>;
  loadOlderMessages: () => Promise<void>;
  /** Reads the open conversation's newest messages again, e.g. after a call. */
  refreshActiveConversation: () => Promise<void>;
  /** Hides it now and deletes it once Deshacer runs out. */
  scheduleDelete: (conversationId: string, memories: 'keep' | 'delete') => void;
  undoDelete: () => void;
  /** After a change elsewhere (shared, renamed): updates one row. */
  patchConversation: (conversationId: string, change: Partial<AiAssistantConversation>) => void;
  /**
   * Keeps what the client did with a proposal card on its message, so the
   * card shows it later, and sends the record to the backend.
   */
  recordCardAction: (
    messageId: string,
    entry: Omit<AiAssistantCardAction, 'at'>,
  ) => void;
};

const oneLine = (text: string, max: number) => {
  const line = stripAiAssistantCardLines(text).replace(/\s+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
};

export const useAiAssistantStore = create<AiAssistantState>((set, get) => {
  // Bumped whenever the conversation on screen is replaced (account change,
  // clear, another conversation) so a late response never lands in a
  // conversation it doesn't belong to.
  let epoch = 0;
  let activeRequest: AbortController | null = null;
  let deleteTimer: ReturnType<typeof setTimeout> | null = null;

  const cancelActiveRequest = () => {
    activeRequest?.abort();
    activeRequest = null;
  };

  const persist = () => {
    const { userId, messages, mode, activeConversationId } = get();
    if (!userId) return;
    if (mode === 'server') {
      if (activeConversationId) {
        void saveCachedAiAssistantMessages(userId, activeConversationId, messages);
      }
      return;
    }
    void saveAiAssistantHistory(userId, messages);
  };

  const persistConversations = () => {
    const { userId, conversations } = get();
    if (userId) void saveCachedAiAssistantConversations(userId, conversations);
  };

  /** Moves a conversation to the top with what just happened in it. */
  const touchConversation = (conversationId: string, change: Partial<AiAssistantConversation>) => {
    set((state) => {
      const current = state.conversations.find((entry) => entry.id === conversationId);
      const updated: AiAssistantConversation = {
        id: conversationId,
        title: null,
        messageCount: 0,
        lastMessageAt: null,
        createdAt: new Date().toISOString(),
        preview: null,
        shared: false,
        ...current,
        ...change,
      };
      return {
        conversations: [
          updated,
          ...state.conversations.filter((entry) => entry.id !== conversationId),
        ],
      };
    });
    persistConversations();
  };

  /**
   * Uploads the history the phone kept before server conversations, once.
   * The import id is kept so a retried upload is stored once. Returns
   * whether a conversation was added.
   */
  const importLocalHistory = async (userId: string): Promise<boolean> => {
    const state = await getAiAssistantImportState(userId);
    if (state.done) return false;
    const importId = state.importId ?? createAiAssistantUuid();
    const local = await loadAiAssistantHistory(userId);
    if (!local.some((message) => message.status === 'sent' && message.content.trim())) {
      await setAiAssistantImportState(userId, { importId, done: true });
      return false;
    }
    await setAiAssistantImportState(userId, { importId, done: false });
    try {
      await importAiAssistantHistory(importId, local);
      await setAiAssistantImportState(userId, { importId, done: true });
      await clearAiAssistantHistory(userId);
      return true;
    } catch {
      // Kept on the phone; the next launch tries again with the same id.
      return false;
    }
  };

  // Sends the question as it stands; the last delivered message must be the user's.
  const requestReply = async () => {
    const { mode, messages, activeConversationId } = get();
    let chatRequest: AiAssistantChatRequest;
    let questionId: string | null = null;
    if (mode === 'server') {
      const question = [...messages].reverse().find((message) => message.role === 'user');
      if (!question || !activeConversationId) return;
      questionId = question.id;
      chatRequest = {
        conversationId: activeConversationId,
        message: question.content.trim(),
        // The local id, so a retried question is stored once on the server.
        clientMessageId: question.id,
      };
    } else {
      const requestMessages = buildRequestMessages(messages);
      if (requestMessages.length === 0) return;
      chatRequest = requestMessages;
    }

    const requestEpoch = epoch;
    const request = new AbortController();
    activeRequest = request;
    set({ isSending: true, errorMessage: null });

    // Created with the first card or piece of text, then grown in place.
    let answerId: string | null = null;
    const updateAnswer = (change: (message: AiAssistantMessage) => AiAssistantMessage) => {
      if (epoch !== requestEpoch) {
        return;
      }
      if (!answerId) {
        const answer = change(createAiAssistantMessage('assistant', ''));
        answerId = answer.id;
        set((state) => ({
          messages: [...state.messages, answer],
          streamingMessageId: answer.id,
          animatedMessageId: answer.id,
        }));
        return;
      }
      const id = answerId;
      set((state) => ({
        messages: state.messages.map((message) => (message.id === id ? change(message) : message)),
      }));
    };
    const appendToAnswer = (text: string) =>
      updateAnswer((message) => ({ ...message, content: message.content + text }));
    // Cards come whole, before the text; they are dropped with the answer if
    // the stream breaks before `done`.
    const addCard = (part: AiAssistantUiPart, index: number) =>
      updateAnswer((message) => ({
        ...message,
        parts: insertAiAssistantStreamedCard(message.parts, part, index),
      }));

    try {
      const response = await streamAiAssistantReply(chatRequest, {
        signal: request.signal,
        onPart: addCard,
        onDelta: appendToAnswer,
      });
      if (epoch !== requestEpoch) {
        return;
      }
      if (!answerId) {
        appendToAnswer(response.reply);
      }
      const id = answerId;
      // The final reply and parts are what to keep; the streamed ones only had
      // to look right.
      set((state) => {
        const updated = state.messages.map((message) => {
          if (message.id !== id) return message;
          const { parts: _streamed, ...rest } = message;
          return {
            ...rest,
            content: response.reply,
            ...(response.parts ? { parts: response.parts } : {}),
            ...(response.generation_id ? { generationId: response.generation_id } : {}),
            ...(response.quick_replies ? { quickReplies: response.quick_replies } : {}),
          };
        });
        return {
          messages:
            questionId && response.conversation_id
              ? adoptAiAssistantServerIds(updated, {
                  questionId,
                  userMessageId: response.user_message_id,
                  answerId: id,
                  messageId: response.message_id,
                })
              : updated,
          lastContext: response.context,
          isSending: false,
          streamingMessageId: null,
        };
      });
      persist();
      if (mode === 'server' && activeConversationId) {
        const current = get().conversations.find((entry) => entry.id === activeConversationId);
        const firstQuestion = get().messages.find((message) => message.role === 'user');
        touchConversation(activeConversationId, {
          lastMessageAt: new Date().toISOString(),
          preview: oneLine(response.reply, 120),
          messageCount: (current?.messageCount ?? 0) + 2,
          // The server titles a new conversation with its first question.
          title: current?.title ?? (firstQuestion ? oneLine(firstQuestion.content, 60) : null),
        });
      }
    } catch (error) {
      if (epoch !== requestEpoch) {
        return;
      }
      // Revoked on another phone, or a new consent text: ask again next time.
      if (isAiAssistantConsentRequiredError(error as ApiError)) {
        forgetAiAssistantStatus();
      }
      const partialId = answerId;
      set((state) => {
        // A half-written answer is dropped so the question can be retried.
        const remaining = state.messages.filter((message) => message.id !== partialId);
        const lastIndex = remaining.length - 1;
        if (lastIndex >= 0 && remaining[lastIndex].role === 'user') {
          remaining[lastIndex] = { ...remaining[lastIndex], status: 'failed' };
        }
        return {
          messages: remaining,
          isSending: false,
          streamingMessageId: null,
          animatedMessageId: null,
          errorMessage: describeAiAssistantError(error as ApiError),
        };
      });
      persist();
    } finally {
      if (activeRequest === request) {
        activeRequest = null;
      }
    }
  };

  const runPendingDeletion = () => {
    const pending = get().pendingDeletion;
    if (deleteTimer) clearTimeout(deleteTimer);
    deleteTimer = null;
    if (!pending) return;
    set({ pendingDeletion: null });
    persistConversations();
    const { userId } = get();
    void deleteAiAssistantConversation(pending.conversation.id, pending.memories)
      .then(() => {
        if (userId) void clearCachedAiAssistantMessages(userId, pending.conversation.id);
      })
      .catch(() => {
        // It is still on the server: show it again so the list stays true.
        if (get().userId !== userId) return;
        set((state) =>
          state.conversations.some((entry) => entry.id === pending.conversation.id)
            ? state
            : {
                conversations: [
                  ...state.conversations.slice(0, pending.index),
                  pending.conversation,
                  ...state.conversations.slice(pending.index),
                ],
                errorMessage: 'No pude borrar la conversación. Inténtalo de nuevo.',
              },
        );
        persistConversations();
      });
  };

  const switchToLocalMode = async (userId: string) => {
    const messages = await loadAiAssistantHistory(userId);
    if (get().userId === userId) {
      set({ mode: 'local', messages, isHydrated: true });
    }
  };

  return {
    userId: null,
    mode: 'unknown',
    messages: [],
    isSending: false,
    isHydrated: false,
    errorMessage: null,
    lastContext: null,
    streamingMessageId: null,
    animatedMessageId: null,
    conversations: [],
    conversationsCursor: null,
    isLoadingConversations: false,
    activeConversationId: null,
    olderMessagesBefore: null,
    isLoadingMessages: false,
    pendingDeletion: null,

    hydrate: async (userId) => {
      if (get().userId === userId && get().isHydrated) {
        return;
      }
      epoch += 1;
      cancelActiveRequest();
      runPendingDeletion();
      set({
        userId,
        mode: 'unknown',
        messages: [],
        isHydrated: false,
        isSending: false,
        errorMessage: null,
        lastContext: null,
        streamingMessageId: null,
        animatedMessageId: null,
        conversations: [],
        conversationsCursor: null,
        activeConversationId: null,
        olderMessagesBefore: null,
      });

      const cached = await loadCachedAiAssistantConversations(userId);
      if (get().userId !== userId) return;
      if (cached.length) {
        // Seen server conversations before: open them right away from cache.
        set({ mode: 'server', conversations: cached, isHydrated: true });
      }

      try {
        let page = await listAiAssistantConversations();
        if (get().userId !== userId) return;
        set({ mode: 'server' });
        if (await importLocalHistory(userId)) {
          page = await listAiAssistantConversations();
        }
        if (get().userId !== userId) return;
        set({
          conversations: page.conversations,
          conversationsCursor: page.nextCursor,
          isHydrated: true,
        });
        persistConversations();
      } catch (error) {
        if (get().userId !== userId) return;
        if (isAiAssistantConversationsUnsupported(error)) {
          // A backend from before server conversations: one local chat.
          await switchToLocalMode(userId);
          return;
        }
        if (!cached.length) {
          // No connection and nothing cached yet: the local chat still works,
          // and the next launch tries the server again.
          await switchToLocalMode(userId);
        }
      }
    },

    send: async (text) => {
      const content = text.trim();
      if (!content || get().isSending || !get().userId) {
        return;
      }
      if (get().mode === 'server' && !get().activeConversationId) {
        const requestEpoch = epoch;
        set({ isSending: true, errorMessage: null });
        try {
          const conversation = await createAiAssistantConversation();
          if (epoch !== requestEpoch) return;
          set({ activeConversationId: conversation.id, isSending: false });
          touchConversation(conversation.id, conversation);
        } catch (error) {
          if (epoch === requestEpoch) {
            set({ isSending: false, errorMessage: describeAiAssistantError(error as ApiError) });
          }
          return;
        }
      }
      set((state) => ({
        messages: [...state.messages, createAiAssistantMessage('user', content)],
      }));
      persist();
      await requestReply();
    },

    retry: async () => {
      if (get().isSending) {
        return;
      }
      const messages = get().messages;
      const last = messages[messages.length - 1];
      if (!last || last.role !== 'user' || last.status !== 'failed') {
        return;
      }
      set({
        messages: [...messages.slice(0, -1), { ...last, status: 'sent' }],
      });
      await requestReply();
    },

    clear: async () => {
      const { userId, mode } = get();
      if (mode === 'server') return;
      epoch += 1;
      cancelActiveRequest();
      set({
        messages: [],
        errorMessage: null,
        lastContext: null,
        isSending: false,
        streamingMessageId: null,
        animatedMessageId: null,
      });
      if (userId) {
        await clearAiAssistantHistory(userId);
      }
    },

    finishAnimation: (messageId) => {
      if (get().animatedMessageId === messageId && get().streamingMessageId !== messageId) {
        set({ animatedMessageId: null });
      }
    },

    rate: async (messageId, rating) => {
      const message = get().messages.find((entry) => entry.id === messageId);
      if (!message?.generationId || message.role !== 'assistant' || message.feedback === rating) {
        return;
      }
      const previous = message.feedback;
      const requestEpoch = epoch;
      const setFeedback = (feedback: AiAssistantFeedbackRating | undefined) => {
        set((state) => ({
          messages: state.messages.map((entry) => {
            if (entry.id !== messageId) return entry;
            const { feedback: _old, ...rest } = entry;
            return feedback ? { ...rest, feedback } : rest;
          }),
        }));
        persist();
      };
      setFeedback(rating);
      try {
        await sendAiAssistantFeedback({
          generationId: message.generationId,
          rating,
          reply: stripAiAssistantCardLines(message.content),
        });
      } catch {
        // The rating is a nicety: if it did not reach the backend, show it as
        // it was so the client can try again.
        if (epoch === requestEpoch) {
          setFeedback(previous);
        }
      }
    },

    refreshConversations: async () => {
      if (get().mode !== 'server' || get().isLoadingConversations) return;
      const userId = get().userId;
      set({ isLoadingConversations: true });
      try {
        const page = await listAiAssistantConversations();
        if (get().userId !== userId) return;
        const hidden = get().pendingDeletion?.conversation.id;
        set({
          conversations: page.conversations.filter((entry) => entry.id !== hidden),
          conversationsCursor: page.nextCursor,
        });
        persistConversations();
      } catch {
        // The cached list stays.
      } finally {
        set({ isLoadingConversations: false });
      }
    },

    loadMoreConversations: async () => {
      const { conversationsCursor, isLoadingConversations, mode } = get();
      if (mode !== 'server' || !conversationsCursor || isLoadingConversations) return;
      set({ isLoadingConversations: true });
      try {
        const page = await listAiAssistantConversations(conversationsCursor);
        set((state) => ({
          conversations: [
            ...state.conversations,
            ...page.conversations.filter(
              (entry) => !state.conversations.some((known) => known.id === entry.id),
            ),
          ],
          conversationsCursor: page.nextCursor,
        }));
      } catch {
        // Try again on the next scroll.
      } finally {
        set({ isLoadingConversations: false });
      }
    },

    openConversation: async (conversationId) => {
      const { userId, mode } = get();
      if (mode !== 'server' || !userId) return;
      if (conversationId !== null && get().activeConversationId === conversationId) {
        return;
      }
      epoch += 1;
      cancelActiveRequest();
      const openEpoch = epoch;
      set({
        activeConversationId: conversationId,
        messages: [],
        isSending: false,
        errorMessage: null,
        lastContext: null,
        streamingMessageId: null,
        animatedMessageId: null,
        olderMessagesBefore: null,
        isLoadingMessages: Boolean(conversationId),
      });
      if (!conversationId) return;

      const cached = await loadCachedAiAssistantMessages(userId, conversationId);
      if (epoch !== openEpoch) return;
      if (cached.length) set({ messages: cached });
      try {
        const page = await listAiAssistantMessages(conversationId);
        if (epoch !== openEpoch) return;
        set((state) => ({
          messages: mergeAiAssistantServerMessages(state.messages, page.messages),
          olderMessagesBefore: page.nextBefore,
        }));
        persist();
      } catch (error) {
        if (epoch !== openEpoch) return;
        if ((error as ApiError)?.status === 404) {
          // Deleted on another phone.
          set((state) => ({
            conversations: state.conversations.filter((entry) => entry.id !== conversationId),
            messages: [],
            errorMessage: 'Esta conversación ya no existe.',
          }));
          persistConversations();
          void clearCachedAiAssistantMessages(userId, conversationId);
        } else if (!cached.length) {
          set({ errorMessage: describeAiAssistantError(error as ApiError) });
        }
      } finally {
        if (epoch === openEpoch) set({ isLoadingMessages: false });
      }
    },

    refreshActiveConversation: async () => {
      const { userId, mode, activeConversationId } = get();
      if (mode !== 'server' || !userId || !activeConversationId) return;
      try {
        const page = await listAiAssistantMessages(activeConversationId);
        if (get().activeConversationId !== activeConversationId) return;
        set((state) => ({
          messages: mergeAiAssistantServerMessages(state.messages, page.messages),
        }));
        persist();
      } catch {
        // The chat shows what it had; the next open reads it again.
      }
    },

    loadOlderMessages: async () => {
      const { activeConversationId, olderMessagesBefore, isLoadingMessages } = get();
      if (!activeConversationId || !olderMessagesBefore || isLoadingMessages) return;
      const openEpoch = epoch;
      set({ isLoadingMessages: true });
      try {
        const page = await listAiAssistantMessages(activeConversationId, olderMessagesBefore);
        if (epoch !== openEpoch) return;
        set((state) => ({
          messages: [
            ...page.messages.filter(
              (message) =>
                !state.messages.some((known) => (known.serverId ?? known.id) === message.id),
            ),
            ...state.messages,
          ],
          olderMessagesBefore: page.nextBefore,
        }));
      } catch {
        // Try again on the next scroll.
      } finally {
        if (epoch === openEpoch) set({ isLoadingMessages: false });
      }
    },

    scheduleDelete: (conversationId, memories) => {
      // One at a time: a second delete finishes the first.
      runPendingDeletion();
      const index = get().conversations.findIndex((entry) => entry.id === conversationId);
      if (index === -1) return;
      const conversation = get().conversations[index];
      if (get().activeConversationId === conversationId) {
        epoch += 1;
        cancelActiveRequest();
        set({
          activeConversationId: null,
          messages: [],
          isSending: false,
          streamingMessageId: null,
          animatedMessageId: null,
        });
      }
      set((state) => ({
        conversations: state.conversations.filter((entry) => entry.id !== conversationId),
        pendingDeletion: { conversation, index, memories },
      }));
      deleteTimer = setTimeout(runPendingDeletion, AI_ASSISTANT_DELETE_UNDO_MS);
    },

    undoDelete: () => {
      const pending = get().pendingDeletion;
      if (!pending) return;
      if (deleteTimer) clearTimeout(deleteTimer);
      deleteTimer = null;
      set((state) => ({
        pendingDeletion: null,
        conversations: [
          ...state.conversations.slice(0, pending.index),
          pending.conversation,
          ...state.conversations.slice(pending.index),
        ],
      }));
    },

    recordCardAction: (messageId, entry) => {
      const { mode, activeConversationId, messages } = get();
      const message = messages.find((item) => item.id === messageId);
      if (!message) return;
      const action: AiAssistantCardAction = { ...entry, at: new Date().toISOString() };
      set((state) => ({
        messages: state.messages.map((item) =>
          item.id === messageId
            ? { ...item, actions: [...(item.actions ?? []), action].slice(-20) }
            : item,
        ),
      }));
      persist();
      void recordAiAssistantAction({
        action: entry.action,
        status: entry.status,
        cardId: entry.card_id,
        conversationId: mode === 'server' ? activeConversationId : null,
        messageId: message.serverId ?? null,
        detail: entry.detail,
      }).catch(() => {
        // The change itself went through; only the record is missing.
      });
    },

    patchConversation: (conversationId, change) => {
      set((state) => ({
        conversations: state.conversations.map((entry) =>
          entry.id === conversationId ? { ...entry, ...change } : entry,
        ),
      }));
      persistConversations();
    },
  };
});
