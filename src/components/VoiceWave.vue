<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'

/**
 * Black floods out from the button and a yellow wave runs across it.
 * The wave jumps when words are recognised: iPhones don't let a page
 * measure the microphone while they are dictating. When the page records by
 * itself, the wave follows the real loudness.
 */
const props = defineProps<{ active: boolean, pulse: string, level?: number }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
let frame = 0
let energy = 0
let target = 0

function draw(ms: number) {
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (!el || !ctx) return
  const ratio = Math.min(devicePixelRatio, 2)
  const width = el.clientWidth
  const height = el.clientHeight
  if (el.width !== Math.round(width * ratio)) {
    el.width = Math.round(width * ratio)
    el.height = Math.round(height * ratio)
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#FDE249'
  target = Math.max(.22, props.level ?? 0, target * .985)
  energy += (target - energy) * .1
  const t = calm ? 0 : ms / 1000
  const step = 11
  const count = Math.ceil(width / step / 2)
  for (let i = -count; i <= count; i++) {
    const swell = .5 + .5 * Math.sin(i * .33 - t * 5) * Math.sin(i * .12 + t * 2.1)
    const flicker = .75 + .25 * Math.sin(i * 1.7 + t * 9)
    const h = Math.max(5, height * energy * swell * flicker)
    ctx.beginPath()
    ctx.roundRect(width / 2 + i * step - 2.5, (height - h) / 2, 5, h, 2.5)
    ctx.fill()
  }
  if (props.active) frame = requestAnimationFrame(draw)
}

watch(() => props.pulse, () => { target = 1 })
watch(() => props.active, (active) => {
  cancelAnimationFrame(frame)
  if (active) {
    energy = 0
    target = .6
    frame = requestAnimationFrame(draw)
  }
})
onMounted(() => { if (props.active) frame = requestAnimationFrame(draw) })
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <div class="wave" :class="{ active }" aria-hidden="true">
    <span class="flood" />
    <canvas ref="canvas" class="bars" />
  </div>
</template>

<style scoped>
.wave { position: absolute; left: 50%; top: 50%; pointer-events: none; }
.flood { position: absolute; width: 9rem; height: 9rem; margin: -4.5rem; border-radius: 50%; background: var(--ink); transition: scale .65s var(--glide); }
.active .flood { scale: 28; }
.bars { position: absolute; z-index: 1; left: -50vw; top: -7rem; width: 100vw; height: 14rem; opacity: 0; transition: opacity .15s; }
.active .bars { opacity: 1; transition: opacity .35s .3s; }
</style>
