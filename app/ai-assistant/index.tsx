import React, { useCallback, useEffect } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AuroraBackdrop } from '../../src/components/aurora';
import { AiAssistantChatScreen } from '../../src/components/ai-assistant/AiAssistantChatScreen';
import { useAuthStore } from '../../src/store/authStore';
import { useAiAssistantStore } from '../../src/store/aiAssistantStore';
import { useAppTheme, useThemedStyles } from '../../src/theme';
import { auroraFont, getAuroraTokens } from '../../src/theme/aurora';
import {
  AI_ASSISTANT_UNTITLED,
  describeAiAssistantConversationPreview,
  describeAiAssistantConversationTime,
} from '../../src/utils/aiAssistantConversations';
import type { AiAssistantConversation } from '../../src/types/aiAssistant';

/**
 * The client's conversations with the assistant. With a backend from before
 * server conversations it is the single local chat, as before.
 */
export default function AiAssistantIndexRoute() {
  const userId = useAuthStore((state) => state.user?.id);
  const hydrate = useAiAssistantStore((state) => state.hydrate);
  const mode = useAiAssistantStore((state) => state.mode);
  const isHydrated = useAiAssistantStore((state) => state.isHydrated);

  useEffect(() => {
    if (userId) void hydrate(userId);
  }, [hydrate, userId]);

  if (mode === 'local') return <AiAssistantChatScreen />;
  if (!isHydrated || mode === 'unknown') return <LoadingScreen />;
  return <ConversationList />;
}

function LoadingScreen() {
  const styles = useThemedStyles(createStyles);
  return (
    <SafeAreaView style={[styles.safeArea, styles.center]} edges={['top', 'bottom']}>
      <ActivityIndicator />
    </SafeAreaView>
  );
}

function ConversationList() {
  const styles = useThemedStyles(createStyles);
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);
  const conversations = useAiAssistantStore((state) => state.conversations);
  const isLoading = useAiAssistantStore((state) => state.isLoadingConversations);
  const refresh = useAiAssistantStore((state) => state.refreshConversations);
  const loadMore = useAiAssistantStore((state) => state.loadMoreConversations);
  const pendingDeletion = useAiAssistantStore((state) => state.pendingDeletion);
  const undoDelete = useAiAssistantStore((state) => state.undoDelete);
  const errorMessage = useAiAssistantStore((state) => state.errorMessage);
  // Times are relative to when the list was drawn.
  const now = new Date();

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const open = useCallback((conversation: AiAssistantConversation | null) => {
    router.push(`/ai-assistant/${conversation ? conversation.id : 'new'}`);
  }, []);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <AuroraBackdrop width={400} height={360} palette="profile" />
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Volver"
          hitSlop={8}
          style={styles.headerButton}
        >
          <Ionicons name="chevron-back" size={22} color={aurora.text} />
        </Pressable>
        <View style={styles.headerTitleBlock}>
          <Text style={styles.headerTitle}>Asistente FitPilot</Text>
          <Text style={styles.headerSubtitle}>Tus conversaciones</Text>
        </View>
        <Pressable
          onPress={() => router.push('/ai-assistant/memory')}
          accessibilityRole="button"
          accessibilityLabel="Lo que el asistente recuerda"
          hitSlop={8}
          style={styles.headerButton}
        >
          <Ionicons name="bookmark-outline" size={19} color={aurora.text} />
        </Pressable>
      </View>

      <FlatList
        data={conversations}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refresh()} />}
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <Pressable
              onPress={() => open(null)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.newButton, pressed ? styles.pressed : null]}
            >
              <Ionicons name="add" size={20} color={aurora.onTone} />
              <Text style={styles.newButtonText}>Nueva conversación</Text>
            </Pressable>
            <Text style={styles.note}>
              Tus conversaciones se guardan hasta que las borres. Tu profesional solo ve lo que
              decidas compartir.
            </Text>
            <Pressable
              onPress={() => router.push('/ai-assistant/shares')}
              accessibilityRole="button"
              hitSlop={6}
            >
              <Text style={styles.link}>Ver lo que compartes</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/ai-assistant/health')}
              accessibilityRole="button"
              hitSlop={6}
            >
              <Text style={styles.link}>Datos de salud que puede leer</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/ai-assistant/privacy')}
              accessibilityRole="button"
              hitSlop={6}
            >
              <Text style={styles.link}>Privacidad y permiso del asistente</Text>
            </Pressable>
            {errorMessage ? <Text style={styles.error}>{errorMessage}</Text> : null}
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator style={styles.loader} color={aurora.muted} />
          ) : (
            <Text style={styles.empty}>Aún no tienes conversaciones.</Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => open(item)}
            accessibilityRole="button"
            accessibilityLabel={`${item.title ?? AI_ASSISTANT_UNTITLED}. ${describeAiAssistantConversationPreview(item)}`}
            style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
          >
            <View style={styles.rowTop}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {item.title ?? AI_ASSISTANT_UNTITLED}
              </Text>
              {item.shared ? (
                <Ionicons
                  name="people-outline"
                  size={14}
                  color={aurora.tones.violet.ink}
                  accessibilityLabel="Compartida"
                />
              ) : null}
              <Text style={styles.rowTime}>
                {describeAiAssistantConversationTime(item.lastMessageAt ?? item.createdAt, now)}
              </Text>
            </View>
            <Text style={styles.rowPreview} numberOfLines={1}>
              {describeAiAssistantConversationPreview(item)}
            </Text>
          </Pressable>
        )}
      />

      {pendingDeletion ? (
        <View style={styles.undoBar} accessibilityLiveRegion="polite">
          <Text style={styles.undoText} numberOfLines={1}>
            Conversación borrada
          </Text>
          <Pressable onPress={undoDelete} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.undoAction}>Deshacer</Text>
          </Pressable>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: aurora.ground },
    center: { alignItems: 'center', justifyContent: 'center' },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    headerButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: aurora.surface,
      borderWidth: 1,
      borderColor: aurora.border,
    },
    headerTitleBlock: { flex: 1 },
    headerTitle: { ...auroraFont('extrabold'), fontSize: 18, color: aurora.text },
    headerSubtitle: { ...auroraFont('medium'), fontSize: 12, color: aurora.muted },
    listContent: { paddingHorizontal: 16, paddingBottom: 96, gap: 10 },
    listHeader: { gap: 10, marginBottom: 4 },
    newButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderRadius: 16,
      paddingVertical: 12,
      backgroundColor: aurora.tones.blue.tone,
    },
    newButtonText: { ...auroraFont('bold'), fontSize: 15, color: aurora.onTone },
    note: { ...auroraFont('medium'), fontSize: 12, lineHeight: 17, color: aurora.faint },
    link: { ...auroraFont('semibold'), fontSize: 13, color: aurora.tones.blue.ink },
    error: { ...auroraFont('medium'), fontSize: 13, color: aurora.tones.rose.ink },
    loader: { marginTop: 24 },
    empty: {
      ...auroraFont('medium'),
      fontSize: 14,
      color: aurora.muted,
      textAlign: 'center',
      marginTop: 24,
    },
    row: {
      borderRadius: 16,
      borderWidth: 1,
      borderColor: aurora.border,
      backgroundColor: aurora.surface,
      padding: 14,
      gap: 4,
    },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    rowTitle: { ...auroraFont('bold'), flex: 1, fontSize: 15, color: aurora.text },
    rowTime: { ...auroraFont('medium'), fontSize: 12, color: aurora.faint },
    rowPreview: { ...auroraFont('medium'), fontSize: 13, color: aurora.muted },
    pressed: { opacity: 0.75 },
    undoBar: {
      position: 'absolute',
      left: 16,
      right: 16,
      bottom: 24,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderRadius: 14,
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: aurora.text,
    },
    undoText: { ...auroraFont('medium'), flex: 1, fontSize: 14, color: aurora.ground },
    undoAction: { ...auroraFont('bold'), fontSize: 14, color: aurora.tones.blue.tone },
  });
};
