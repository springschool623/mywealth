export interface ApiMeta {
  timestamp: string;
}

export interface ApiSuccessEnvelope<T> {
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: Record<string, unknown> | unknown[];
}

export interface ApiErrorEnvelope {
  error: ApiErrorDetail;
  meta: ApiMeta;
}

export interface HealthCheckData {
  status: 'ok';
  service: string;
  version: string;
}
