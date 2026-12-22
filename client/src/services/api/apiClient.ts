import { logger } from '../../utils/logger';

/**
 * Spotly REST API Client
 * Komunikacja z modułem backendowym (Spring Boot 3 / api)
 */

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8081/api/v1';

let currentAuthToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  currentAuthToken = token;
}

export function getAuthToken(): string | null {
  return currentAuthToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function request<T>(
  endpoint: string,
  { includeSession = true, ...options }: RequestInit & { includeSession?: boolean } = {}
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const method = options.method || 'GET';
  const customHeaders = (options.headers || {}) as Record<string, string>;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...customHeaders,
  };

  if (includeSession && currentAuthToken && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${currentAuthToken}`;
  }

  let response: Response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch (err) {
    logger.error('API', `Błąd połączenia sieciowego: ${method} ${endpoint}`, {
      error: err instanceof Error ? err.message : String(err),
    });
    throw new Error('Brak połączenia z serwerem Spotly. Sprawdź połączenie sieciowe.');
  }

  if (!response.ok) {
    const errorBody = await response.text();
    let message = `HTTP ${response.status}`;
    try {
      const parsed = JSON.parse(errorBody);
      message = parsed.message || parsed.error || message;
    } catch {
      if (errorBody) message = errorBody;
    }

    logger.warn('API', `Błąd HTTP ${response.status}: ${method} ${endpoint}`, { message });

    if (response.status === 401 && includeSession && unauthorizedHandler) {
      logger.warn('AUTH', 'Sesja wygasła (401 Unauthorized) – automatyczne wylogowanie');
      setAuthToken(null);
      unauthorizedHandler();
    }

    throw new ApiError(response.status, message);
  }

  logger.debug('API', `${method} ${endpoint} -> ${response.status}`);

  if (response.status === 204) {
    return {} as T;
  }

  const text = await response.text();
  if (!text || !text.trim()) {
    return {} as T;
  }

  return JSON.parse(text);
}
