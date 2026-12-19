import type { AuroraTokens, AuroraToneSet } from '../theme/aurora';

/**
 * Who answers in a chat. Everything the client writes looks the same in both;
 * only the one who answers changes: the care team in blue, the copilot in violet.
 */
export type ChatIdentity = 'professional' | 'copilot';

const IDENTITY_TONE = {
  professional: 'blue',
  copilot: 'violet',
} as const satisfies Record<ChatIdentity, keyof AuroraTokens['tones']>;

/** The tone of whoever answers: their avatar, typing dots and suggestions. */
export const getChatIdentityTone = (aurora: AuroraTokens, identity: ChatIdentity): AuroraToneSet =>
  aurora.tones[IDENTITY_TONE[identity]];

/** "9:14 a.m." style time under every message, in both chats. */
export const formatChatTime = (value: string | null | undefined): string => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
};

/** Same key for two moments on the same local day; empty for a broken date. */
export const getChatDateKey = (value: string | Date): string => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};

/** The day chip between messages: "Hoy", "Ayer" or "18 de diciembre". */
export const formatChatDateLabel = (value: string, now: Date = new Date()): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const dateKey = getChatDateKey(date);
  if (dateKey === getChatDateKey(now)) return 'Hoy';
  if (dateKey === getChatDateKey(yesterday)) return 'Ayer';
  return date.toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'long',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
};

/** Whether a day chip goes before the message at `index`. */
export const startsChatDay = <T>(
  items: readonly T[],
  index: number,
  dateOf: (item: T) => string,
): boolean =>
  index === 0 || getChatDateKey(dateOf(items[index - 1])) !== getChatDateKey(dateOf(items[index]));

/** Two letters for an avatar: first letters of name and last name, or of the fallback. */
export const getChatInitials = (
  name: string | null | undefined,
  lastname: string | null | undefined,
  fallback: string,
): string => {
  const initials = [name, lastname]
    .map((part) => part?.trim().charAt(0) ?? '')
    .join('')
    .slice(0, 2);
  return (initials || fallback.trim().charAt(0)).toUpperCase();
};

/**
 * Whether two neighbouring messages belong to the same group: the same sender
 * on the same day. A day chip always opens a new group.
 */
const sameChatGroup = <T>(
  left: T,
  right: T,
  senderKey: (item: T) => string | number | null,
  dateOf?: (item: T) => string,
): boolean =>
  senderKey(left) === senderKey(right) &&
  (!dateOf || getChatDateKey(dateOf(left)) === getChatDateKey(dateOf(right)));

/**
 * Whether the message at `index` opens a group of messages from one sender.
 * The professional's photo, name and time go above that message only.
 */
export const startsChatGroup = <T>(
  items: readonly T[],
  index: number,
  senderKey: (item: T) => string | number | null,
  dateOf?: (item: T) => string,
): boolean => {
  const item = items[index];
  if (item === undefined) return false;
  const previous = items[index - 1];
  return previous === undefined || !sameChatGroup(previous, item, senderKey, dateOf);
};

/**
 * Whether the message at `index` closes a group of messages from one sender.
 * Your time and read ticks go under that bubble only.
 */
export const endsChatGroup = <T>(
  items: readonly T[],
  index: number,
  senderKey: (item: T) => string | number | null,
  dateOf?: (item: T) => string,
): boolean => {
  const item = items[index];
  if (item === undefined) return false;
  const next = items[index + 1];
  return next === undefined || !sameChatGroup(item, next, senderKey, dateOf);
};
