import { useEffect, useState } from 'react';
import { getAiAssistantLiveStatus } from '../services/aiAssistantLive';
import { parseAiAssistantLiveStatus, type AiAssistantLiveStatus } from '../utils/aiAssistantLive';

// The backend can switch calls off at any time; a few minutes of reuse keeps
// the chat from asking on every open.
const STATUS_TTL_MS = 5 * 60 * 1000;
let cached: { at: number; status: AiAssistantLiveStatus } | null = null;
let pending: Promise<AiAssistantLiveStatus> | null = null;

const load = () => {
  if (cached && Date.now() - cached.at < STATUS_TTL_MS) return Promise.resolve(cached.status);
  pending ??= getAiAssistantLiveStatus()
    .then((status) => {
      cached = { at: Date.now(), status };
      return status;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
};

/** Whether the call button shows: only when the backend has calls on. */
export const useAiAssistantLiveStatus = (enabled: boolean) => {
  const [status, setStatus] = useState<AiAssistantLiveStatus>(
    () => cached?.status ?? parseAiAssistantLiveStatus(null),
  );
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    void load().then((next) => {
      if (active) setStatus(next);
    });
    return () => {
      active = false;
    };
  }, [enabled]);
  return status;
};
