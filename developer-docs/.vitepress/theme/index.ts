import DefaultTheme from "vitepress/theme";
import type { Theme } from "vitepress";
import { useRoute } from "vitepress";
import { nextTick, onMounted, watch } from "vue";
import mediumZoom from "medium-zoom";
import Drawing from "./Drawing.vue";
import Picture from "./Picture.vue";
import "./custom.css";

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component("Drawing", Drawing);
    app.component("Picture", Picture);
  },
  setup() {
    // A click on a picture makes it big.
    const route = useRoute();
    const zoom = () => mediumZoom(".picture img", { background: "var(--vp-c-bg)", margin: 24 });
    onMounted(zoom);
    watch(
      () => route.path,
      () => nextTick(zoom),
    );
  },
} satisfies Theme;
