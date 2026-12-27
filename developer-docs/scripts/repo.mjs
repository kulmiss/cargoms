// Shared helpers: find files of the project, and read parts of the code.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/** The main folder of CargoMS (one above developer-docs). */
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const DOCS = join(ROOT, "developer-docs");
export const GITHUB = "https://github.com/kulmiss/cargoms/blob/main/";

export const read = (file) => readFileSync(join(ROOT, file), "utf8").replace(/\r\n/g, "\n");
export const exists = (file) => existsSync(join(ROOT, file));

/** Every file that Git knows (also new ones that are not saved in Git yet). Without Git: every file in the main folders. */
export function allFiles() {
  try {
    return execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
      cwd: ROOT,
      encoding: "utf8",
      maxBuffer: 1e8,
    })
      .split("\n")
      .filter((f) => f && exists(f));
  } catch {
    const out = [];
    for (const top of ["src", "prisma", "scripts", "docker", "tests", "docs", "mobile/driver/lib"])
      for (const f of readdirSync(join(ROOT, top), { recursive: true, withFileTypes: true }))
        if (f.isFile())
          out.push(
            join(f.parentPath, f.name)
              .slice(ROOT.length + 1)
              .replace(/\\/g, "/"),
          );
    return out;
  }
}

/** Does this text look like a file or folder of the project? Not when it has a placeholder, like src/modules/<name>. */
export const looksLikePath = (text) =>
  /^(src|prisma|scripts|docker|docs|tests|mobile|public|\.github|developer-docs)\/[^\s<>*{}$|]+$/.test(text) &&
  !text.includes("...") &&
  !text.includes("…");

const parsed = new Map();
export function parse(file) {
  if (!parsed.has(file)) parsed.set(file, { text: null, source: null });
  const old = parsed.get(file);
  const text = read(file);
  if (old.text !== text) {
    old.text = text;
    old.source = ts.createSourceFile(
      file,
      text,
      ts.ScriptTarget.Latest,
      true,
      file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
  }
  return old;
}

const namesOf = (statement) =>
  ts.isVariableStatement(statement)
    ? statement.declarationList.declarations.map((d) => d.name.getText())
    : statement.name
      ? [statement.name.getText()]
      : [];

/** The code of one name in a file (a function, a list, a type), with the comment above it. */
export function codeOf(file, name) {
  const { source, text } = parse(file);
  const found = source.statements.filter((s) => namesOf(s).includes(name));
  if (!found.length) throw new Error(`${file} has no "${name}" any more.`);
  return found
    .map((s) => {
      // The comment that belongs to it: directly above, with no empty line between.
      const comments = ts.getLeadingCommentRanges(text, s.getFullStart()) ?? [];
      let start = s.getStart();
      for (const c of comments.reverse()) {
        if (/\n\s*\n/.test(text.slice(c.end, start))) break;
        start = c.pos;
      }
      return text.slice(start, s.end);
    })
    .join("\n\n");
}

/** The lines from the first one that has "from" up to the next one that has "to". */
export function linesOf(file, from, to) {
  const lines = read(file).split("\n");
  const a = lines.findIndex((l) => l.includes(from));
  if (a < 0) throw new Error(`${file} has no line with "${from}" any more.`);
  const b = to ? lines.findIndex((l, i) => i >= a && l.includes(to)) : a;
  if (b < 0) throw new Error(`${file} has no line with "${to}" after "${from}" any more.`);
  const part = lines.slice(a, b + 1);
  const space = Math.min(...part.filter((l) => l.trim()).map((l) => /^ */.exec(l)[0].length));
  return part.map((l) => l.slice(space)).join("\n");
}

/**
 * Reads the body of a ```code-of block:
 *   src/lib/money.ts # round2, boxPrice
 *   src/lib/api.ts from "crossSite(req)" to "fail(403"
 */
export function readCodeOf(body) {
  return body
    .trim()
    .split("\n")
    .map((line) => {
      const byName = /^(\S+)\s+#\s+(.+)$/.exec(line.trim());
      if (byName) {
        const names = byName[2].split(",").map((n) => n.trim());
        return { file: byName[1], code: names.map((n) => codeOf(byName[1], n)).join("\n\n") };
      }
      const byLine = /^(\S+)\s+from\s+"(.+?)"(?:\s+to\s+"(.+)")?$/.exec(line.trim());
      if (byLine) {
        const [from, to] = [byLine[2], byLine[3]].map((t) => t?.replaceAll('\\"', '"')); // \" in the text is a "
        return { file: byLine[1], code: linesOf(byLine[1], from, to) };
      }
      if (exists(line.trim())) return { file: line.trim(), code: read(line.trim()).trimEnd() };
      throw new Error(`Bad code-of line: ${line}`);
    });
}

/** All pages that people wrote (not the made ones). */
export function pages() {
  const top = join(DOCS, "pages");
  return readdirSync(top, { recursive: true })
    .map((f) => f.replace(/\\/g, "/"))
    .filter((f) => f.endsWith(".md"));
}
