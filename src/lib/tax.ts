// TIN and VAT. Plain rules with no database, so the browser and the server use the same ones.
//
// - Each country has its own numbers (Settings > TIN and VAT). The sending country of an item is used.
// - VAT comes on top of the price, after all discounts.
// - An item keeps the numbers of the day it was saved. A change in Settings never changes an old item.

import { round2 } from "./money";

export type CountryTax = { tin: string; vatNo: string; vatOn: boolean; vatPercent: number };
/** By country id. */
export type TaxSettings = Record<string, CountryTax>;

export const NO_TAX: CountryTax = { tin: "", vatNo: "", vatOn: false, vatPercent: 0 };
export const TAX_LIMITS = { maxPercent: 50, maxNumber: 30 } as const;

export const taxOf = (all: TaxSettings, countryId: string): CountryTax => ({ ...NO_TAX, ...all[countryId] });

/** The VAT % for new items of this country. 0 = VAT is off. */
export const vatPercentOf = (all: TaxSettings, countryId: string) => {
  const t = taxOf(all, countryId);
  return t.vatOn ? t.vatPercent : 0;
};

/** VAT on top of the price after discounts (2 decimals). */
export function addVat(net: number, percent: number) {
  const vat = percent > 0 && net > 0 ? round2((net * percent) / 100) : 0;
  return { vat, total: round2(net + vat) };
}
