const TOKEN_KEY = "aether_access_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  detail: unknown;
  constructor(status: number, message: string, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  onLocked?: (reason: string) => void
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const resp = await fetch(path, {
    ...options,
    headers,
    credentials: "include",
  });

  let data: unknown = {};
  if (typeof resp.text === "function") {
    const text = await resp.text();
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { detail: text };
    }
  } else if (typeof (resp as unknown as { json?: () => Promise<unknown> }).json === "function") {
    data = await (resp as unknown as { json: () => Promise<unknown> }).json();
  }

  if (resp.status === 423) {
    const detail = (data as { detail?: { lock_reason?: string; message?: string } })?.detail;
    const reason = detail?.lock_reason || detail?.message || "Session locked by AETHER Sentinel";
    onLocked?.(reason);
    throw new ApiError(423, reason, detail);
  }

  if (!resp.ok) {
    const detail = (data as { detail?: unknown })?.detail;
    const msg =
      typeof detail === "string"
        ? detail
        : typeof detail === "object" && detail && "message" in detail
          ? String((detail as { message: string }).message)
          : `HTTP ${resp.status}`;
    throw new ApiError(resp.status, msg, detail);
  }

  return data as T;
}
