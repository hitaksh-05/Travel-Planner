import type { ErrorCode } from '@/lib/domain/types';

/**
 * `NETWORK`: the server was not reached, or its answer never arrived.
 * `CURRENCY_CHANGED`: not sent, because its amounts are in the trip's old currency.
 */
export type ApiErrorCode = ErrorCode | 'NETWORK' | 'CURRENCY_CHANGED';

/** A request that failed. `errorText` puts it into words. */
export class ApiError extends Error {
  constructor(
    /** 0 without an answer. */
    readonly status: number,
    readonly code: ApiErrorCode,
    readonly details?: unknown,
    /** Finds the failure in the server's log. */
    readonly ref?: string,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

/** Calls this site's own server. Throws `ApiError`, or the browser's `AbortError` when cancelled through `signal`. */
export async function api<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let status = 0;
  let text: string;
  try {
    const response = await fetch(path, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      signal,
    });
    status = response.status;
    text = await response.text();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, 'NETWORK');
  }

  const answer = parse(text);
  if (status < 400 && answer !== undefined) return answer as T;
  const { code, details, ref } = (answer as { error?: Partial<ApiError> } | null | undefined)?.error ?? {};
  throw new ApiError(status, code ?? 'INTERNAL', details, ref);
}

/** Undefined when it is not JSON, such as an error page of the hosting company. */
function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
