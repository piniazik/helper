<script setup lang="ts">
defineProps<{ listening: boolean, busy?: boolean, small?: boolean }>()
const emit = defineEmits<{ press: [] }>()
</script>

<template>
  <button class="mic" :class="{ listening, small }" :disabled="busy" type="button" :aria-label="listening ? 'Finish dictating' : 'Start dictating'" @click="emit('press')">
    <span class="core">
      <span v-if="busy" class="dots"><i /><i /><i /></span>
      <span v-else-if="listening" class="stop" />
      <svg v-else class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="2.5" width="7" height="12" rx="3.5" /><path d="M5 11.5a7 7 0 0 0 14 0M12 18.5v3" /></svg>
    </span>
  </button>
</template>

<style scoped>
.mic { display: grid; place-items: center; width: 9.5rem; height: 9.5rem; padding: 0; border-radius: 50%; background: var(--ink); transition: scale .35s var(--spring); }
.mic:active { scale: .93; }
.core { display: grid; place-items: center; width: 6.6rem; height: 6.6rem; border-radius: 50%; background: var(--mic); transition: scale .45s var(--spring); }
.listening .core { scale: .82; }
.icon { width: 2.6rem; fill: none; stroke: #fff; stroke-width: 1.7; stroke-linecap: round; }
.small { width: 5.5rem; height: 5.5rem; }
.small .core { width: 3.8rem; height: 3.8rem; }
.small .icon { width: 1.7rem; }
.dots { display: flex; gap: .4rem; }
.dots i { width: .7rem; height: .7rem; border-radius: 50%; background: #fff; animation: hop .9s ease-in-out infinite; }
.dots i:nth-child(2) { animation-delay: .12s; }
.dots i:nth-child(3) { animation-delay: .24s; }
@keyframes hop { 40% { translate: 0 -.55rem; } 80% { translate: 0; } }
.stop { width: 1.9rem; height: 1.9rem; border-radius: .45rem; background: #fff; }
</style>
