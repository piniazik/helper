<script setup lang="ts">
defineProps<{ listening: boolean }>()
</script>

<template>
  <svg class="scene" :class="{ listening }" viewBox="0 0 300 250" aria-hidden="true">
    <path class="star" d="M72 92 88 128l39 3-30 26 10 38-34-21-33 21 9-38-31-25 40-4z" />
    <path class="heart" d="M240 78c-13-8-26-21-23-33 3-10 16-9 20 3 7-11 23-13 26-3 3 12-10 26-23 33z" />
    <g class="line twinkle"><path d="M54 48q3 12 14 15-11 3-14 15-3-12-14-15 11-3 14-15z" /></g>
    <g class="line twinkle late"><path d="M264 122q2 8 10 10-8 2-10 10-2-8-10-10 8-2 10-10z" /></g>
    <g class="creature">
      <path class="line" d="M137 62C132 40 118 34 108 40M150 58c0-22 4-32 14-36M161 62c6-14 16-18 24-14" />
      <circle class="ink" cx="106" cy="41" r="5" /><circle class="ink" cx="166" cy="20" r="5" /><circle class="ink" cx="188" cy="49" r="5" />
      <path class="body" d="M96 215c-4-46 2-94 24-128 14-22 47-23 61 0 21 34 28 82 24 128z" />
      <g class="dots"><circle v-for="n in 12" :key="n" :cx="183 + (n % 3) * 6" :cy="128 + n * 5" r="1.2" /></g>
      <g class="eyes">
        <circle class="body" cx="137" cy="108" r="17" /><circle class="body" cx="169" cy="108" r="14" />
        <circle class="ink" cx="141" cy="111" r="7" /><circle class="ink" cx="167" cy="111" r="6" />
        <circle fill="#fff" cx="143" cy="108" r="2.2" /><circle fill="#fff" cx="169" cy="108" r="2" />
      </g>
      <ellipse class="mouth" cx="154" cy="136" rx="6" ry="4" />
      <path class="body" d="M104 158c-20 2-30 18-27 36 1 9 14 9 15 0 1-9 6-14 15-15M197 158c20 2 30 18 27 36-1 9-14 9-15 0-1-9-6-14-15-15" />
    </g>
  </svg>
</template>

<style scoped>
.scene { z-index: 2; overflow: visible; pointer-events: none; }
.line { fill: none; stroke: var(--ink); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; transition: stroke .3s .15s; }
.body { fill: #fff; stroke: var(--ink); stroke-width: 2; stroke-linejoin: round; }
.ink, .dots { fill: var(--ink); }
.ink, .heart { transition: fill .3s .15s; }
.star { fill: var(--coral); transform-box: fill-box; transform-origin: center; animation: sway 7s ease-in-out infinite; }
.heart { fill: var(--ink); }
.mouth { fill: var(--ink); transform-box: fill-box; transform-origin: center; transition: scale .4s var(--spring); }
.eyes { transform-box: fill-box; transform-origin: center; animation: blink 5s infinite; }
.twinkle { transform-box: fill-box; transform-origin: center; animation: twinkle 3.6s ease-in-out infinite; }
.late { animation-delay: -1.8s; }
.creature { transition: translate .5s var(--spring); }
.listening .creature { translate: 0 -14px; }
.listening .line { stroke: var(--yellow); }
.listening .heart, .listening .creature > .ink { fill: var(--yellow); }
.listening .mouth { scale: 1.4 2.2; }
@keyframes sway { 50% { rotate: 16deg; } }
@keyframes blink { 0%, 94%, 100% { scale: 1; } 97% { scale: 1 .08; } }
@keyframes twinkle { 50% { scale: .55; rotate: 30deg; } }
</style>
