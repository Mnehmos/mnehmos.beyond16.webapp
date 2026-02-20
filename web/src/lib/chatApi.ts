import type { ChatRequest, ChatResponse } from '../../../src/types/chat';

const DEFAULT_CHAT_ENDPOINT = '/chat';
const REQUEST_TIMEOUT_MS = 3500;

export interface ChatApiSuccess {
  ok: true;
  data: ChatResponse;
}

export interface ChatApiFailure {
  ok: false;
  error: string;
}

export type ChatApiResult = ChatApiSuccess | ChatApiFailure;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isChatResponse(value: unknown): value is ChatResponse {
  if (!isObject(value)) {
    return false;
  }

  return (
    typeof value.reply_text === 'string' &&
    isObject(value.personality_state) &&
    isObject(value.ui) &&
    Array.isArray(value.ui.needle_moves) &&
    Array.isArray(value.ui.warnings)
  );
}

function getChatEndpoint(): string {
  const envEndpoint = import.meta.env.VITE_CHAT_API_URL;
  return typeof envEndpoint === 'string' && envEndpoint.length > 0
    ? envEndpoint
    : DEFAULT_CHAT_ENDPOINT;
}

export async function callChatApi(payload: ChatRequest): Promise<ChatApiResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(getChatEndpoint(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    const parsed = (await response.json().catch(() => null)) as unknown;

    if (!response.ok) {
      const maybeMessage = isObject(parsed) && isObject(parsed.error) ? parsed.error.message : null;
      return {
        ok: false,
        error: typeof maybeMessage === 'string' ? maybeMessage : `Chat API failed (${response.status})`
      };
    }

    if (!isChatResponse(parsed)) {
      return {
        ok: false,
        error: 'Chat API returned an unexpected response shape'
      };
    }

    return {
      ok: true,
      data: parsed
    };
  } catch {
    return {
      ok: false,
      error: 'Chat backend unavailable; running in local-only UI mode'
    };
  } finally {
    clearTimeout(timeout);
  }
}
