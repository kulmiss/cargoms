// Add a country from the full list, use its phone rule, and change it.
import { expect, it } from "vitest";
import { call, login, PHONES, type Res } from "./helpers";

const ok = (r: Res, what: string) => expect(r.status, `${what}: ${JSON.stringify(r.data)}`).toBe(200);
const no = (r: Res, what: string) => expect([400, 403], `${what}: ${r.status}`).toContain(r.status);

type Country = { id: string; code: string; currencies: string[]; phoneLength: number; phoneLengthMax: number | null };

it("adds Germany from the list and changes it; a money type in use stays", async () => {
  const sa = await login(PHONES.superAdmin);
  const list = (await call(sa, "GET", "/countries")).data as { countries: Country[]; known: Country[] };
  expect(list.known.length).toBeGreaterThan(240);

  let de = list.countries.find((c) => c.code === "DE");
  if (!de) {
    const added = await call(
      sa,
      "POST",
      "/countries",
      list.known.find((c) => c.code === "DE"),
    );
    ok(added, "add Germany");
    de = added.data.country as Country;
  }
  const url = `/countries/${de.id}`;
  ok(await call(sa, "PATCH", url, { phoneLength: 10, phoneLengthMax: 11, currencies: ["EUR"] }), "start again");

  no(await call(sa, "PATCH", url, { phoneLength: 12 }), "smallest is bigger than the biggest");
  const one = await call(sa, "PATCH", url, { phoneLength: 11, phoneLengthMax: 11, currencies: ["eur", "EUR", "USD"] });
  ok(one, "one length");
  expect(one.data.country).toMatchObject({ phoneLength: 11, phoneLengthMax: null, currencies: ["EUR", "USD"] });
  ok(await call(sa, "PATCH", url, { currencies: ["EUR"] }), "USD is not used in Germany, so it can go");

  const et = list.countries.find((c) => c.code === "ET")!;
  const gone = await call(sa, "PATCH", `/countries/${et.id}`, { currencies: ["USD"] });
  no(gone, "ETB is used by items");
  expect(JSON.stringify(gone.data)).toMatch(/ETB is already used in Ethiopia/);

  no(await call(await login(PHONES.owner), "PATCH", url, { name: "No" }), "the owner cannot change a country");
});
