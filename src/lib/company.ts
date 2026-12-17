// The company name users see. It comes from Settings > Branding > Company name.
// This file has no database code, so pages in the browser can use it too.

// The ONLY place in the app with the "CargoMS" name. It is used only when the company name is empty.
// Everywhere else must use the company name from the settings. A test (tests/company-name.test.ts) checks this.
export const FALLBACK_COMPANY_NAME = "CargoMS";

/** The company name to show users: Settings > Branding > Company name, or the fallback when it is empty. */
export function companyName(name?: string | null): string {
  return name?.trim() || FALLBACK_COMPANY_NAME;
}
