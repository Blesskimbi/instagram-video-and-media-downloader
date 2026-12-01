/** Typed client for the McLevi Down API. */

export const API_ERROR_CODES = [
  'invalid_url',
  'private_or_login_required',
  'not_a_video',
  'not_found',
  'rate_limited',
  'server_error',
  'network_error',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** One video inside a post. For a carousel there is more than one. */
export interface VideoItem {
  /** Position among the *videos* of the post; pass straight back as `index`. */
  index: number;
  thumbnail: string | null;
  duration: number | null;
  width: number | null;
  height: number | null;
}

export interface InfoResponse {
  post_id: string;
  title: string;
  uploader: string;
  thumbnail: string | null;
  duration: number | null;
  width: number | null;
  height: number | null;
  is_carousel: boolean;
  videos: VideoItem[];
}

export interface ApiErrorBody {
  error: string;
  message: string;
}

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;

  constructor(code: ApiErrorCode, message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

function isApiErrorCode(value: string): value is ApiErrorCode {
  return (API_ERROR_CODES as readonly string[]).includes(value);
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.error === 'string' && typeof candidate.message === 'string';
}

function isInfoResponse(value: unknown): value is InfoResponse {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.post_id === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.uploader === 'string' &&
    Array.isArray(candidate.videos)
  );
}

/** Fetch metadata for a validated Instagram URL. Throws `ApiError` on failure. */
export async function fetchInfo(url: string, signal?: AbortSignal): Promise<InfoResponse> {
  let response: Response;
  try {
    response = await fetch(`/api/info?url=${encodeURIComponent(url)}`, {
      headers: { Accept: 'application/json' },
      ...(signal ? { signal } : {}),
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
    throw new ApiError('network_error', "Couldn't reach the server. Check your connection and try again.");
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    if (isApiErrorBody(payload)) {
      const code: ApiErrorCode = isApiErrorCode(payload.error) ? payload.error : 'server_error';
      throw new ApiError(code, payload.message, response.status);
    }
    // Our API always answers with a JSON {error, message} body, so a failure
    // carrying anything else never actually reached it -- a proxy or gateway
    // error, or the API process being down. Reporting that as `server_error`
    // ("something went wrong on our side") sends people looking in the wrong
    // place, so it is surfaced as a connectivity problem instead.
    throw new ApiError(
      'network_error',
      "Couldn't reach the download service. Please try again in a moment.",
      response.status,
    );
  }

  if (!isInfoResponse(payload)) {
    throw new ApiError('server_error', 'The server sent back an unexpected response.', response.status);
  }

  return payload;
}

/**
 * Build the download href. This is used as a plain `<a href>` so the browser
 * handles the streamed response natively — nothing is buffered into JS memory,
 * which matters because these files are often tens of megabytes.
 */
export function buildDownloadUrl(url: string, index?: number): string {
  const params = new URLSearchParams({ url });
  if (typeof index === 'number' && index > 0) {
    params.set('index', String(index));
  }
  return `/api/download?${params.toString()}`;
}

export interface HealthResponse {
  status: string;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch('/api/health', { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new ApiError('server_error', 'Health check failed.', response.status);
  }
  return (await response.json()) as HealthResponse;
}
