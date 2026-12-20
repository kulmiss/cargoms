import { Search } from "lucide-react";
import { goTrack } from "./actions";

// The code search box. It stays at the top of the screen on the search page and the result page.
export function TrackSearch({ code = "", autoFocus = false }: { code?: string; autoFocus?: boolean }) {
  return (
    <div className="sticky top-0 z-20 -mx-4 bg-slate-50/90 px-4 py-3 backdrop-blur">
      <form action={goTrack} role="search" className="flex gap-2">
        <label htmlFor="track-code" className="sr-only">
          Tracking code
        </label>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            id="track-code"
            key={code}
            name="code"
            defaultValue={code}
            required
            autoFocus={autoFocus}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="search"
            placeholder="Code, like ADD-48213"
            className="input h-12 rounded-xl pl-11 font-mono text-base uppercase shadow-sm placeholder:font-sans placeholder:normal-case sm:text-lg"
          />
        </div>
        <button className="h-12 shrink-0 rounded-xl bg-brand px-5 font-semibold text-white shadow-sm hover:bg-brand-600 active:scale-[.98]">
          Track
        </button>
      </form>
    </div>
  );
}

// Shown when the owner turned tracking off in settings.
export function TrackingOff() {
  return (
    <div className="card mx-auto mt-6 max-w-md p-8 text-center">
      <h1 className="text-lg font-semibold">Tracking is not open now</h1>
      <p className="mt-1 text-sm text-slate-500">Please call your branch to ask about your item.</p>
    </div>
  );
}
