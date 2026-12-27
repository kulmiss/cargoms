import { z } from "zod";
import { route, body, ApiError } from "@/lib/api";
import { oneScan, SCAN_STEPS } from "@/modules/scan/service";

/** Older than this = the phone had no internet when it was made. */
const LATE_MS = 60_000;

const Schema = z.object({
  // What the clock of the phone says now. If it is wrong, the times of the scans are put right.
  phoneTime: z.iso.datetime({ offset: true }),
  scans: z
    .array(
      z.object({
        id: z.string().min(1).max(100), // the app's own number of this scan. It comes back in the answer.
        text: z.string().min(1).max(500),
        step: z.enum(SCAN_STEPS),
        at: z.iso.datetime({ offset: true }),
      }),
    )
    .min(1)
    .max(100, "Please send 100 scans at most."),
});

// Scans that the driver app kept while there was no internet. Each scan has its own answer: one bad scan does not stop
// the others. Sending the same scan again is safe: the answer is then "already".
// retry = nothing was saved because of a problem here: keep the scan and send it again.
export const POST = route({ perm: ["scan.do", "trips.drive"], feature: "scan" }, async ({ req, user }) => {
  const { scans, phoneTime } = await body(req, Schema);
  const wrong = Date.now() - new Date(phoneTime).getTime();
  const answers = [];
  // One after the other, the oldest first: "taken" comes before "given to the airline".
  for (const { id, text, step, at } of [...scans].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)))
    try {
      const made = Date.parse(at) + wrong;
      // The app sends every scan here, also with good internet. Only an old one is "made without internet".
      const late = Date.now() - made > LATE_MS;
      const r = await oneScan(user, { text, step, at: late ? new Date(made) : undefined });
      answers.push({ id, ok: true as const, already: "already" in r && r.already, message: r.message });
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 500;
      if (status === 500) console.error(e);
      answers.push({
        id,
        ok: false as const,
        retry: status === 409 || status >= 500,
        error: e instanceof ApiError ? e.message : "Something went wrong. Please try again.",
      });
    }
  return { answers };
});
