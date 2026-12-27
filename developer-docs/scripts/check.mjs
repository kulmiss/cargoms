// Checks that the docs still match the code. GitHub runs this for every change.
//   Red (stops):    a page names a file, a name in the code, a picture or a page that does not exist.
//   Yellow (tells): something new in the code has no words in the docs yet.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { menu } from "../.vitepress/menu.mjs";
import { DOCS, allFiles, exists, looksLikePath, pages, readCodeOf } from "./repo.mjs";

const problems = [];
const warnings = [];
const files = allFiles();
const top = join(DOCS, "pages");
const all = pages();
const addresses = new Set(all.map((p) => "/" + p.replace(/\.md$/, "").replace(/(^|\/)index$/, "$1")));
const text = new Map(all.map((p) => [p, readFileSync(join(top, p), "utf8").replace(/\r\n/g, "\n")]));

for (const [page, body] of text) {
  const where = (index) => `developer-docs/pages/${page}:${body.slice(0, index).split("\n").length}`;
  const made = page.startsWith("reference/made/");

  // Real code on the page
  for (const m of body.matchAll(/```code-of\n([\s\S]*?)```/g))
    try {
      readCodeOf(m[1]);
    } catch (e) {
      problems.push(`${where(m.index)}  ${e.message}`);
    }

  // Names of files, like `src/lib/money.ts`
  const words = body.replace(/```[\s\S]*?```/g, (code) => code.replace(/[^\n]/g, " "));
  if (!made)
    for (const m of words.matchAll(/`([^`\n]+)`/g))
      if (looksLikePath(m[1]) && !exists(m[1]))
        problems.push(`${where(m.index)}  The file ${m[1]} does not exist any more.`);

  // Links to other pages
  for (const m of words.matchAll(/(?:\]\(|link: |href=")(\/[^)\s"#]*)(#[^)\s"]*)?/g))
    if (!addresses.has(m[1]) && !existsSync(join(top, "public", m[1])))
      problems.push(`${where(m.index)}  The page ${m[1]} does not exist.`);

  // Pictures
  for (const m of words.matchAll(/<Picture[^>]*?src="([^"]+)"/g))
    if (!existsSync(join(top, "public/pictures", m[1])))
      problems.push(`${where(m.index)}  The picture ${m[1]} does not exist.`);
}

// The menu has every page, one time
const inMenu = menu.flatMap((g) => g.items.map((i) => i.link));
for (const link of inMenu) if (!addresses.has(link)) problems.push(`menu.mjs  The page ${link} does not exist.`);
for (const a of addresses)
  if (a !== "/" && !inMenu.includes(a)) problems.push(`menu.mjs  The page ${a} is not in the menu.`);
for (const link of new Set(inMenu))
  if (inMenu.filter((l) => l === link).length > 1) problems.push(`menu.mjs  ${link} is there two times.`);

// The one-line notes about files
const notes = readFileSync(join(DOCS, "notes/files.txt"), "utf8").split("\n");
for (const [i, line] of notes.entries()) {
  const file = line.split("|")[0].trim();
  if (file && !file.startsWith("#") && !exists(file))
    problems.push(`developer-docs/notes/files.txt:${i + 1}  The file ${file} does not exist any more.`);
}

// New things in the code that no page talks about
const written = [...text]
  .filter(([p]) => !p.startsWith("reference/made/"))
  .map(([, b]) => b)
  .join("\n");
const must = new Set();
for (const f of files) {
  const module = /^src\/modules\/([^/]+)\//.exec(f);
  if (module) must.add(`src/modules/${module[1]}`);
  if (/^src\/lib\/[^/]+$/.test(f) || /^src\/components\/[^/]+$/.test(f) || /^\.github\/workflows\//.test(f))
    must.add(f);
  if (/^mobile\/driver\/lib\//.test(f)) must.add(f);
}
for (const thing of must) if (!written.includes(thing)) warnings.push(`No page talks about ${thing} yet.`);

const onGitHub = process.env.GITHUB_ACTIONS === "true";
for (const w of warnings) console.log(onGitHub ? `::warning::${w}` : `Note:  ${w}`);
for (const p of problems) console.log(onGitHub ? `::error::${p}` : `WRONG: ${p}`);
console.log(`\n${all.length} pages, ${problems.length} problems, ${warnings.length} notes.`);
if (problems.length) process.exit(1);
