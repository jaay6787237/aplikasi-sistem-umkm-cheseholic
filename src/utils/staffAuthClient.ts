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
  code?: string;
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
  code?: unknown;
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
  const parsedCode =
    parsed && typeof parsed.code === 'string' && parsed.code.trim()
      ? parsed.code.trim()
      : undefined;
  const parsedError =
    parsed && typeof parsed.error === 'string' && parsed.error.trim()
      ? parsed.error.trim()
      : undefined;

  if (
    status >= 200 &&
    status < 300 &&
    parsed?.success === true &&
    typeof parsed.token === 'string' &&
    parsed.user
  ) {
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
        code: parsedCode,
        error: parsedError || 'Username atau password salah.',
      },
    };
  }

  // Deterministic JSON 500 error from backend (e.g. missing DATABASE_URL or Neon PostgreSQL query error)
  if (status >= 500 && parsed && parsedError) {
    return {
      retryable: false,
      result: {
        success: false,
        code: parsedCode || 'SERVER_ERROR',
        error: parsedError,
      },
    };
  }

  if (status === 404) {
    return {
      retryable: false,
      result: {
        success: false,
        code: 'ENDPOINT_NOT_FOUND',
        error:
          parsedError ||
          'Endpoint /api/auth/login tidak ditemukan (HTTP 404). Pastikan Serverless Function Vercel sudah ter-deploy.',
      },
    };
  }

  if (status === 405) {
    return {
      retryable: false,
      result: {
        success: false,
        code: 'METHOD_NOT_ALLOWED',
        error:
          parsedError ||
          'Metode HTTP untuk /api/auth/login ditolak server (HTTP 405).',
      },
    };
  }

  if (status === 429 || status === 502 || status === 503 || status === 504) {
    return {
      retryable: true,
      result: {
        success: false,
        code: parsedCode || `HTTP_${status}`,
        error:
          parsedError ||
          `Gateway server autentikasi sementara belum siap (HTTP ${status}).`,
      },
    };
  }

  if (status >= 500 || !parsed) {
    const snippet = rawBody.trim().replace(/\s+/g, ' ').slice(0, 140);
    return {
      retryable: status >= 500,
      result: {
        success: false,
        code: parsedCode || `HTTP_${status || 'INVALID_RESPONSE'}`,
        error:
          parsedError ||
          (isHtml
            ? `Server /api/auth/login mengembalikan halaman HTML error (HTTP ${status}). Periksa log Serverless Function Vercel.`
            : `Respons JSON dari /api/auth/login tidak valid (HTTP ${status}${snippet ? `: ${snippet}` : ''}).`),
      },
    };
  }

  return {
    retryable: false,
    result: {
      success: false,
      code: parsedCode,
      error: parsedError || 'Username atau password tidak valid.',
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
    retryDelaysMs = [400, 1000],
    timeoutMs = 10000,
    sleepImpl = defaultSleep,
  } = options;

  let lastError = 'Koneksi ke /api/auth/login gagal tanpa respons dari server.';
  let lastCode: string | undefined;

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

      if (!parsedAttempt.result.success) {
        console.error(
          `[Auth Client] Gagal login pada ${url} (HTTP ${res.status}, percobaan ${attempt + 1}/${maxAttempts}):`,
          parsedAttempt.result.error
        );
      }

      if (!parsedAttempt.retryable || attempt === maxAttempts - 1) {
        return parsedAttempt.result;
      }

      lastError = parsedAttempt.result.error || lastError;
      lastCode = parsedAttempt.result.code;
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      const detail = err instanceof Error ? err.message : String(err);
      lastCode = isAbort ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR';
      lastError = isAbort
        ? `Permintaan ke ${url} timeout setelah ${Math.round(timeoutMs / 1000)} detik.`
        : `Gagal terhubung ke ${url}: ${detail}`;

      console.error(
        `[Auth Client] Error jaringan saat mengakses ${url} (percobaan ${attempt + 1}/${maxAttempts}):`,
        detail
      );

      if (attempt === maxAttempts - 1) {
        return {
          success: false,
          code: lastCode,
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
    code: lastCode,
    error: lastError,
  };
}
