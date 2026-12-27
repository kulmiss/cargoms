import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_WEBSITE } from "../../src/lib/website";
import { BASE, call, login, PHONES } from "./helpers";
import { testDb } from "./db";

const clean = () =>
  testDb.setting.deleteMany({ where: { key: { in: ["website", "_websiteDraft", "_websiteBefore"] } } });
const home = async () => (await fetch(`${BASE}/welcome`)).text();
const site = (x: object) => ({ ...DEFAULT_WEBSITE, ...x });

describe("Landing page: only the super admin can change it", () => {
  let sa = "";
  beforeAll(async () => {
    await clean();
    sa = await login(PHONES.superAdmin);
  });
  afterAll(clean);

  it("the owner, a manager and a counter worker get a clear no", async () => {
    for (const phone of [PHONES.owner, PHONES.boleManager, PHONES.boleCounter]) {
      const t = await login(phone);
      for (const [method, path, data] of [
        ["GET", "/website"],
        ["PUT", "/website", site({})],
        ["POST", "/website/publish"],
        ["POST", "/website/back", { to: "last" }],
      ] as const)
        expect((await call(t, method, path, data)).status, `${phone} ${method}`).toBe(403);
    }
    expect((await call(null, "GET", "/website")).status).toBe(401);
    expect((await call(await login(PHONES.owner), "PUT", "/website", site({}))).data.error).toBe(
      "Only the super admin can change the landing page.",
    );
  });

  it("nobody else can open the preview", async () => {
    const open = (token?: string) =>
      fetch(`${BASE}/website-preview`, {
        redirect: "manual",
        headers: token ? { cookie: `cms_session=${token}` } : {},
      });
    expect((await open()).status).toBe(307);
    expect((await open(await login(PHONES.owner))).status).toBe(307);
    expect((await open(sa)).status).toBe(200);
  });

  it("customers see a change only after Publish", async () => {
    const draft = site({ mainColor: "#ffbf00", texts: { "top.title": "Boxes fly with us" } });
    const saved = await call(sa, "PUT", "/website", draft);
    expect(saved.data).toEqual({ draft, changed: true, canGoBack: false });
    expect(await home()).not.toContain("Boxes fly with us");
    // Other people who can open Settings do not get the draft.
    expect(JSON.stringify((await call(sa, "GET", "/settings")).data)).not.toContain("Boxes fly with us");

    expect((await call(sa, "POST", "/website/publish")).data).toEqual({ draft, changed: false, canGoBack: true });
    const page = await home();
    expect(page).toContain("Boxes fly with us");
    expect(page).toContain("--sun:#ffbf00");
    expect((await call(sa, "POST", "/website/publish")).status).toBe(400); // nothing new
    const log = await testDb.activityLog.findFirst({ where: { entityId: "website" }, orderBy: { at: "desc" } });
    expect(log?.summary).toBe("Changed setting: Customer website");
  });

  it("the first words, or an empty box, are not kept as a change", async () => {
    const texts = { "top.title": "  ", "end.title": "Ready to send a box?" };
    expect((await call(sa, "PUT", "/website", site({ texts }))).data.draft.texts).toEqual({});
  });

  it("hides, moves and adds parts", async () => {
    const own = [{ id: "own-a1", title: "Our new office", text: "Line 1\nLine 2", image: "" }];
    const draft = site({ own, hidden: ["why", "nothing"], order: ["help", "own-a1"] });
    const saved = (await call(sa, "PUT", "/website", draft)).data.draft;
    expect(saved.hidden).toEqual(["why"]);
    expect(saved.order).toHaveLength(9);
    await call(sa, "POST", "/website/publish");
    const page = await home();
    expect(page).not.toContain('data-part="why"');
    expect(page).toContain("Our new office");
    expect(page.indexOf('data-part="help"')).toBeLessThan(page.indexOf('data-part="own-a1"'));
    for (const bad of [
      { own: [{ ...own[0], id: "x" }] },
      { own: [own[0], own[0]] },
      { own: [{ ...own[0], image: "https://example.com/a.jpg" }] },
      { own: Array.from({ length: 7 }, (_, i) => ({ ...own[0], id: `own-${i}` })) },
    ])
      expect((await call(sa, "PUT", "/website", site(bad))).status).toBe(400);
  });

  it("goes back to the last version, and forward again", async () => {
    const put = async (title: string) => {
      await call(sa, "PUT", "/website", site({ texts: { "top.title": title } }));
      expect((await call(sa, "POST", "/website/publish")).status).toBe(200);
    };
    await put("Version one");
    await put("Version two");
    const back = await call(sa, "POST", "/website/back", { to: "last" });
    expect(back.data).toMatchObject({
      changed: false,
      canGoBack: true,
      draft: { texts: { "top.title": "Version one" } },
    });
    expect(await home()).toContain("Version one");
    await call(sa, "POST", "/website/back", { to: "last" });
    expect(await home()).toContain("Version two");
    // The first design, and throwing changes away: only the draft changes.
    const first = await call(sa, "POST", "/website/back", { to: "first" });
    expect(first.data).toMatchObject({ draft: DEFAULT_WEBSITE, changed: true });
    expect(await home()).toContain("Version two");
    expect((await call(sa, "POST", "/website/back", { to: "live" })).data).toMatchObject({
      changed: false,
      draft: { texts: { "top.title": "Version two" } },
    });
    expect((await call(sa, "POST", "/website/back", { to: "other" })).status).toBe(400);
  });

  it("shows what people type as plain text, never as code", async () => {
    await call(sa, "PUT", "/website", site({ texts: { "top.title": "<script>alert(1)</script>" } }));
    await call(sa, "POST", "/website/publish");
    expect(await home()).toContain("&lt;script&gt;alert(1)&lt;/script&gt;</h1>");
  });

  it("refuses wrong things with an easy message", async () => {
    const q = { q: "Q", a: "A" };
    for (const [bad, message] of [
      [{ mainColor: "yellow" }, "A color must look like #ffee00."],
      [{ accentColor: "#fff;}" }, "A color must look like #ffee00."],
      [{ topImage: "https://example.com/a.jpg" }, "Please upload the picture here."],
      [{ topImage: "/api/v1/files/proof/2026-12/a.jpg" }, "Please upload the picture here."],
      [{ topImage: "/api/v1/files/branding/../proof/a.jpg" }, "Please upload the picture here."],
      [{ texts: { "top.title": "x".repeat(81) } }, "Top of the page, Title: 80 letters at most."],
      [{ texts: { "top.title": "{compani}" } }, "The system does not know {compani}."],
      [{ questions: Array(13).fill(q) }, "You can have 12 questions, not more."],
    ] as const) {
      const r = await call(sa, "PUT", "/website", site(bad));
      expect(r.status, message).toBe(400);
      expect(r.data.error).toContain(message);
    }
    for (const bad of [{ texts: { "top.nothing": "x" } }, { other: 1 }])
      expect((await call(sa, "PUT", "/website", site(bad))).status).toBe(400);
  });
});
