import { defineConfig } from "vitepress";
import { codeBlocks } from "./code-blocks.mts";
import { menu } from "./menu.mjs";

export default defineConfig({
  title: "CargoMS for developers",
  description: "Everything the next engineer needs to know about CargoMS.",
  lang: "en",
  srcDir: "pages",
  cleanUrls: true,
  // A link to a page that does not exist stops the build.
  ignoreDeadLinks: [/^https?:\/\/localhost/],
  markdown: {
    config: codeBlocks,
    theme: { light: "github-light", dark: "github-dark" },
  },
  vite: { build: { chunkSizeWarningLimit: 3000 } },
  themeConfig: {
    nav: [
      { text: "Start", link: "/start/what-is-cargoms", activeMatch: "/start/" },
      { text: "How it works", link: "/how/big-picture", activeMatch: "/how/" },
      { text: "Features", link: "/features/new-shipment", activeMatch: "/features/" },
      { text: "Key code", link: "/code/about", activeMatch: "/code/" },
      { text: "How to...", link: "/how-to/before-you-start", activeMatch: "/how-to/" },
      { text: "Lists", link: "/reference/made/api", activeMatch: "/reference/" },
    ],
    sidebar: menu,
    outline: { level: [2, 3], label: "On this page" },
    search: { provider: "local", options: { detailedView: true } },
    socialLinks: [{ icon: "github", link: "https://github.com/kulmiss/cargoms" }],
    docFooter: { prev: "Before", next: "Next" },
    darkModeSwitchLabel: "Light or dark",
    sidebarMenuLabel: "Menu",
    returnToTopLabel: "Back to the top",
    notFound: {
      title: "This page does not exist",
      quote: "Use the menu or the search to find what you need.",
      linkText: "Go to the first page",
    },
  },
});
