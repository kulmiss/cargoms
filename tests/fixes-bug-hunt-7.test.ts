// Bugs found in the second part of the bug hunt of 30 Dec 2026 (see docs/DECISIONS.md).
import { execFileSync } from "child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import path from "path";
import { expect, it } from "vitest";
import { mailProblem } from "@/modules/email/smtp";

it("a practice copy of a backup has no keys: not for messages, and not for the photos in the cloud", () => {
  const script = readFileSync("restore-everything.sh", "utf8");
  // Only the part that makes the .env file of the practice copy.
  const part = script.slice(script.indexOf("set_env() {"), script.indexOf('C="docker compose'));
  const dir = mkdtempSync(path.join(tmpdir(), "practice-"));
  writeFileSync(
    path.join(dir, ".env"),
    ["TWILIO_AUTH_TOKEN", "TELEGRAM_BOT_TOKEN", "STORAGE", "S3_ACCESS_KEY", "S3_SECRET_KEY", "S3_BUCKET", "KEEP_ME"]
      .map((k) => `${k}="real"`)
      .join("\n") + "\n",
  );
  execFileSync("bash", ["-euc", `PRACTICE=1\n${part}`], { cwd: dir });
  const env = readFileSync(path.join(dir, ".env"), "utf8");
  expect(env.match(/.*real.*/g)).toEqual(['KEEP_ME="real"']);
  expect(env).toContain('STORAGE="local"');
});

it("a full mailbox or a too big email is not 'too many emails for now'", () => {
  const p = (responseCode: number, response: string) => mailProblem({ code: "EENVELOPE", responseCode, response });
  const full = [
    "552 5.2.2 The email account that you tried to reach is over quota.",
    "552-5.2.2 The recipient's inbox is out of storage space.",
    "554 Mailbox is full",
  ];
  for (const text of full)
    expect(p(552, text), text).toMatchObject({ what: "address", text: expect.stringMatching(/is full/) });
  // The company says "try later" by itself: then we do.
  expect(p(452, "452 4.2.2 The email account is over quota.")).toMatchObject({
    what: "later",
    text: expect.stringMatching(/is full/),
  });
  expect(p(552, "552 5.3.4 Your message exceeded size limits")).toMatchObject({
    what: "address",
    text: expect.stringMatching(/too big/),
  });
  // Still the real "too many".
  for (const text of ["550 5.4.5 Daily user sending limit exceeded.", "454 4.7.0 Too many login attempts"])
    expect(p(550, text)).toMatchObject({ what: "later", text: expect.stringMatching(/too many/) });
});
