<script setup>
// 角色簡介：主畫面左上角「?」按鈕開啟，全螢幕顯示角色卡（艾力克斯 → 布利爾 → 諾克圖婭）
// 素材：docs/素材/角色簡介（npm run assets 轉成 profile/…）；角色卡背景已是模糊的主畫面，直接蓋在主畫面上
// 操作：左右箭頭（鍵盤 ←／→、手機左右滑）切換，可循環；右上角 ×（或 Esc）關閉
import { ref, onMounted, onBeforeUnmount } from 'vue'
import AssetImage from './AssetImage.vue'

const emit = defineEmits(['close'])

const CARDS = [
  { src: 'profile/艾力克斯', name: '艾力克斯' },
  { src: 'profile/布利爾', name: '布利爾' },
  { src: 'profile/諾克圖婭', name: '諾克圖婭' },
]
const SWIPE_MIN = 50 // 手指橫向移動超過幾 px 才算滑動

const index = ref(0)
const go = (step) => (index.value = (index.value + step + CARDS.length) % CARDS.length)

function onKey(e) {
  if (e.key === 'ArrowLeft') go(-1)
  else if (e.key === 'ArrowRight') go(1)
  else if (e.key === 'Escape') emit('close')
  else return
  e.preventDefault()
}

let startX = null
function onPointerDown(e) {
  startX = e.clientX
}
function onPointerUp(e) {
  if (startX === null) return
  const dx = e.clientX - startX
  startX = null
  if (Math.abs(dx) >= SWIPE_MIN) go(dx < 0 ? 1 : -1)
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div
    class="profiles" role="dialog" aria-label="角色簡介"
    @click.stop @pointerdown="onPointerDown" @pointerup="onPointerUp" @pointercancel="startX = null">
    <!-- 三張都先載入，切換時不閃爍 -->
    <transition-group name="card">
      <AssetImage v-for="(c, i) in CARDS" v-show="i === index" :key="c.src" class="card" :src="c.src" kind="bg" />
    </transition-group>

    <button class="nav prev" aria-label="上一位角色" @click="go(-1)">
      <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>
    </button>
    <button class="nav next" aria-label="下一位角色" @click="go(1)">
      <svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg>
    </button>
    <button class="close" aria-label="關閉角色簡介" @click="emit('close')">
      <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>

    <div class="dots">
      <button
        v-for="(c, i) in CARDS" :key="c.src" class="dot" :class="{ on: i === index }"
        :aria-label="c.name" @click="index = i" />
    </div>
  </div>
</template>

<style scoped>
.profiles {
  position: absolute;
  inset: 0;
  z-index: 20; /* 蓋過左上角靜音按鈕 */
  background: #000;
  touch-action: pan-y;
  animation: fade-in 0.35s ease both;
}
.card {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

/* 箭頭、關閉、圓點：與靜音按鈕同樣式（灰藍底、白框） */
.nav,
.close {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  padding: 0;
  border: 2px solid rgba(255, 255, 255, 0.45);
  border-radius: 50%;
  background: rgba(82, 84, 105, 0.75);
  color: #fff;
  cursor: pointer;
  touch-action: manipulation;
}
/* 看不見的感應範圍，手機較好點 */
.nav::before,
.close::before {
  content: '';
  position: absolute;
  inset: -16px;
}
.nav {
  top: 50%;
  transform: translateY(-50%);
}
.prev {
  left: 18px;
}
.next {
  right: 18px;
}
.close {
  top: 18px;
  right: 18px;
}
svg {
  width: 38px;
  height: 38px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
@media (hover: hover) {
  .nav:hover,
  .close:hover {
    border-color: #f0d78c;
    background: rgba(82, 84, 105, 0.95);
  }
}

.dots {
  position: absolute;
  left: 50%;
  bottom: 22px;
  display: flex;
  gap: 18px;
  transform: translateX(-50%);
}
.dot {
  width: 16px;
  height: 16px;
  padding: 0;
  border: 2px solid rgba(255, 255, 255, 0.8);
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
}
.dot.on {
  border-color: #f0d78c;
  background: #f0d78c;
}

.card-enter-active,
.card-leave-active {
  transition: opacity 0.3s ease;
}
.card-enter-from,
.card-leave-to {
  opacity: 0;
}

@keyframes fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
</style>
