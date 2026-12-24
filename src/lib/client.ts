"use client";
// Small helpers for talking to our API from the browser.

export class ClientError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Called just before we go to the login page, so a half-filled form does not stop it. */
let loggedOut: (() => void) | null = null;
export const onLoggedOut = (fn: () => void) => (loggedOut = fn);

const NO_ANSWER = "No connection. Check your internet, then try again.";

export async function api<T = unknown>(
  path: string,
  opts: { method?: string; body?: unknown; form?: FormData; headers?: Record<string, string> } = {},
): Promise<T> {
  // No answer at all (no internet, or the server is off): easy words, not "Failed to fetch". Status 0 = no answer.
  const res = await fetch(path.startsWith("/api") ? path : `/api/v1${path}`, {
    method: opts.method ?? (opts.body || opts.form ? "POST" : "GET"),
    headers: { ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}), ...opts.headers },
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    credentials: "same-origin",
  }).catch(() => {
    throw new ClientError(0, NO_ANSWER);
  });
  if (res.status === 401 && typeof window !== "undefined" && !location.pathname.startsWith("/login")) {
    loggedOut?.();
    location.href = "/login?next=" + encodeURIComponent(location.pathname + location.search);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ClientError(res.status, data.error ?? "Something went wrong. Please try again.");
  return data as T;
}

/** The message to show for a failed action (api() throws a ClientError with a clear message). */
export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** The HTTP status of a failed api() call (for example 409), or undefined. */
export function errorStatus(e: unknown): number | undefined {
  return e instanceof ClientError ? e.status : undefined;
}

/** For useSWR. Give the answer type to useSWR: useSWR<ApiData<typeof GET>>(url, fetcher). */
export const fetcher = <T>(url: string) => api<T>(url);

/**
 * For a check that also runs while the worker looks at another tab. Then it says "x-background", so the server does
 * not count it as work: the auto logout and "Online now" stay right (see getUserByToken).
 */
export const backgroundFetcher = <T>(url: string) =>
  api<T>(url, document.hidden ? { headers: { "x-background": "1" } } : {});

export async function upload(file: File, folder: "proof" | "items" | "branding" | "damage") {
  const small = await shrinkImage(file);
  const form = new FormData();
  form.set("file", small);
  const r = await api<{ url: string }>(`/uploads?folder=${folder}`, { form });
  return r.url;
}

/** Make photos smaller before sending, so uploads are fast on slow internet. */
export async function shrinkImage(file: File, max = 1600): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml" || file.size < 300_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.8));
    return new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
  } catch {
    return file;
  }
}
