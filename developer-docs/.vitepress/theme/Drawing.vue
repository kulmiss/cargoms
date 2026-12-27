<script setup lang="ts">
// Draws a ```mermaid block. The colors follow the light and the dark look.
import { useData } from "vitepress";
import { onMounted, ref, watch } from "vue";

const props = defineProps<{ code: string }>();
const { isDark } = useData();
const svg = ref("");
const text = decodeURIComponent(props.code);

async function draw() {
  const { default: mermaid } = await import("mermaid");
  await document.fonts.load("16px Inter");
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: isDark.value ? "dark" : "neutral",
    // A real font name: with "inherit" the letters cannot be measured, and the lines of a text stand on each other.
    fontFamily: "Inter, Arial, sans-serif",
    flowchart: { useMaxWidth: true, curve: "basis" },
  });
  try {
    const drawn = (await mermaid.render(`d${Math.random().toString(36).slice(2)}`, text)).svg;
    // On a phone a big drawing slides sideways. Without a smallest width its words cannot be read.
    svg.value = drawn.replace(
      /max-width:\s*([\d.]+)px/,
      (all, width) => `${all};min-width:${Math.round(width * 0.6)}px`,
    );
  } catch (e) {
    console.error("This drawing has a mistake:", text, e);
  }
}
onMounted(draw);
watch(isDark, draw);
</script>

<template>
  <figure class="drawing">
    <div v-if="svg" v-html="svg" />
    <pre v-else>{{ text }}</pre>
  </figure>
</template>
