export type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

export interface HttpOptions {
  /** Used in error messages. */
  serviceName: string;
  baseUrl: string;
  headers: Record<string, string>;
  fetch: FetchFn;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const MAX_ATTEMPTS = 4;
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Normalises a server address and refuses anything that would send a token unencrypted.
 * Plain HTTP to this machine is allowed only when tests ask for it.
 */
export function normalizeBaseUrl(value: string, allowInsecureLoopback = false): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('Enter a full server address, such as https://jira.example.com');
  }
  const insecureAllowed = allowInsecureLoopback && url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname);
  if (url.protocol !== 'https:' && !insecureAllowed) {
    throw new Error('The server address must start with https://');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('The server address must not contain credentials, a query or a fragment.');
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

function describeStatus(service: string, status: number): string {
  switch (status) {
    case 401:
      return `${service} rejected the token (401). Check that it is valid and has not expired.`;
    case 403:
      return `The ${service} token does not have permission for this (403).`;
    case 404:
      return `${service} could not find what was asked for (404). Check the server address and the ids.`;
    case 429:
      return `${service} is rate limiting requests (429). Try again later.`;
    default:
      return `${service} returned an error (${status}).`;
  }
}

/** The server's own explanation of a refusal, if it gave a readable one. Never repeats the token. */
async function reasonFrom(response: Response, headers: Record<string, string>): Promise<string> {
  const text = (await response.text().catch(() => '')).trim();
  let reason = text.startsWith('<') ? '' : text;
  try {
    const body = JSON.parse(text) as { errorMessages?: string[]; message?: unknown; error?: { message?: unknown } };
    const message = body.errorMessages?.join(' ') || body.error?.message || body.message;
    reason = typeof message === 'string' ? message : '';
  } catch {
    // Not JSON: keep the plain text.
  }
  for (const value of Object.values(headers)) {
    const secret = value.split(/[ =]/).at(-1) ?? '';
    if (secret.length >= 8) {
      reason = reason.replaceAll(secret, '***');
    }
  }
  return reason.replace(/\s+/g, ' ').slice(0, 300);
}

export type QueryParams = Record<string, string | number | string[] | undefined>;

export class HttpClient {
  constructor(private readonly options: HttpOptions) {}

  /** The app only reads from the services, so GET is the only method. */
  async get<T>(path: string, query?: QueryParams): Promise<{ data: T; headers: Headers }> {
    const { serviceName, baseUrl, headers, fetch, timeoutMs = 30_000 } = this.options;
    const sleep = this.options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    const url = new URL(`${baseUrl}${path}`);
    for (const [name, value] of Object.entries(query ?? {})) {
      for (const item of Array.isArray(value) ? value : [value]) {
        if (item !== undefined) {
          url.searchParams.append(name, String(item));
        }
      }
    }

    for (let attempt = 1; ; attempt += 1) {
      const backoff = 1000 * 2 ** (attempt - 1);
      let response: Response;
      try {
        response = await fetch(url.toString(), {
          method: 'GET',
          headers: { Accept: 'application/json', ...headers },
          // A redirect could carry the token elsewhere, or lead to a single sign-on page.
          redirect: 'error',
          credentials: 'omit',
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        if (attempt < MAX_ATTEMPTS) {
          await sleep(backoff);
          continue;
        }
        const reason = error instanceof Error ? error.message : String(error);
        throw new ApiError(
          `Could not reach ${serviceName} at ${url.origin}. Check the address, your network or VPN. (${reason})`,
        );
      }

      if (RETRYABLE_STATUSES.has(response.status) && attempt < MAX_ATTEMPTS) {
        const retryAfter = Number(response.headers.get('retry-after'));
        await sleep(retryAfter > 0 ? Math.min(retryAfter, 60) * 1000 : backoff);
        continue;
      }
      if (!response.ok) {
        const reason = await reasonFrom(response, headers);
        const said = reason ? ` ${serviceName} said: ${reason}` : '';
        throw new ApiError(
          `${describeStatus(serviceName, response.status)} Request: ${path}.${said}`,
          response.status,
        );
      }

      try {
        return { data: (await response.json()) as T, headers: response.headers };
      } catch {
        throw new ApiError(`${serviceName} did not answer with JSON. Check the server address.`, response.status);
      }
    }
  }
}
