<script setup lang="ts">
withDefaults(defineProps<{ type?: 'button' | 'submit' }>(), { type: 'button' })
</script>

<template>
  <button class="bar" :type="type">
    <span><slot /></span>
    <svg class="chevrons" viewBox="0 0 20 16" aria-hidden="true"><path d="m3 2 6 6-6 6M11 2l6 6-6 6" /></svg>
  </button>
</template>

<style scoped>
.bar { display: flex; align-items: center; justify-content: space-between; width: 100%; padding: 1.15rem 1.4rem; border-radius: 2rem; background: var(--ink); color: #fff; }
.bar:disabled { opacity: .35; cursor: default; }
.chevrons { width: 1.2rem; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; transition: translate .3s var(--spring); }
.bar:active .chevrons { translate: .35rem 0; }
</style>
