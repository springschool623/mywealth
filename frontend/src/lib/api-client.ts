import type { ApiErrorEnvelope, ApiSuccessEnvelope } from '@mywealth/shared';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown> | unknown[],
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api/v1';

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
  const response = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });

  const payload = (await response.json().catch(() => null)) as
    | ApiSuccessEnvelope<T>
    | ApiErrorEnvelope
    | null;

  if (!response.ok) {
    if (payload && 'error' in payload) {
      throw new ApiClientError(
        response.status,
        payload.error.code,
        payload.error.message,
        payload.error.details,
      );
    }
    throw new ApiClientError(
      response.status,
      'HTTP_ERROR',
      `Yêu cầu thất bại với mã trạng thái ${response.status}`,
    );
  }

  if (!payload || !('data' in payload)) {
    throw new ApiClientError(response.status, 'INVALID_RESPONSE', 'Phản hồi API không hợp lệ');
  }

  return payload.data;
}
