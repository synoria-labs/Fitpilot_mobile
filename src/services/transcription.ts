import { nutritionApi } from './api';
import { TRANSCRIPTION_TIMEOUT_MS } from '../utils/transcription';

export type TranscriptionUploadFile = {
  uri: string;
  name: string;
  type: string;
};

/**
 * Dictation: the recording goes to the FitPilot backend, which calls Whisper
 * with its own key. The app never holds a Whisper key.
 */
export const transcribeRecording = async (file: TranscriptionUploadFile) => {
  const formData = new FormData();
  formData.append('file', {
    uri: file.uri,
    name: file.name,
    type: file.type,
  } as unknown as Blob);

  const response = await nutritionApi.post<{ text: string }>('/transcription', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: TRANSCRIPTION_TIMEOUT_MS,
  });
  return response.data.text ?? '';
};

/** Text of a voice note in the chat with the professional. */
export const transcribeChatVoiceNote = async (attachmentId: number) => {
  const response = await nutritionApi.post<{ attachment_id: number; text: string }>(
    `/chat/attachments/${attachmentId}/transcription`,
    undefined,
    { timeout: TRANSCRIPTION_TIMEOUT_MS },
  );
  return response.data.text ?? '';
};
