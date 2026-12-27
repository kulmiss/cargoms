<script setup lang="ts">
// A picture of the system, with a short text under it. phone = a tall picture from a phone.
import { withBase } from "vitepress";

defineProps<{ src: string; text: string; phone?: boolean }>();
</script>

<template>
  <figure class="picture" :class="{ phone }">
    <img :src="withBase(`/pictures/${src}`)" :alt="text" loading="lazy" />
    <figcaption>{{ text }}</figcaption>
  </figure>
</template>
