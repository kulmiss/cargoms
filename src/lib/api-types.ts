// Types shared by the API (server) and the screens (browser). Only types: nothing here runs.

/**
 * What a value looks like after it is sent as JSON.
 * Dates and money (Prisma Decimal) become text, because both have toJSON().
 */
export type Jsonify<T> = T extends { toJSON(): infer J }
  ? J
  : T extends (infer U)[]
    ? Jsonify<U>[]
    : T extends readonly (infer U)[]
      ? readonly Jsonify<U>[]
      : T extends object
        ? { [K in keyof T]: Jsonify<T[K]> }
        : T;

/** A route handler from route() in src/lib/api.ts. `__out` is never set: it only carries the type of the answer. */
export type Handler<T> = ((req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>) & {
  readonly __out?: T;
};

/**
 * The JSON answer of a route, as the screen gets it.
 * Example: `import type { GET } from "@/app/api/v1/alerts/route"` and then `useSWR<ApiData<typeof GET>>("/alerts", fetcher)`.
 * A handler that returns nothing sends { ok: true }.
 */
export type ApiData<H> = H extends { __out?: infer T }
  ? | Jsonify<Exclude<T, Response | undefined | void>>
    | ([Extract<T, undefined | void>] extends [never] ? never : { ok: true })
  : never;
