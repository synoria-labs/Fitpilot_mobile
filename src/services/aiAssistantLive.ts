import { nutritionClient } from './api';
import { getTodayDateKey } from '../utils/date';
import { AI_ASSISTANT_UI_CAPABILITIES } from '../utils/aiAssistantParts';
import {
  parseAiAssistantLiveSession,
  parseAiAssistantLiveStatus,
  parseAiAssistantLiveToolResult,
  type AiAssistantLiveSession,
  type AiAssistantLiveStatus,
  type AiAssistantLiveToolResult,
  type LiveTranscriptTurn,
  type LiveUsage,
} from '../utils/aiAssistantLive';
import type { ApiError } from '../types';

// The backend loads the client's context before minting the token.
const START_TIMEOUT_MS = 30_000;
// Gemini waits for the answer while the client hears silence.
const TOOL_TIMEOUT_MS = 15_000;

/** Whether the backend has live calls on; any failure reads as off. */
export const getAiAssistantLiveStatus = async (): Promise<AiAssistantLiveStatus> => {
  try {
    return parseAiAssistantLiveStatus(await nutritionClient.get<unknown>('/ai-assistant/live/status'));
  } catch {
    return parseAiAssistantLiveStatus(null);
  }
};

/** Asks the backend for the call's token and setup. */
export const startAiAssistantLiveCall = async (options: {
  conversationId: string | null;
  video: boolean;
}): Promise<AiAssistantLiveSession> => {
  const response = await nutritionClient.post<unknown>(
    '/ai-assistant/live/session',
    {
      ...(options.conversationId ? { conversation_id: options.conversationId } : {}),
      local_date: getTodayDateKey(),
      video: options.video,
    },
    { timeout: START_TIMEOUT_MS },
  );
  const session = parseAiAssistantLiveSession(response);
  if (!session) {
    const error: ApiError = {
      status: 502,
      code: 'AI_ASSISTANT_LIVE_BAD_SESSION',
      message: 'The call could not start.',
    };
    throw error;
  }
  return session;
};

/** Runs a tool Gemini called; a failure becomes an answer Gemini can say. */
export const runAiAssistantLiveTool = async (
  callId: string,
  name: string,
  args: Record<string, unknown>,
): Promise<AiAssistantLiveToolResult> => {
  try {
    const response = await nutritionClient.post<unknown>(
      '/ai-assistant/live/tool',
      {
        call_id: callId,
        name,
        args,
        local_date: getTodayDateKey(),
        ui_capabilities: { components: [...AI_ASSISTANT_UI_CAPABILITIES] },
      },
      { timeout: TOOL_TIMEOUT_MS },
    );
    return parseAiAssistantLiveToolResult(response, name);
  } catch {
    return parseAiAssistantLiveToolResult(null, name);
  }
};

export type AiAssistantLiveEndResult = { conversationId: string | null; saved: boolean };

/** Ends the call on the server: usage and, if kept, the transcript. */
export const endAiAssistantLiveCall = async (options: {
  callId: string;
  conversationId: string | null;
  startedAt: string | null;
  durationSeconds: number;
  reason: 'hang_up' | 'time_limit' | 'error' | 'network' | 'background';
  turns: LiveTranscriptTurn[];
  keepTranscript: boolean;
  usage: LiveUsage | null;
}): Promise<AiAssistantLiveEndResult> => {
  const keep = options.keepTranscript && options.turns.length > 0;
  const response = await nutritionClient.post<{ conversation_id?: unknown; saved?: unknown }>(
    '/ai-assistant/live/end',
    {
      call_id: options.callId,
      ...(options.conversationId ? { conversation_id: options.conversationId } : {}),
      ...(options.startedAt ? { started_at: options.startedAt } : {}),
      duration_seconds: Math.max(0, Math.round(options.durationSeconds)),
      reason: options.reason,
      keep_transcript: keep,
      ...(keep ? { turns: options.turns } : {}),
      ...(options.usage
        ? {
            usage: {
              input_tokens: options.usage.inputTokens,
              output_tokens: options.usage.outputTokens,
              total_tokens: options.usage.totalTokens,
            },
          }
        : {}),
    },
  );
  return {
    conversationId:
      typeof response?.conversation_id === 'string' && response.conversation_id
        ? response.conversation_id
        : null,
    saved: response?.saved === true,
  };
};
