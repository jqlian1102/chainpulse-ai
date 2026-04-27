'use client';

import axios from 'axios';

import type {
  ApiEnvelope,
  ChatCapabilities,
  ChatSseEvent,
  PaginatedChatMessages,
  PaginatedChatSessions,
  SendChatMessageResult,
} from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';
const AUTH_TOKEN =
  process.env.NEXT_PUBLIC_API_AUTH_TOKEN ??
  process.env.NEXT_PUBLIC_JWT_SECRET ??
  'btc-agent-local-test-token';

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    Authorization: `Bearer ${AUTH_TOKEN}`,
  },
});

export interface SendChatMessagePayload {
  session_id?: string;
  client_message_id: string;
  message: string;
  symbol?: 'BTCUSDT' | 'ETHUSDT';
}

export async function listChatSessions(
  page = 1,
  pageSize = 20,
): Promise<PaginatedChatSessions> {
  const response = await api.get<ApiEnvelope<PaginatedChatSessions>>('/chat/sessions', {
    params: {
      page,
      page_size: pageSize,
    },
  });

  return response.data.data;
}

export async function listChatMessages(
  sessionId: string,
  cursor?: string | null,
  limit = 20,
): Promise<PaginatedChatMessages> {
  const response = await api.get<ApiEnvelope<PaginatedChatMessages>>(
    `/chat/sessions/${sessionId}/messages`,
    {
      params: {
        cursor: cursor ?? undefined,
        limit,
        direction: 'before',
      },
    },
  );

  return response.data.data;
}

export async function deleteChatSession(sessionId: string): Promise<void> {
  await api.delete(`/chat/sessions/${sessionId}`);
}

export async function getChatCapabilities(): Promise<ChatCapabilities> {
  const response = await api.get<ApiEnvelope<ChatCapabilities>>('/chat/capabilities');
  return response.data.data;
}

export async function sendChatMessage(
  payload: SendChatMessagePayload,
): Promise<SendChatMessageResult> {
  const response = await api.post<ApiEnvelope<SendChatMessageResult>>('/chat/message', payload);
  return response.data.data;
}

export async function* streamChatMessage(
  payload: SendChatMessagePayload,
): AsyncGenerator<ChatSseEvent> {
  const response = await fetch(`${API_BASE}/chat/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AUTH_TOKEN}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok || !response.body) {
    throw new Error(`流式请求失败 (${response.status})`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();

    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split('\n\n');
    buffer = chunks.pop() ?? '';

    for (const chunk of chunks) {
      const event = parseSseChunk(chunk);
      if (event) {
        yield event;
      }
    }
  }

  if (buffer.trim()) {
    const event = parseSseChunk(buffer);
    if (event) {
      yield event;
    }
  }
}

function parseSseChunk(chunk: string): ChatSseEvent | null {
  const lines = chunk.split('\n');
  const eventLine = lines.find((line) => line.startsWith('event: '));
  const dataLine = lines.find((line) => line.startsWith('data: '));

  if (!eventLine || !dataLine) {
    return null;
  }

  const type = eventLine.slice('event: '.length).trim();
  const payloadText = dataLine.slice('data: '.length).trim();
  const data = payloadText ? (JSON.parse(payloadText) as ChatSseEvent['data']) : {};

  return {
    type: type as ChatSseEvent['type'],
    data,
  } as ChatSseEvent;
}
