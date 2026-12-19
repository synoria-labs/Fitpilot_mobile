import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AuroraBackdrop, useSheetHandoff } from '../aurora';
import {
  ChatAvatar,
  ChatDateChip,
  ChatEmptyState,
  ChatHeader,
  ChatHeaderButton,
  ChatSuggestionChip,
  ChatTypingBubble,
  useChatComposerBottomPadding,
} from '../chat-kit';
import { AiAssistantBubble } from './AiAssistantBubble';
import {
  AiAssistantConversationMenu,
  type AiAssistantMenuOption,
} from './AiAssistantConversationMenu';
import { AiAssistantAnswerActions } from './AiAssistantAnswerActions';
import { AiAssistantComposer } from './AiAssistantComposer';
import { useAiAssistantLiveStatus } from '../../hooks/useAiAssistantLiveStatus';
import { useAuthStore } from '../../store/authStore';
import { useAiAssistantStore } from '../../store/aiAssistantStore';
import { useAppTheme, useThemedStyles } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';
import { AI_ASSISTANT_SUGGESTIONS, describeUnavailableContext } from '../../utils/aiAssistant';
import { AI_ASSISTANT_UNTITLED } from '../../utils/aiAssistantConversations';
import { describeAiAssistantNotice } from '../../utils/aiAssistantNotice';
import { formatChatDateLabel, startsChatDay } from '../../utils/chatKit';
import type { AiAssistantMessage } from '../../types/aiAssistant';

type Props = {
  /**
   * Server mode: the conversation to open, or null for a new one. Leave it
   * out for the local chat of a backend without server conversations.
   */
  conversationId?: string | null;
};

/** The chat with the assistant: a server conversation or the local one. */
export function AiAssistantChatScreen({ conversationId }: Props) {
  const styles = useThemedStyles(createStyles);
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);
  const userId = useAuthStore((state) => state.user?.id);

  const messages = useAiAssistantStore((state) => state.messages);
  const isSending = useAiAssistantStore((state) => state.isSending);
  const isHydrated = useAiAssistantStore((state) => state.isHydrated);
  const errorMessage = useAiAssistantStore((state) => state.errorMessage);
  const lastContext = useAiAssistantStore((state) => state.lastContext);
  const streamingMessageId = useAiAssistantStore((state) => state.streamingMessageId);
  const animatedMessageId = useAiAssistantStore((state) => state.animatedMessageId);
  const finishAnimation = useAiAssistantStore((state) => state.finishAnimation);
  const hydrate = useAiAssistantStore((state) => state.hydrate);
  const send = useAiAssistantStore((state) => state.send);
  const retry = useAiAssistantStore((state) => state.retry);
  const clear = useAiAssistantStore((state) => state.clear);
  const rate = useAiAssistantStore((state) => state.rate);
  const mode = useAiAssistantStore((state) => state.mode);
  const openConversation = useAiAssistantStore((state) => state.openConversation);
  const activeConversationId = useAiAssistantStore((state) => state.activeConversationId);
  const olderMessagesBefore = useAiAssistantStore((state) => state.olderMessagesBefore);
  const isLoadingMessages = useAiAssistantStore((state) => state.isLoadingMessages);
  const loadOlderMessages = useAiAssistantStore((state) => state.loadOlderMessages);
  const scheduleDelete = useAiAssistantStore((state) => state.scheduleDelete);
  const conversation = useAiAssistantStore((state) =>
    state.activeConversationId
      ? (state.conversations.find((entry) => entry.id === state.activeConversationId) ?? null)
      : null,
  );
  const isServer = conversationId !== undefined;
  const composerBottomPadding = useChatComposerBottomPadding();
  // Calls need a conversation kept on the server, for their transcript.
  const liveStatus = useAiAssistantLiveStatus(isServer && mode === 'server');
  const canCall = isServer && mode === 'server' && liveStatus.enabled;
  const handleCall = useCallback(() => {
    router.push({
      pathname: '/ai-assistant/call',
      params: { conversationId: activeConversationId ?? 'new' },
    });
  }, [activeConversationId]);

  const listRef = useRef<FlatList<AiAssistantMessage>>(null);

  useEffect(() => {
    if (userId) {
      void hydrate(userId);
    }
  }, [hydrate, userId]);

  // Opens the conversation once the store knows the server keeps them. A new
  // one (null) is created on the first question.
  useEffect(() => {
    if (isServer && mode === 'server' && isHydrated) {
      void openConversation(conversationId ?? null);
    }
  }, [conversationId, isHydrated, isServer, mode, openConversation]);

  const scrollToEnd = useCallback(() => {
    listRef.current?.scrollToEnd({ animated: true });
  }, []);

  const handleClear = useCallback(() => {
    Alert.alert(
      'Borrar conversación',
      'Se eliminará el historial de este chat en tu dispositivo.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Borrar', style: 'destructive', onPress: () => void clear() },
      ],
    );
  }, [clear]);

  const deleteConversation = useCallback(
    (memories: 'keep' | 'delete') => {
      if (!activeConversationId) return;
      scheduleDelete(activeConversationId, memories);
      // The list shows Deshacer for a few seconds.
      router.replace('/ai-assistant');
    },
    [activeConversationId, scheduleDelete],
  );

  const handleDelete = useCallback(() => {
    Alert.alert(
      'Borrar conversación',
      'Se borra para siempre, también de lo que compartiste con tu profesional. Lo que el asistente recordó de aquí se queda, salvo que elijas borrarlo.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Borrar también lo que recordó de aquí',
          style: 'destructive',
          onPress: () => deleteConversation('delete'),
        },
        { text: 'Borrar', style: 'destructive', onPress: () => deleteConversation('keep') },
      ],
    );
  }, [deleteConversation]);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const sheetHandoff = useSheetHandoff();
  const handleMenu = useCallback(() => setIsMenuOpen(true), []);
  // Each option runs once the sheet has gone: iOS drops a screen or alert
  // presented while a modal is still closing.
  const fromMenu = useCallback(
    (step: () => void) => () => {
      setIsMenuOpen(false);
      sheetHandoff.after(step);
    },
    [sheetHandoff],
  );

  const menuOptions = useMemo(() => {
    const options: AiAssistantMenuOption[] = [];
    // A conversation that already exists can start another; an empty new one cannot.
    if (activeConversationId) {
      options.push({
        key: 'new',
        label: 'Nueva conversación',
        icon: 'add-circle-outline',
        onPress: fromMenu(() => {
          if (conversationId === null) {
            // Already on the "new" screen: it only has to start over.
            void openConversation(null);
          } else {
            router.replace('/ai-assistant/new');
          }
        }),
      });
    }
    options.push({
      key: 'all',
      label: 'Ver todas las conversaciones',
      icon: 'chatbubbles-outline',
      // Back to the list when it is under this chat, else the list replaces it.
      onPress: fromMenu(() => router.dismissTo('/ai-assistant')),
    });
    if (activeConversationId) {
      options.push({
        key: 'share',
        label: 'Compartir con mi profesional',
        icon: 'people-outline',
        onPress: fromMenu(() =>
          router.push({
            pathname: '/ai-assistant/shares',
            params: { kind: 'conversation', conversationId: activeConversationId },
          }),
        ),
      });
    }
    options.push({
      key: 'memory',
      label: 'Lo que el asistente recuerda',
      icon: 'bookmark-outline',
      onPress: fromMenu(() => router.push('/ai-assistant/memory')),
    });
    if (activeConversationId) {
      options.push({
        key: 'delete',
        label: 'Borrar conversación',
        icon: 'trash-outline',
        destructive: true,
        onPress: fromMenu(handleDelete),
      });
    }
    return options;
  }, [activeConversationId, conversationId, fromMenu, handleDelete, openConversation]);

  const notice = describeAiAssistantNotice(Boolean(conversation?.shared));
  const showFullNotice = useCallback(
    () => Alert.alert('Respuestas con IA', notice.full),
    [notice.full],
  );

  const missingContext = describeUnavailableContext(lastContext);

  const isEmpty = isHydrated && !isLoadingMessages && messages.length === 0;
  const lastMessageId = messages[messages.length - 1]?.id;

  const handleQuickReply = useCallback((text: string) => void send(text), [send]);
  const handleRetry = useCallback(() => void retry(), [retry]);
  const handleRate = useCallback(
    (messageId: string, rating: 'positive' | 'negative') => void rate(messageId, rating),
    [rate],
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AuroraBackdrop width={400} height={360} palette="profile" />
      {isServer ? (
        <AiAssistantConversationMenu
          visible={isMenuOpen}
          title={conversation?.title ?? AI_ASSISTANT_UNTITLED}
          options={menuOptions}
          onClose={() => setIsMenuOpen(false)}
        />
      ) : null}
      <ChatHeader
        onBack={() => router.back()}
        avatar={<ChatAvatar identity="copilot" size={40} />}
        title={isServer ? (conversation?.title ?? AI_ASSISTANT_UNTITLED) : 'Asistente FitPilot'}
        subtitle={isServer ? 'Asistente FitPilot' : 'Conoce tu dieta y tu entrenamiento'}
        showAiBadge
        onAiBadgePress={showFullNotice}
        right={
          isServer ? (
            <View style={styles.headerActions}>
              {canCall ? (
                <ChatHeaderButton
                  icon="call-outline"
                  label="Llamar al asistente"
                  onPress={handleCall}
                  disabled={isSending}
                />
              ) : null}
              <ChatHeaderButton
                icon="ellipsis-horizontal"
                label="Opciones de la conversación"
                onPress={handleMenu}
              />
            </View>
          ) : (
            <ChatHeaderButton
              icon="trash-outline"
              label="Borrar conversación"
              onPress={handleClear}
              disabled={messages.length === 0}
            />
          )
        }
      />
      {isServer && conversation?.shared ? (
        <Pressable
          onPress={() => router.push('/ai-assistant/shares')}
          accessibilityRole="button"
          style={styles.sharedBanner}
        >
          <Ionicons name="people-outline" size={15} color={aurora.tones.violet.ink} />
          <Text style={styles.sharedText}>
            Compartida con tu profesional: puede leer los mensajes nuevos.
          </Text>
        </Pressable>
      ) : null}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          extraData={`${animatedMessageId}|${streamingMessageId}|${isSending}|${lastMessageId}`}
          renderItem={({ item, index }) => (
            <View>
              {startsChatDay(messages, index, (message) => message.createdAt) ? (
                <ChatDateChip label={formatChatDateLabel(item.createdAt)} />
              ) : null}
              <AiAssistantBubble
                message={item}
                animate={item.id === animatedMessageId}
                streaming={item.id === streamingMessageId}
                onAnimationEnd={finishAnimation}
                // Only the last question can be sent again.
                onRetry={item.id === lastMessageId ? handleRetry : undefined}
                retryDisabled={isSending}
                onRate={handleRate}
              />
              {item.role === 'assistant' &&
              item.id === lastMessageId &&
              item.id !== streamingMessageId &&
              item.id !== animatedMessageId ? (
                <AiAssistantAnswerActions
                  message={item}
                  disabled={isSending || !isHydrated}
                  onQuickReply={handleQuickReply}
                />
              ) : null}
            </View>
          )}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={scrollToEnd}
          onScroll={({ nativeEvent }) => {
            // Older messages load when the top comes into view.
            if (nativeEvent.contentOffset.y < 80 && olderMessagesBefore) {
              void loadOlderMessages();
            }
          }}
          scrollEventThrottle={200}
          ListHeaderComponent={
            <View>
              {isLoadingMessages ? (
                <ActivityIndicator style={styles.loader} color={aurora.muted} />
              ) : null}
              {/* The AI notice opens the conversation and scrolls away with it;
                  the IA tag of the header brings the full one back. */}
              {!olderMessagesBefore ? <Text style={styles.disclaimer}>{notice.short}</Text> : null}
            </View>
          }
          ListEmptyComponent={
            isEmpty ? (
              <ChatEmptyState
                avatar={<ChatAvatar identity="copilot" size={56} />}
                title="¿En qué te ayudo hoy?"
                copy="Conozco tu dieta y tu entrenamiento. Tu equipo no ve este chat."
              >
                {AI_ASSISTANT_SUGGESTIONS.map((suggestion) => (
                  <ChatSuggestionChip
                    key={suggestion}
                    identity="copilot"
                    label={suggestion}
                    onPress={() => void send(suggestion)}
                    disabled={isSending || !isHydrated}
                  />
                ))}
              </ChatEmptyState>
            ) : null
          }
          ListFooterComponent={
            <View>
              {isSending && !streamingMessageId ? (
                <ChatTypingBubble identity="copilot" label="El asistente está escribiendo" />
              ) : null}
              {errorMessage ? (
                <Text style={styles.errorText} accessibilityLiveRegion="polite">
                  {errorMessage}
                </Text>
              ) : null}
              {missingContext && !isSending && !errorMessage ? (
                <Text style={styles.contextNote}>
                  No pude consultar {missingContext}; la respuesta puede ser más general.
                </Text>
              ) : null}
            </View>
          }
        />
        <AiAssistantComposer
          disabled={isSending || !isHydrated}
          onSend={(text) => void send(text)}
          bottomPadding={composerBottomPadding}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    flex: { flex: 1 },
    headerActions: { flexDirection: 'row', alignItems: 'center' },
    safeArea: { flex: 1, backgroundColor: aurora.ground },
    listContent: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 12, flexGrow: 1 },
    disclaimer: {
      ...auroraFont('semibold'),
      alignSelf: 'center',
      maxWidth: 320,
      fontSize: 11.5,
      lineHeight: 16,
      color: aurora.faint,
      textAlign: 'center',
      paddingHorizontal: 8,
      paddingTop: 6,
      paddingBottom: 12,
    },
    errorText: {
      ...auroraFont('semibold'),
      fontSize: 12,
      lineHeight: 17,
      color: aurora.tones.rose.ink,
      textAlign: 'center',
      marginTop: 2,
      marginBottom: 6,
      paddingHorizontal: 12,
    },
    loader: { marginVertical: 8 },
    sharedBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginHorizontal: 16,
      marginBottom: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      backgroundColor: aurora.tones.violet.soft,
      borderWidth: 1,
      borderColor: aurora.tones.violet.line,
    },
    sharedText: {
      ...auroraFont('semibold'),
      flex: 1,
      fontSize: 12.5,
      color: aurora.tones.violet.ink,
    },
    contextNote: {
      ...auroraFont('medium'),
      fontSize: 11.5,
      color: aurora.faint,
      textAlign: 'center',
      marginTop: 6,
    },
  });
};
