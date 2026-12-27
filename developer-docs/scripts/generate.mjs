// Makes the reference pages from the code itself, so they are always complete and never old:
// API addresses, database tables, permissions, roles, features, commands, .env values, activity names, and every file.
// Runs before "npm run dev" and "npm run build". The pages go to pages/reference/made (Git does not keep them).
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { DOCS, ROOT, allFiles, parse, read } from "./repo.mjs";

const OUT = join(DOCS, "pages", "reference", "made");
const files = allFiles();

// ---------- Small helpers ----------

/** Text for a table cell: no line breaks, and < > | { do not break the page. */
export const cell = (t) =>
  String(t ?? "")
    .replace(/\s*\n\s*/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\{\{/g, "&#123;&#123;")
    .replace(/\|/g, "\\|");
const code = (t) => (t ? `\`${String(t).replace(/\|/g, "\\|")}\`` : "");
const table = (head, rows) =>
  [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join(
    "\n",
  );

function page(name, title, body) {
  const top = `---\ntitle: ${JSON.stringify(title)}\neditLink: false\n---\n\n# ${title}\n\n`;
  const note =
    "::: info This page is made by itself\nIt is read from the code each time the docs start. Do not change it by hand.\n:::\n\n";
  writeFileSync(join(OUT, `${name}.md`), top + note + body + "\n");
}

/** notes/*.txt: "name | text | more text". Lines with # are comments. */
export function notes(name) {
  const out = new Map();
  for (const line of read(`developer-docs/notes/${name}.txt`).split("\n")) {
    if (!line.trim() || line.startsWith("#")) continue;
    const [key, ...rest] = line.split(" | ");
    out.set(
      key.trim(),
      rest.map((t) => t.trim()),
    );
  }
  return out;
}

/** Runs a small file of the app that needs no database, and gives what it exports. */
async function load(file) {
  const js = ts.transpileModule(read(file), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);
}

/** The first comment of a file, as one text. Only when it is at the top (imports may stand before it). */
export function firstComment(file) {
  const text = read(file);
  if (/\.(ts|tsx|mjs|mts|dart|css)$/.test(file)) {
    const top = text.replace(/^\s*("use client";|import [^;]+;|\s)+/, "");
    const m = /^((?:\/\/\/?[^\n]*\n)+)/.exec(top);
    return m
      ? m[1]
          .replace(/^\/\/\/? ?/gm, "")
          .replace(/\n/g, " ")
          .trim()
      : "";
  }
  if (/\.(sh|yml)$|Dockerfile$/.test(file)) {
    const m = /^(?:#![^\n]*\n)?((?:#[^\n]*\n)+)/.exec(text);
    return m ? m[1].replace(/^# ?/gm, "").replace(/\n/g, " ").trim() : "";
  }
  if (file.endsWith(".sql")) {
    const m = /((?:--[^\n]*\n)+)/.exec(text);
    return m && !/CreateTable|CreateEnum|AlterTable|CreateIndex/.test(m[1])
      ? m[1].replace(/^-- ?/gm, "").replace(/\n/g, " ").trim()
      : "";
  }
  return "";
}

const oneSentence = (t) => (t.length > 220 ? (/^.{40,220}?[.:](?= |$)/.exec(t)?.[0] ?? `${t.slice(0, 200)}...`) : t);

/** What a file does, in one line. "" = nobody wrote it. */
const fileNotes = notes("files");
export function aboutFile(file) {
  if (fileNotes.has(file)) return fileNotes.get(file).join(" | ");
  if (/^src\/app\/\(app\)\/.+\/layout\.tsx$/.test(file)) return "The name of this page in the browser tab";
  const step = /^prisma\/migrations\/\d+_(.+)\/migration\.sql$/.exec(file);
  if (step) return oneSentence(firstComment(file)) || `Database change: ${step[1].replace(/_/g, " ")}`;
  return oneSentence(firstComment(file));
}

/** Files that need a line on the "Every file" pages. Pictures, fonts and Android files do not. */
export const listedFiles = files.filter(
  (f) =>
    !f.startsWith("developer-docs/") &&
    !f.startsWith("mobile/driver/android/") &&
    !/\.(png|svg|ico|jpg|webp|ttf|pem|lock|jar)$|package-lock\.json$/.test(f),
);

// ---------- API addresses ----------

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
export function readRoutes() {
  return files
    .filter((f) => /^src\/app\/api\/.*route\.ts$/.test(f))
    .map((file) => {
      const { source, text } = parse(file);
      const calls = [];
      for (const s of source.statements) {
        const isExport = s.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
        if (!isExport) continue;
        const names = ts.isVariableStatement(s) ? s.declarationList.declarations : [s];
        for (const d of names) {
          const method = d.name?.getText();
          if (!METHODS.includes(method)) continue;
          const call = d.initializer && ts.isCallExpression(d.initializer) ? d.initializer : null;
          const options = {};
          if (call && ts.isObjectLiteralExpression(call.arguments[0]))
            for (const p of call.arguments[0].properties)
              if (ts.isPropertyAssignment(p))
                options[p.name.getText()] = ts.isArrayLiteralExpression(p.initializer)
                  ? p.initializer.elements.map((e) => e.text ?? e.getText())
                  : (p.initializer.text ?? p.initializer.getText());
          const ranges = ts.getLeadingCommentRanges(text, s.getFullStart()) ?? [];
          const comment = ranges
            .map((r) =>
              text
                .slice(r.pos, r.end)
                .replace(/^\/\*\*?|\*\/$/g, "")
                .replace(/^\s*(\/\/|\*) ?/gm, ""),
            )
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();
          // Which checks (zod) does the function use for its body?
          const body = [...s.getText().matchAll(/\bbody\(\s*req,\s*([A-Za-z]+)/g)].map((m) => m[1]);
          calls.push({ method, options, comment, own: !call, body: [...new Set(body)] });
        }
      }
      const address = `/${file.replace("src/app/", "").replace(/\/route\.ts$/, "")}`.replace(
        /\[(?:\.\.\.)?(\w+)\]/g,
        ":$1",
      );
      return { file, address, calls };
    });
}

function whoMay({ options, own }) {
  if (own) return "Checks by itself (see the code)";
  if (options.public === "true") return "Everybody (no login)";
  const perm = [options.perm ?? []].flat();
  return perm.length ? perm.map(code).join(" or ") : "Everybody who is logged in";
}

function apiPages() {
  const routes = readRoutes();
  const groups = Map.groupBy(
    routes,
    (r) => r.address.replace("/api/v1/", "").split("/")[0].replace("/api/health", "health") || "health",
  );
  const body = [
    `All ${routes.reduce((n, r) => n + r.calls.length, 0)} calls at ${routes.length} addresses. How they work: [Life of a request](/how/request). Words and examples for the mobile app: \`docs/API.md\`.`,
    "",
  ];
  for (const [group, list] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    body.push(`## ${group === "" ? "health" : group}`, "");
    for (const r of list) {
      body.push(`### ${r.address}`, "", `${cell(aboutFile(r.file))}. File: \`${r.file}\``, "");
      body.push(
        table(
          ["Call", "Who may use it", "Feature switch", "More"],
          r.calls.map((c) => [
            `**${c.method}**`,
            whoMay(c),
            code(c.options.feature),
            [
              c.options.once === "true" ? "Same form two times = saved one time." : "",
              c.options.appOff ? "Works also when the driver app is off." : "",
              cell(c.comment),
            ]
              .filter(Boolean)
              .join(" "),
          ]),
        ),
        "",
      );
      const schemas = [...new Set(r.calls.flatMap((c) => c.body))].filter((n) => {
        const { source } = parse(r.file);
        return source.statements.some(
          (s) => ts.isVariableStatement(s) && s.declarationList.declarations.some((d) => d.name.getText() === n),
        );
      });
      if (schemas.length)
        body.push("::: details What you send", "```code-of", `${r.file} # ${schemas.join(", ")}`, "```", ":::", "");
    }
  }
  page("api", "Every API address", body.join("\n"));
}

// ---------- Database tables ----------

export function readTables() {
  const models = [];
  let above = [];
  let section = "";
  let now = null;
  for (const line of read("prisma/schema.prisma").split("\n")) {
    const head = /^\/\/ -{5,} (.+?) -{5,}/.exec(line);
    if (head) {
      section = head[1];
      above = [];
    } else if (/^\/\//.test(line)) above.push(line.replace(/^\/\/ ?/, ""));
    else if (/^(model|enum) (\w+)/.test(line)) {
      const [, kind, name] = /^(model|enum) (\w+)/.exec(line);
      now = { kind, name, section, comment: above.join(" "), fields: [], keys: [], own: [] };
      models.push(now);
      above = [];
    } else if (line.startsWith("}")) now = null;
    else if (now && line.trim()) {
      const t = line.trim();
      if (t.startsWith("//")) now.own.push(t.replace(/^\/\/ ?/, ""));
      else if (t.startsWith("@@")) {
        now.keys.push(t.replace(/\s*\/\/.*$/, ""));
      } else {
        const [def, ...comment] = t.split(/\s+\/\/ /);
        const [name, type, ...rest] = def.split(/\s+/);
        now.fields.push({
          name,
          type: type ?? "",
          rest: rest.join(" "),
          comment: [...now.own.splice(0), ...comment].join(" "),
        });
      }
    } else if (!line.trim()) above = [];
  }
  return models;
}

function databasePage() {
  const all = readTables();
  const names = new Set(all.filter((m) => m.kind === "model").map((m) => m.name));
  const about = notes("tables");
  const body = [
    `${names.size} tables. The plan is in \`prisma/schema.prisma\`. How to work with it: [Database](/how/database).`,
    "",
    '**How to read it.** `?` = can be empty. `[]` = a list. "Unique" = no two rows have the same value.',
    "",
  ];
  for (const [section, list] of Map.groupBy(all, (m) => m.section)) {
    body.push(`## ${section}`, "");
    for (const m of list) {
      body.push(
        `### ${m.name}`,
        "",
        cell([about.get(m.name)?.join(" "), m.comment].filter(Boolean).join(" ")) || "",
        "",
      );
      if (m.kind === "enum") {
        body.push(
          "A fixed list of values:",
          "",
          ...m.fields.map((f) => `- \`${f.name}\`${f.comment ? `: ${cell(f.comment)}` : ""}`),
          "",
        );
        continue;
      }
      const links = m.fields.filter((f) => names.has(f.type.replace(/[?[\]]/g, "")));
      const rows = m.fields.filter((f) => !links.includes(f));
      body.push(
        table(
          ["Column", "Type", "What it is"],
          rows.map((f) => {
            const link = links.find((l) => l.rest.includes(`fields: [${f.name}]`));
            const start = /@default\((.*?)\)(?= |$)/.exec(f.rest)?.[1];
            return [
              `**${f.name}**`,
              code(
                f.type +
                  (/@db\.Decimal\((.+?)\)/.exec(f.rest)?.[1] ? ` (${/@db\.Decimal\((.+?)\)/.exec(f.rest)[1]})` : ""),
              ),
              [
                /@id/.test(f.rest) ? "The id." : "",
                link ? `Link to **${link.type.replace("?", "")}**.` : "",
                cell(about.get(`${m.name}.${f.name}`)?.join(" ") ?? ""),
                cell(f.comment),
                /@unique/.test(f.rest) ? "Unique." : "",
                /@updatedAt/.test(f.rest) ? "Changes by itself at each save." : "",
                start && !/cuid|autoincrement/.test(start) ? `Starts as \`${start}\`.` : "",
              ]
                .filter(Boolean)
                .join(" "),
            ];
          }),
        ),
        "",
      );
      const many = links.filter((l) => l.type.endsWith("[]"));
      if (many.length)
        body.push(
          `**Lists from other tables:** ${many.map((l) => `\`${l.name}\` (${l.type.replace("[]", "")})`).join(", ")}`,
          "",
        );
      const unique = m.keys.filter((k) => /^@@(unique|id)/.test(k));
      const index = m.keys.filter((k) => k.startsWith("@@index"));
      const inside = (k) => `\`${/\[(.+?)\]/.exec(k)[1]}\``;
      if (unique.length) body.push(`**Together unique:** ${unique.map(inside).join("; ")}`, "");
      if (index.length) body.push(`**Fast search (index) on:** ${index.map(inside).join("; ")}`, "");
    }
  }
  page("database", "Every database table", body.join("\n"));
}

// ---------- Permissions, roles, features ----------

async function rightsPages() {
  const P = await load("src/lib/permissions.ts");
  const F = await load("src/modules/registry.ts");
  const used = new Map();
  for (const r of readRoutes())
    for (const c of r.calls)
      for (const p of [c.options.perm ?? []].flat())
        used.set(p, [...(used.get(p) ?? []), `${c.method} ${r.address.replace("/api/v1", "")}`]);
  const roles = P.READY_ROLES;
  const body = [
    `${P.ALL_PERMISSIONS.length} permissions. The list is \`PERMISSION_GROUPS\` in \`src/lib/permissions.ts\`. How they work: [Who may do what](/how/access).`,
    "",
    "**All** = only a role that sees all branches can have it.",
    "",
  ];
  for (const g of P.PERMISSION_GROUPS) {
    body.push(`## ${g.group}`, "");
    body.push(
      table(
        ["Permission", "Name on the screen", ...roles.map((r) => r.name), "Also gives", "All"],
        g.perms.map((p) => [
          code(p.key),
          cell(p.label),
          ...roles.map((r) => (r.permissions.includes(p.key) ? "✓" : "")),
          (P.NEEDS[p.key] ?? []).map(code).join(", "),
          P.COMPANY_PERMS.includes(p.key) ? "All" : "",
        ]),
      ),
      "",
    );
    body.push(
      "::: details Used by these API calls",
      ...g.perms.map(
        (p) =>
          `- \`${p.key}\`: ${(used.get(p.key) ?? ["checked inside the code, not at an address"]).map((x) => (used.has(p.key) ? code(x) : x)).join(", ")}`,
      ),
      ":::",
      "",
    );
  }
  page("permissions", "Every permission and role", body.join("\n"));

  const calls = new Map();
  for (const r of readRoutes())
    for (const c of r.calls) {
      const f = c.options.feature;
      if (f) calls.set(f, [...(calls.get(f) ?? []), `${c.method} ${r.address.replace("/api/v1", "")}`]);
    }
  page(
    "features",
    "Every feature switch",
    [
      `${F.FEATURES.length} features. The list is in \`src/modules/registry.ts\`. How they work: [Feature switches](/how/switches).`,
      "",
      table(
        ["Feature", "Name", "What it does", "Needs", "If you turn it off, these go off too"],
        F.FEATURES.map((f) => [
          code(f.key) + (f.core ? " (always on)" : ""),
          cell(f.name),
          cell(f.description),
          (f.needs ?? []).map(code).join(", "),
          f.core ? "" : F.dependentsOf(f.key).map(code).join(", "),
        ]),
      ),
      "",
      "## API calls behind each switch",
      "",
      "When the switch is off, these calls answer 403. Other features are checked with `isOn()` in the code, or with `on()` on the screens.",
      "",
      ...F.FEATURES.filter((f) => calls.has(f.key)).map(
        (f) => `- \`${f.key}\`: ${calls.get(f.key).map(code).join(", ")}`,
      ),
    ].join("\n"),
  );
}

// ---------- Commands and .env ----------

function commandsPage() {
  const about = notes("commands");
  const scripts = JSON.parse(read("package.json")).scripts;
  page(
    "commands",
    "Every command",
    [
      "Run them in the main folder with `npm run <name>` (`npm test` and `npm start` work without `run`).",
      "",
      table(
        ["Command", "What it does", "When", "What runs"],
        Object.entries(scripts).map(([k, v]) => [
          `**${k}**`,
          about.get(k)?.[0] ?? "",
          about.get(k)?.[1] ?? "",
          code(v),
        ]),
      ),
    ].join("\n"),
  );
}

export const envInCode = () => {
  const out = new Map();
  for (const f of files.filter((x) =>
    /^(src|prisma)\/.*\.tsx?$|^next\.config\.ts$|^playwright\.config\.ts$|^tests\/api\/helpers\.ts$/.test(x),
  ))
    for (const m of read(f).matchAll(/\b(?:process\.env|env)\.([A-Z][A-Z0-9_]+)/g))
      out.set(m[1], new Set([...(out.get(m[1]) ?? []), f]));
  return out;
};
export function envExample() {
  const out = [];
  let above = [];
  for (const line of read(".env.example").split("\n")) {
    const m = /^([A-Z][A-Z0-9_]*)=("[^"]*")?\s*(?:# ?(.*))?$/.exec(line);
    if (m) {
      out.push({
        name: m[1],
        start: (m[2] ?? "").replace(/"/g, ""),
        comment: [above.join(" "), m[3]].filter(Boolean).join(" "),
      });
      above = [];
    } else if (line.startsWith("#")) above.push(line.replace(/^# ?/, ""));
    else above = [];
  }
  return out;
}

function envPage() {
  const inCode = envInCode();
  const list = envExample();
  const about = notes("env");
  const where = (n) =>
    [...(inCode.get(n) ?? [])]
      .filter((f) => f.startsWith("src/") || f.startsWith("prisma/"))
      .map((f) => `\`${f}\``)
      .join(", ");
  page(
    "env",
    "Every .env value",
    [
      "The file `.env` holds secrets and server values. **Never put it on GitHub.** The start is `.env.example`. How to fill it for a server: [Put it on a server](/server/first-time).",
      "",
      table(
        ["Value", "Starts as", "What it is", "Used in"],
        list.map((e) => [`**${e.name}**`, code(e.start), cell(e.comment), where(e.name) || "Docker files and scripts"]),
      ),
      "",
      "## Other values that the code reads",
      "",
      "These are not in `.env.example`. You need them only for tests or special cases.",
      "",
      table(
        ["Value", "What it is"],
        [...about].map(([k, v]) => [`**${k}**`, cell(v.join(" "))]),
      ),
    ].join("\n"),
  );
}

// ---------- Activity Log names ----------

function activityPage() {
  const { source } = parse("src/lib/activity-names.ts");
  const list = source.statements.find(
    (s) => ts.isVariableStatement(s) && s.declarationList.declarations[0].name.getText() === "ACTION",
  );
  const rows = list.declarationList.declarations[0].initializer.properties.map((p) => [
    p.name.text,
    p.initializer.text,
  ]);
  const src = files
    .filter((f) => /^src\/.*\.tsx?$/.test(f) && f !== "src/lib/activity-names.ts")
    .map((f) => [f, read(f)]);
  page(
    "activity-names",
    "Every Activity Log action",
    [
      "Each line in the Activity Log has a short code. People see easy words, from `src/lib/activity-names.ts`. More: [Activity Log](/features/activity).",
      "",
      table(
        ["Code", "What people see", "Written in"],
        rows.map(([k, v]) => [
          code(k),
          cell(v),
          src
            .filter(([, t]) => t.includes(`"${k}"`))
            .map(([f]) => `\`${f}\``)
            .join(", ") || "Made from two parts in the code",
        ]),
      ),
    ].join("\n"),
  );
}

// ---------- Every file ----------

function filesPages() {
  const parts = [
    ["files-pages", "Every file: pages and screens", (f) => /^src\/(app\/(?!api\/)|components\/|[^/]+$)/.test(f)],
    ["files-api", "Every file: API", (f) => f.startsWith("src/app/api/")],
    ["files-lib", "Every file: src/lib", (f) => f.startsWith("src/lib/")],
    ["files-modules", "Every file: src/modules", (f) => f.startsWith("src/modules/")],
    ["files-tests", "Every file: tests", (f) => f.startsWith("tests/")],
    ["files-driver-app", "Every file: driver app", (f) => f.startsWith("mobile/")],
    ["files-other", "Every file: database, server and settings", () => true],
  ];
  const left = new Set(listedFiles);
  for (const [name, title, mine] of parts) {
    const list = [...left].filter(mine);
    list.forEach((f) => left.delete(f));
    const body = [`${list.length} files.`, ""];
    const folders = Map.groupBy(list, (f) => (f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : "Main folder"));
    if (folders.size > 25) {
      body.push(
        table(
          ["File", "What it does", "Lines"],
          list.map((f) => [`\`${f}\``, cell(aboutFile(f)), read(f).split("\n").length - 1]),
        ),
      );
    } else
      for (const [folder, inside] of [...folders].sort((a, b) => a[0].localeCompare(b[0])))
        body.push(
          `## ${folder.replace(/^src\//, "src/")}`,
          "",
          table(
            ["File", "What it does", "Lines"],
            inside.map((f) => [`\`${f}\``, cell(aboutFile(f)), read(f).split("\n").length - 1]),
          ),
          "",
        );
    page(name, title, body.join("\n"));
  }
}

export async function generate() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  apiPages();
  databasePage();
  await rightsPages();
  commandsPage();
  envPage();
  activityPage();
  filesPages();
}

if (process.argv[1]?.endsWith("generate.mjs")) {
  await generate();
  console.log(`The reference pages are ready (from ${ROOT}).`);
}
