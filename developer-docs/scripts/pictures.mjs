// Makes the pictures of the system for these docs, with the demo data (all names are made up).
// 1. In the main folder: npm run build, then scripts/test-server.sh (a fresh test copy on port 3100).
// 2. Here: node scripts/pictures.mjs            all pictures
//          node scripts/pictures.mjs home scan  only these
import { createHmac } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { DOCS, ROOT } from "./repo.mjs";

// Playwright and sharp come from the main folder (npm ci there first).
const need = createRequire(join(ROOT, "package.json"));
const { chromium, devices } = need("@playwright/test");
const sharp = need("sharp");

const BASE = process.env.TEST_BASE_URL ?? "http://localhost:3100";
const OUT = join(DOCS, "pages", "public", "pictures");
const PASSWORD = "demo1234"; // the demo password
// The test code app: the same made-up secret as in scripts/test-server.sh.
const TEST_SECRET = readFileSync(join(ROOT, "scripts/test-server.sh"), "utf8").match(/"totpSecret\\" = '(\w+)'/)[1];
const PEOPLE = {
  admin: "+251900000000",
  owner: "+251911000001",
  manager: "+251911000010",
  counter: "+251911000011",
  dire: "+251911000020",
  driver: "+251911000060",
};

/** The 6 numbers that the authenticator app shows now. */
function codeNow() {
  const bits = [...TEST_SECRET]
    .map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0"))
    .join("");
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const mac = createHmac("sha1", key).update(step).digest();
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1e6).padStart(6, "0");
}

const tokens = {};
async function login(who) {
  if (tokens[who]) return tokens[who];
  const post = async (path, body) =>
    (
      await fetch(`${BASE}/api/v1${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      })
    ).json();
  let r = await post("/auth/login", { phone: PEOPLE[who], password: PASSWORD });
  if (r.ticket) r = await post("/auth/login/code", { ticket: r.ticket, code: codeNow() });
  if (!r.token) throw new Error(`Login of ${who} did not work: ${JSON.stringify(r)}. Start the test copy again.`);
  return (tokens[who] = r.token);
}
const ask = async (who, path) =>
  (await fetch(`${BASE}/api/v1${path}`, { headers: { authorization: `Bearer ${await login(who)}` } })).json();

const send = async (who, path, body) => {
  const headers = { authorization: `Bearer ${await login(who)}` };
  const form = body instanceof FormData;
  if (!form) headers["content-type"] = "application/json";
  const r = await fetch(`${BASE}/api/v1${path}`, { method: "POST", headers, body: form ? body : JSON.stringify(body) });
  const data = await r.json();
  if (!r.ok) console.log("     ", path, data.error);
  return data;
};

/** The demo data has no money out and no damage report. Add a few, one time, so these pages are not empty. */
async function prepare() {
  if (!(await ask("owner", "/money-out")).lines?.length) {
    const { paymentTypes } = await ask("manager", "/shipments/form-data");
    const cash = paymentTypes.find((p) => p.name === "Cash").id;
    for (const [kind, what, amount] of [
      ["COST", "Fuel for the car", 850],
      ["COST", "Rent of the branch", 12000],
      ["BANK", "Commercial bank", 20000],
    ])
      await send("manager", "/money-out", {
        kind,
        what,
        amount,
        currency: "ETB",
        paymentTypeId: cash,
        formKey: `picture-${what}`,
      });
  }
  if (!(await ask("owner", "/damage")).reports?.length) {
    const jpg = await sharp({ create: { width: 640, height: 480, channels: 3, background: "#b98a56" } })
      .jpeg()
      .toBuffer();
    const list = (await ask("dire", "/shipments?status=READY")).shipments
      .filter((s) => s.destBranch?.name === "Dire Dawa Center")
      .slice(0, 2);
    for (const [i, s] of list.entries()) {
      const photo = new FormData();
      photo.append("file", new Blob([jpg], { type: "image/jpeg" }), "box.jpg");
      const { url } = await send("dire", "/uploads?folder=damage", photo);
      const note = ["The corner is broken. One cup inside is broken too.", "The box is wet."][i];
      await send("dire", "/damage", { shipmentId: s.id, boxNumbers: [1], note, photos: [url] });
    }
  }
}

const press = (name) => (page) => page.getByRole("button", { name }).first().click();

// name: [who, address, what to do before the picture, options]
const PICTURES = {
  login: [null, "/login"],
  forgot: [null, "/forgot"],
  website: [null, "/welcome"],
  track: [null, async () => `/t/${(await ask("owner", "/shipments?status=READY")).shipments[0].code}`],
  "public-branches": [null, "/branches"],
  home: ["owner", "/"],
  "home-manager": ["manager", "/"],
  "new-shipment": [
    "counter",
    "/shipments/new",
    async (page) => {
      // 7 cities or fewer show as buttons, more as a list.
      const city = page
        .getByRole("button", { name: /Dire Dawa/ })
        .or(page.getByRole("radio", { name: /Dire Dawa/ }))
        .first();
      await city
        .click({ timeout: 3000 })
        .catch(() => page.locator("select").first().selectOption({ label: "Dire Dawa (DIR)" }));
      for (const [i, text] of ["0911555010", "Almaz Bekele", "0911555020", "Yusuf Hassan"].entries())
        await page
          .locator("#page input[data-field^=sender], #page input[data-field^=receiver]")
          .nth(i)
          .fill(text, { timeout: 3000 });
      await page.waitForTimeout(800);
    },
  ],
  shipments: ["manager", "/shipments"],
  board: ["manager", "/shipments", press(/board/i)],
  shipment: [
    "manager",
    async () => `/shipments?open=${(await ask("manager", "/shipments?status=READY")).shipments[0].id}`,
  ],
  pickup: ["dire", async () => `/pickup?code=${(await ask("dire", "/pickup?q=")).shipments?.[0]?.code ?? ""}`],
  customers: ["owner", "/customers"],
  damage: ["owner", "/damage"],
  trips: ["driver", "/trips"],
  scan: [
    "dire",
    "/scan",
    async (page) => {
      // "Just check" looks up a box and changes nothing.
      const { shipments } = await ask("dire", "/shipments?status=READY");
      await page
        .getByRole("button", { name: "Just check" })
        .or(page.getByRole("tab", { name: "Just check" }))
        .first()
        .click();
      await page.getByPlaceholder("Box code").fill(`${shipments[0].code}-1`);
      await page.keyboard.press("Enter");
      await page.waitForTimeout(800);
    },
  ],
  incoming: ["dire", "/incoming"],
  batches: ["manager", "/batches"],
  batch: ["manager", async () => `/batches/${(await ask("manager", "/batches")).batches[0].id}`],
  supplies: ["manager", "/supplies"],
  "money-check": ["manager", "/money-check"],
  "money-out": ["manager", "/money-out"],
  requests: ["owner", "/requests"],
  reports: ["owner", "/reports"],
  messages: ["owner", "/messages"],
  watchdog: ["owner", "/watchdog"],
  activity: ["owner", "/activity"],
  alerts: ["owner", "/alerts"],
  places: ["admin", "/places"],
  "add-country": [
    "admin",
    "/places?tab=countries",
    async (page) => {
      await page.getByRole("button", { name: "Add country" }).click();
      await page.getByRole("dialog").getByLabel("Pick a country").fill("ger");
    },
  ],
  prices: ["owner", "/prices"],
  workers: ["owner", "/workers"],
  online: ["owner", "/workers/online"],
  roles: ["owner", "/roles"],
  settings: ["admin", "/settings"],
  "settings-loyalty": ["admin", "/settings?tab=loyalty"],
  "settings-item-tags": ["admin", "/settings?tab=tags"],
  "settings-decorations": ["admin", "/settings?tab=decorations"],
  "settings-tax": ["admin", "/settings?tab=tax"],
  "landing-page": ["admin", "/website"],
  features: ["admin", "/features"],
  help: ["manager", "/help"],
  search: [
    "manager",
    "/shipments",
    async (page) => {
      await page.keyboard.press("Control+k");
      await page.keyboard.type("ADD");
      await page.waitForTimeout(1200);
    },
  ],
  receipt: ["counter", async () => `/print/${(await ask("counter", "/shipments")).shipments[0].id}`],
  "phone-home": ["manager", "/", null, { phone: true }],
  "phone-shipments": ["manager", "/shipments", null, { phone: true }],
  "phone-scan": ["dire", "/scan", null, { phone: true }],
};

await prepare();
const only = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(
  process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
);
for (const [name, [who, address, before, options]] of Object.entries(PICTURES)) {
  if (only.length && !only.includes(name)) continue;
  const phone = options?.phone;
  const context = await browser.newContext(
    phone ? { ...devices["Pixel 7"] } : { viewport: { width: 1360, height: 850 }, deviceScaleFactor: 1.5 },
  );
  if (who) await context.addCookies([{ name: "cms_session", value: await login(who), url: BASE }]);
  const page = await context.newPage();
  try {
    await page.goto(BASE + (typeof address === "string" ? address : await address()));
    await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
    await before?.(page);
    await page.waitForTimeout(700);
    const png = await page.screenshot();
    await sharp(png)
      .resize({ width: phone ? 720 : 1700, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(join(OUT, `${name}.webp`));
    console.log("ok   ", name);
  } catch (e) {
    console.log("FAILED", name, String(e).split("\n")[0]);
  }
  await context.close();
}
await browser.close();
