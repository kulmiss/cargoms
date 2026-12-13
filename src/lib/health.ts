// Small in-memory counters for the Watchdog "system health" part.
type Stat = { path: string; ms: number; status: number; at: number };
const recent: Stat[] = [];

export function recordRequest(path: string, ms: number, status: number) {
  recent.push({ path, ms, status, at: Date.now() });
  if (recent.length > 2000) recent.splice(0, recent.length - 2000);
}

export function takeStats() {
  const out = recent.splice(0, recent.length);
  return out;
}

export function peekStats() {
  return recent.slice();
}
