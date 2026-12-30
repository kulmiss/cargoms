"use client";
// Small helpers for talking to our API from the browser.
import { UPDATING_HEADER } from "@/lib/updating-words";

export class ClientError extends Error {
  constructor(
    public status: number,
    message: string,
    /** The box with the problem (it is red now, and the cursor is in it). */
    public field?: string,
  ) {
    super(message);
  }
}

/**
 * Called when the login has ended. true = stay on this page: a half-filled form is open, and the person logs in again
 * in a small window (see login-again.tsx). Otherwise we go to the login page.
 */
let loggedOut: (() => boolean) | null = null;
export const onLoggedOut = (fn: () => boolean) => (loggedOut = fn);

/**
 * For a window that changes something: only the boxes that are different from when it was opened. Else an old open
 * window puts back what a coworker changed in the meantime.
 */
export function onlyChanged<T extends object>(now: T, start: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(now).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(start[k as keyof T])),
  ) as Partial<T>;
}

/** Called when an answer says that the system is being updated (see components/updating.tsx). */
let updating: (() => void) | null = null;
export const onUpdating = (fn: (() => void) | null) => (updating = fn);

const NO_ANSWER = "No connection. Check your internet, then try again.";

/** The answer as data. No text at all is an empty answer. undefined = this is not an answer of our API. */
function readJson(text: string) {
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export const apiAddress = (path: string) => (path.startsWith("/api") ? path : `/api/v1${path}`);

export async function api<T = unknown>(
  path: string,
  opts: {
    method?: string;
    body?: unknown;
    form?: FormData;
    headers?: Record<string, string>;
    /** From useFormKey(): this form makes something new, and must be saved only once. */
    once?: FormKey;
  } = {},
): Promise<T> {
  // No answer at all (no internet, or the server is off): easy words, not "Failed to fetch". Status 0 = no answer.
  const res = await fetch(apiAddress(path), {
    method: opts.method ?? (opts.body || opts.form ? "POST" : "GET"),
    headers: {
      ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(opts.once ? { "x-form-key": opts.once.key } : {}),
      ...opts.headers,
    },
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    credentials: "same-origin",
  }).catch(() => {
    throw new ClientError(0, NO_ANSWER);
  });
  if (res.headers.get(UPDATING_HEADER)) updating?.();
  const inApp = typeof window !== "undefined" && !location.pathname.startsWith("/login");
  if (res.status === 401 && inApp && !path.startsWith("/auth/login") && !loggedOut?.()) {
    location.href = "/login?next=" + encodeURIComponent(location.pathname + location.search);
  }
  // The internet can stop in the middle of the answer. Before, half an answer counted as an empty good one: a list page
  // crashed ("Something went wrong"), and a save said "Saved" without its number.
  const text = await res.text().catch(() => {
    throw new ClientError(0, NO_ANSWER);
  });
  const data = readJson(text);
  // A good answer that is not from our system: for example the login page of a hotel Wi-Fi.
  if (res.ok && data === undefined) throw new ClientError(0, NO_ANSWER);
  if (!res.ok) {
    const marked = data?.field && opts.method !== "GET" && markField(String(data.field));
    throw new ClientError(
      res.status,
      data?.error ?? "Something went wrong. Please try again.",
      marked ? String(data.field) : undefined,
    );
  }
  if (opts.once) opts.once.key = newKey(); // saved: the next thing made with this form is a new one
  return data as T;
}

/**
 * The key of one form. The internet can stop just after a save: the page gets no answer, and the person presses Save
 * again. The same key tells the server that it is the same form, so it is not saved two times.
 */
export type FormKey = { key: string };
export const newKey = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/**
 * A form did not pass the check of the server: mark the wrong box red and put the cursor in it.
 * Boxes that can be marked have data-field="the name in the form". Only the window on top is searched.
 * A long form uses the whole name ("sender.phone", "boxes.0.weightKg"). Gives true when the box was found.
 */
export function markField(path: string) {
  const windows = document.querySelectorAll<HTMLElement>("[role=dialog][aria-modal=true]");
  const place = windows.length ? windows[windows.length - 1] : document.querySelector<HTMLElement>("main");
  const names = path.split(".").filter((p) => !/^\d+$/.test(p));
  const row = Number(path.split(".").find((p) => /^\d+$/.test(p)) ?? 0); // the 3rd line of a list has number 2
  const all = place?.querySelectorAll<HTMLElement>(`[data-field="${CSS.escape(names[names.length - 1] ?? "")}"]`);
  const box = place?.querySelector<HTMLElement>(`[data-field="${CSS.escape(path)}"]`) ?? all?.[row] ?? all?.[0];
  if (!box || box.offsetParent === null) return false;
  box.setAttribute("aria-invalid", "true");
  const ok = () => box.removeAttribute("aria-invalid");
  box.addEventListener("input", ok, { once: true });
  box.addEventListener("change", ok, { once: true });
  // In the middle of the screen: at the top, the bar of the app can cover it.
  box.scrollIntoView({ block: "center" });
  box.focus({ preventScroll: true });
  return true;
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

// How many photos are on their way to the server now. Before, "Save" could be pressed while a photo was still going,
// and the item was saved without it.
let going = 0;
const watchers = new Set<() => void>();
const count = (n: number) => {
  going += n;
  watchers.forEach((f) => f());
};
export const photoGoing = () => going > 0;
export const watchPhotos = (f: () => void) => {
  watchers.add(f);
  return () => void watchers.delete(f);
};
export const PHOTO_WAIT = "Please wait. The photo is not ready yet.";

export async function upload(file: File, folder: "proof" | "items" | "branding" | "damage") {
  count(1);
  try {
    // A logo often has no background. As a JPEG the empty part became black, so it stays a PNG.
    const small = await (folder === "branding" && file.type !== "image/jpeg"
      ? shrinkImage(file, 1200, "image/png")
      : shrinkImage(file));
    const form = new FormData();
    form.set("file", small);
    const r = await api<{ url: string }>(`/uploads?folder=${folder}`, { form });
    return r.url;
  } finally {
    count(-1);
  }
}

/** Make photos smaller before sending, so uploads are fast on slow internet. */
export async function shrinkImage(
  file: File,
  max = 1600,
  type: "image/jpeg" | "image/png" = "image/jpeg",
): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml" || file.size < 300_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), type, 0.8));
    if (type === "image/png" && blob.size > file.size) return file; // it did not get smaller
    return new File([blob], file.name.replace(/\.\w+$/, type === "image/png" ? ".png" : ".jpg"), { type });
  } catch {
    return file;
  }
}
