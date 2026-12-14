export interface StaffUserInfo {
  username: string;
  name: string;
  role: 'outlet' | 'kitchen' | 'admin';
  outletId?: string;
  badgeColor: string;
  loggedInAt: string;
}

export interface StaffLoginResponse {
  success: boolean;
  token?: string;
  user?: StaffUserInfo;
  error?: string;
}

export interface ParsedAuthAttempt {
  retryable: boolean;
  result: StaffLoginResponse;
}

interface RawAuthJson {
  success?: unknown;
  token?: unknown;
  user?: StaffUserInfo;
  error?: unknown;
}

function tryParseJson(rawBody: string): RawAuthJson | null {
  const trimmed = rawBody.trim();
  if (!trimmed || trimmed.startsWith('<')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' ? (parsed as RawAuthJson) : null;
  } catch {
    return null;
  }
}

export function parseAuthApiResponse(
  status: number,
  rawBody: string,
  contentType?: string | null
): ParsedAuthAttempt {
  const isHtml =
    (contentType && contentType.toLowerCase().includes('text/html')) ||
    rawBody.trim().startsWith('<');
  const parsed = isHtml ? null : tryParseJson(rawBody);

  if (status >= 200 && status < 300 && parsed?.success === true && typeof parsed.token === 'string' && parsed.user) {
    return {
      retryable: false,
      result: {
        success: true,
        token: parsed.token,
        user: parsed.user,
      },
    };
  }

  if ((status === 400 || status === 401 || status === 403) && parsed) {
    return {
      retryable: false,
      result: {
        success: false,
        error:
          typeof parsed.error === 'string' && parsed.error.trim()
            ? parsed.error
            : 'Username atau password tidak valid.',
      },
    };
  }

  if (status === 429 || status >= 500 || !parsed) {
    const serverError =
      parsed && typeof parsed.error === 'string' && parsed.error.trim()
        ? parsed.error
        : 'Tidak dapat menghubungi server autentikasi. Coba lagi sesaat.';
    return {
      retryable: true,
      result: {
        success: false,
        error: serverError,
      },
    };
  }

  return {
    retryable: false,
    result: {
      success: false,
      error:
        typeof parsed.error === 'string' && parsed.error.trim()
          ? parsed.error
          : 'Username atau password tidak valid.',
    },
  };
}

export type FetchLike = (
  input: string,
  init?: RequestInit
) => Promise<{
  status: number;
  headers?: { get(name: string): string | null };
  text(): Promise<string>;
}>;

export interface LoginRetryOptions {
  fetchImpl: FetchLike;
  url?: string;
  headers: Record<string, string>;
  username: string;
  password: string;
  maxAttempts?: number;
  retryDelaysMs?: number[];
  timeoutMs?: number;
  sleepImpl?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function performStaffLoginRequest(
  options: LoginRetryOptions
): Promise<StaffLoginResponse> {
  const {
    fetchImpl,
    url = '/api/auth/login',
    headers,
    username,
    password,
    maxAttempts = 3,
    retryDelaysMs = [350, 800],
    timeoutMs = 8000,
    sleepImpl = defaultSleep,
  } = options;

  let lastError = 'Tidak dapat menghubungi server autentikasi. Coba lagi sesaat.';

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ username: username.trim(), password }),
        signal: controller?.signal,
      });

      const rawBody = await res.text();
      const contentType = res.headers?.get('content-type') ?? null;
      const parsedAttempt = parseAuthApiResponse(res.status, rawBody, contentType);

      if (!parsedAttempt.retryable || attempt === maxAttempts - 1) {
        return parsedAttempt.result;
      }

      lastError = parsedAttempt.result.error || lastError;
    } catch {
      if (attempt === maxAttempts - 1) {
        return {
          success: false,
          error: lastError,
        };
      }
    } finally {
      if (timer) clearTimeout(timer);
    }

    const delay = retryDelaysMs[attempt] ?? retryDelaysMs[retryDelaysMs.length - 1] ?? 400;
    if (delay > 0) {
      await sleepImpl(delay);
    }
  }

  return {
    success: false,
    error: lastError,
  };
}
