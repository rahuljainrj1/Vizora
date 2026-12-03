type ApiResult<T> = {
  data?: T;
  error?: string;
};

export async function apiFetch<T>(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(input, init);
  const payload = (await response.json().catch(() => ({}))) as ApiResult<T>;

  if (!response.ok) {
    throw new ApiError(payload.error || "Request failed", response.status);
  }

  if (!("data" in payload)) {
    throw new Error("Malformed API response");
  }

  return payload.data as T;
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function isTransientError(error: unknown) {
  return error instanceof TypeError ||
    (error instanceof ApiError && (error.status >= 500 || error.status === 429));
}

export function workspaceFetch<T>(scope: string, path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set("X-Vizora-Workspace", scope);
  return apiFetch<T>(path, { ...init, headers });
}
