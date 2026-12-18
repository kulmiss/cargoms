"use client";
// Small helpers for talking to our API from the browser.

export class ClientError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const res = await fetch(path.startsWith("/api") ? path : `/api/v1${path}`, {
    method: opts.method ?? (opts.body || opts.form ? "POST" : "GET"),
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    credentials: "same-origin",
  });
  if (res.status === 401 && typeof window !== "undefined" && !location.pathname.startsWith("/login")) {
    location.href = "/login?next=" + encodeURIComponent(location.pathname + location.search);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ClientError(res.status, data.error ?? "Something went wrong. Please try again.");
  return data as T;
}

export const fetcher = (url: string) => api(url);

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
