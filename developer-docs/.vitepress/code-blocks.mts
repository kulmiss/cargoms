// Three small helpers for the pages:
// 1. ```code-of     puts real code from the project on the page. The page never has an old copy.
// 2. ```mermaid     becomes a drawing.
// 3. `src/lib/x.ts` becomes a link to the file on GitHub.
import type { MarkdownRenderer } from "vitepress";
import { GITHUB, exists, looksLikePath, readCodeOf } from "../scripts/repo.mjs";

const language = (file: string) => {
  const end = file.split(".").pop() ?? "";
  const names: Record<string, string> = { mjs: "js", mts: "ts", yml: "yaml", Caddyfile: "nginx" };
  return names[end] ?? (/^(ts|tsx|js|sh|sql|prisma|dart|yaml|json|css|kts)$/.test(end) ? end : "txt");
};

export function codeBlocks(md: MarkdownRenderer) {
  md.core.ruler.after("block", "code-of", (state) => {
    const out = [];
    for (const token of state.tokens) {
      if (token.type !== "fence" || token.info.trim() !== "code-of") {
        out.push(token);
        continue;
      }
      for (const { file, code } of readCodeOf(token.content)) {
        const head = new state.Token("html_block", "", 0);
        head.content = `<p class="code-file"><a href="${GITHUB}${file}" target="_blank" rel="noreferrer">${file}</a></p>\n`;
        const block = new state.Token("fence", "code", 0);
        block.markup = "```";
        block.info = language(file).replace("prisma", "ts");
        block.content = code + "\n";
        out.push(head, block);
      }
    }
    state.tokens = out;
  });

  const fence = md.renderer.rules.fence!;
  md.renderer.rules.fence = (tokens, i, ...rest) => {
    if (tokens[i].info.trim() !== "mermaid") return fence(tokens, i, ...rest);
    return `<Drawing code="${encodeURIComponent(tokens[i].content)}" />\n`;
  };

  const inline = md.renderer.rules.code_inline!;
  md.renderer.rules.code_inline = (tokens, i, ...rest) => {
    const code = inline(tokens, i, ...rest);
    const text = tokens[i].content;
    const inLink = tokens.slice(0, i).filter((t) => t.type === "link_open").length;
    const closed = tokens.slice(0, i).filter((t) => t.type === "link_close").length;
    if (inLink > closed || !looksLikePath(text) || !exists(text)) return code;
    const address = GITHUB + text.split("/").map(encodeURIComponent).join("/");
    return `<a class="file" href="${address}" target="_blank" rel="noreferrer">${code}</a>`;
  };
}
