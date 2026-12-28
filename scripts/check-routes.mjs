// Every address of the API must say who may use it. A new one without a rule stops the pull request.
// Run: npm run check:routes
//  - route({ perm: ... })   only people with this right (the normal case)
//  - route({})              everybody who is logged in: must be in LOGGED_IN below
//  - route({ public: true}) everybody on the internet: must be in PUBLIC below
//  - no route() at all      checks by itself: must be in OWN_CHECK below
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PUBLIC = [
  "v1/auth/2fa/confirm POST", // these need the ticket of a right password
  "v1/auth/2fa/setup POST",
  "v1/auth/login/code POST",
  "v1/auth/login POST",
  "v1/auth/logout POST",
  "v1/auth/forgot POST",
  "v1/auth/reset POST", // needs the code from the SMS
  "v1/messages/status POST", // checks the signature of Twilio
  "v1/settings/public GET", // only the name, logo and colors
];
const LOGGED_IN = [
  "v1/alerts GET", // these show or change only what belongs to this person
  "v1/alerts POST",
  "v1/alerts/[id] POST",
  "v1/auth/me GET",
  "v1/auth/password POST",
  "v1/me/prefs PATCH",
  "v1/me/emails GET", // only the own address and choices; roles that get no emails are refused
  "v1/me/emails PUT",
  "v1/search GET", // checks the rights for each kind of result
  "v1/uploads POST", // checks the rights for each folder
  "v1/branches GET", // lists that every form needs
  "v1/categories GET",
  "v1/item-tags GET", // the list for the counter form: only names
  "v1/cities GET",
  "v1/countries GET",
  "v1/payment-types GET",
];
const OWN_CHECK = [
  "health GET", // only "ok" or "not ok"
  "v1/cron GET", // needs CRON_SECRET
  "v1/files/[...path] GET", // only the logo is public, the rest needs a login
];

const root = "src/app/api";
const files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith("route.ts"));
const problems = [];
const seen = new Set();
for (const file of files) {
  const text = readFileSync(join(root, file), "utf8");
  const address = file.replace(/\\/g, "/").replace(/\/route\.ts$/, "");
  for (const m of text.matchAll(/export (?:const|async function|function) (GET|POST|PUT|PATCH|DELETE)\b/g)) {
    const name = `${address} ${m[1]}`;
    // The options are the first { ... } after "route(".
    const options = /^\s*=\s*route\(\s*\{([^}]*)\}/.exec(text.slice(m.index + m[0].length))?.[1];
    const [list, kind] =
      options === undefined
        ? [OWN_CHECK, "has no route({ ... })"]
        : /\bpublic:\s*true/.test(options)
          ? [PUBLIC, "is open for everybody on the internet"]
          : /\bperm:/.test(options)
            ? [null, ""]
            : [LOGGED_IN, "is open for everybody who is logged in"];
    if (!list) continue;
    seen.add(name);
    if (!list.includes(name))
      problems.push(`${name}: ${kind}. Add perm, or add it to the list in this file with the reason.`);
  }
}
for (const name of [...PUBLIC, ...LOGGED_IN, ...OWN_CHECK])
  if (!seen.has(name)) problems.push(`${name}: is in a list in this file, but it is not open any more. Take it out.`);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`${files.length} API files: every address says who may use it.`);
