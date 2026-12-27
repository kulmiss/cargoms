import { fail } from "./api";

// Pages for long lists: ?page=1&take=25&sort=<key>&order=asc|desc
// "paged" is false when the caller did not ask for a page (old callers, like small boxes on other screens).
export function pageArgs<O>(q: URLSearchParams, sorts: Record<string, (dir: "asc" | "desc") => O>, maxTake = 100) {
  const paged = q.has("page");
  const page = Math.min(1_000_000, Math.max(1, Math.floor(Number(q.get("page"))) || 1)); // a giant page number must not crash
  const take = Math.min(maxTake, Math.max(1, Math.floor(Number(q.get("take"))) || 25));
  const dir: "asc" | "desc" = q.get("order") === "asc" ? "asc" : "desc";
  const key = q.get("sort");
  if (key && !Object.hasOwn(sorts, key)) fail(400, "Unknown sort.");
  return { paged, page, take, skip: (page - 1) * take, sort: key ? sorts[key](dir) : null };
}
