// Stops new "any" types. "any" turns off the type check for a value, so mistakes are not found.
// Use a real type instead. If there is truly no other way, put "// any-ok: <reason>" on the line before.
// Run: npm run check:any (GitHub runs it on every change).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const files = execFileSync("git", ["ls-files", "*.ts", "*.tsx", "*.mts", "*.cts"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => f && !f.endsWith(".d.ts"));

// "any" used as a type: ": any", "as any", "<any", "any[]", "any>", "| any", "any,".
const TYPE_ANY = /(:\s*any\b|\bas\s+any\b|<\s*any\b|\|\s*any\b|\bany\s*(\[\]|[>|,)=;]))/;

/** The line without comments and text in quotes, so words like "at any branch" do not count. */
function codeOnly(line) {
  return line
    .replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""')
    .replace(/\/\/.*$/, "")
    .replace(/\/\*.*?\*\//g, "");
}

const found = [];
for (const file of files) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (!TYPE_ANY.test(codeOnly(line))) return;
    const before = lines[i - 1] ?? "";
    if (/\/\/\s*any-ok:/.test(before) || /\/\/\s*any-ok:/.test(line)) return;
    found.push(`${file}:${i + 1}: ${line.trim()}`);
  });
}

if (found.length) {
  console.error(`Found ${found.length} "any" type(s). Please use a real type (see docs/HOW-THE-CODE-IS-BUILT.md):\n`);
  console.error(found.join("\n"));
  console.error('\nIf there is truly no other way, put "// any-ok: <reason>" on the line before.');
  process.exit(1);
}
console.log('No "any" types found.');
