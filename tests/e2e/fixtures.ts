// The "test" that every browser test file uses. It is Playwright's own test, plus one thing:
// after each test it closes every browser window (context) that the test opened itself, for example with loginAs().
// Why: before, these windows stayed open until the end of the whole run. Each kept its page running (and asking
// the server for news), so the browser used more and more memory (about 11 GB after 57 tests). GitHub's test
// computer then ran out of memory and stopped in the middle ("The runner has received a shutdown signal").
import { test as base, expect } from "@playwright/test";

export const test = base.extend<{ closeOwnWindows: void }>({
  closeOwnWindows: [
    async ({ browser }, use) => {
      const before = new Set(browser.contexts());
      await use();
      await Promise.all(
        browser
          .contexts()
          .filter((c) => !before.has(c))
          .map((c) => c.close().catch(() => {})),
      );
    },
    { auto: true },
  ],
});

export { expect };
export type { Page, Browser } from "@playwright/test";
