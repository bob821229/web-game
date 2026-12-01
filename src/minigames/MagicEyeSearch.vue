<script setup>
// 小遊戲①：魔眼找異常
// 以整張畫面圖為背景，點擊熱區取得線索；點錯有回饋但不扣分；提示按鈕讓未找到的熱區閃爍
// params（寫在劇情 JSON）：
//   screen：背景畫面圖（例："09"）
//   hotspots：[{ clueId, x, y, w, h }]，座標為畫面寬高的百分比（0～100）
//   doneText：全部找到後顯示的文字
// 網址加 ?debug 可顯示熱區框線，方便調整座標
import { computed, ref, onBeforeUnmount } from 'vue'
import AssetImage from '../components/AssetImage.vue'
import { getClue } from '../engine/clues.js'
import { useGameStore } from '../stores/game.js'

const props = defineProps({ params: { type: Object, default: () => ({}) } })
const emit = defineEmits(['finish'])

const HINT_COOLDOWN = 5000
const HINT_SHOW = 2500
const DEBUG = new URLSearchParams(window.location.search).has('debug')

const game = useGameStore()
const hotspots = computed(() => props.params.hotspots ?? [])
const found = ref([])               // 已找到的 clueId
const misses = ref([])              // 點錯的位置（顯示短暫回饋）
const hinting = ref(null)           // 正在閃爍提示的 clueId
const hintReady = ref(true)
const done = computed(() => hotspots.value.length > 0 && found.value.length >= hotspots.value.length)
const timers = []
let missSeq = 0

function later(fn, ms) {
  timers.push(setTimeout(fn, ms))
}

function boxStyle(h) {
  return { left: `${h.x}%`, top: `${h.y}%`, width: `${h.w}%`, height: `${h.h}%` }
}

function onHotspot(h) {
  if (done.value) return
  if (found.value.includes(h.clueId)) return // 已調查過，不重複取得
  found.value.push(h.clueId)
  game.addClue(h.clueId)
  if (hinting.value === h.clueId) hinting.value = null
  if (done.value) later(() => emit('finish', true), 2200)
}

function onMiss(e) {
  if (done.value) return
  const el = e.currentTarget
  const id = ++missSeq
  misses.value.push({ id, x: (e.offsetX / el.offsetWidth) * 100, y: (e.offsetY / el.offsetHeight) * 100 })
  later(() => (misses.value = misses.value.filter((m) => m.id !== id)), 700)
}

function useHint() {
  if (!hintReady.value || done.value) return
  const target = hotspots.value.find((h) => !found.value.includes(h.clueId))
  if (!target) return
  hinting.value = target.clueId
  hintReady.value = false
  later(() => (hinting.value = null), HINT_SHOW)
  later(() => (hintReady.value = true), HINT_COOLDOWN)
}

onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="magic-eye">
    <!-- 背景：整張畫面圖；點空白處 = 點錯 -->
    <div class="bg" @click.stop="onMiss">
      <AssetImage :src="params.screen" kind="bg" />
    </div>

    <!-- 熱區 -->
    <button
      v-for="h in hotspots"
      :key="h.clueId"
      class="hotspot"
      :class="{ found: found.includes(h.clueId), hint: hinting === h.clueId, debug: DEBUG }"
      :style="boxStyle(h)"
      :aria-label="getClue(h.clueId).name"
      @click.stop="onHotspot(h)"
    />

    <!-- 點錯的回饋 -->
    <span v-for="m in misses" :key="m.id" class="miss" :style="{ left: `${m.x}%`, top: `${m.y}%` }">
      ？
    </span>

    <!-- 魔眼啟動指示 -->
    <div class="eye-indicator"><AssetImage src="魔眼圖" kind="item" /></div>

    <!-- 提示按鈕：亮＝可使用，暗＝冷卻中 -->
    <button class="hint-btn" :disabled="!hintReady || done" aria-label="提示" @click.stop="useHint">
      <AssetImage :src="hintReady && !done ? '提示按鍵（亮）' : '提示按鍵（暗）'" kind="item" />
      <span>提示</span>
    </button>

    <!-- 下方說明列：蓋住圖上原本的名牌與對話框 -->
    <div class="nameplate" @click.stop>{{ params.speakerName ?? '艾力克斯' }}</div>
    <div class="panel" @click.stop>
      <p class="instruction">
        <template v-if="!done">魔眼啟動中——找出瓶子上的異常（{{ found.length }}／{{ hotspots.length }}）</template>
        <template v-else>{{ params.doneText ?? '三個線索蒐集完。' }}</template>
      </p>
      <ul class="slots">
        <li v-for="h in hotspots" :key="h.clueId" :class="{ got: found.includes(h.clueId) }">
          <span class="slot-icon">
            <AssetImage v-if="found.includes(h.clueId)" :src="getClue(h.clueId).icon" kind="item" />
            <template v-else>？</template>
          </span>
          <span class="slot-name">{{ found.includes(h.clueId) ? getClue(h.clueId).name : '？？？' }}</span>
        </li>
      </ul>
    </div>

    <!-- 進場：黑紫色魔眼濾鏡轉場 -->
    <div class="intro-flash" aria-hidden="true"></div>
  </div>
</template>

<style scoped>
.magic-eye {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: #000;
}

.bg {
  position: absolute;
  inset: 0;
  object-fit: contain;
  cursor: crosshair;
}

/* 熱區：平常透明；找到後顯示金色光圈；提示時紫色閃爍 */
.hotspot {
  position: absolute;
  padding: 0;
  border: 3px solid transparent;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
}
.hotspot.debug {
  border: 2px dashed #0f0;
  border-radius: 0;
}
.hotspot.found {
  border-color: #f0d78c;
  box-shadow: 0 0 18px 4px rgba(240, 215, 140, 0.7), inset 0 0 18px rgba(240, 215, 140, 0.5);
  cursor: default;
  animation: found 0.6s ease-out;
}
.hotspot.hint {
  border-color: #d9a6ff;
  animation: hint 0.5s ease-in-out infinite alternate;
}

.miss {
  position: absolute;
  transform: translate(-50%, -50%);
  color: #ff9a9a;
  font-size: 44px;
  font-weight: bold;
  text-shadow: 0 0 8px #000;
  pointer-events: none;
  animation: miss 0.7s ease-out forwards;
}

.eye-indicator {
  position: absolute;
  top: 44px;
  left: 16px;
  width: 90px;
  height: 90px;
  overflow: hidden;
  border-radius: 50%;
  object-fit: cover;
  pointer-events: none;
  animation: pulse 2s ease-in-out infinite;
}
/* 原圖眼睛只佔中間一圈，放大裁成圓形徽章 */
.eye-indicator :deep(img) {
  transform: scale(1.75);
}

.hint-btn {
  position: absolute;
  top: 76px;
  right: 18px;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 0;
  border: none;
  background: transparent;
  color: #fff;
  font-size: 20px;
  text-shadow: 0 0 6px #000;
  cursor: pointer;
}
/* 原圖為白底：放在白色圓角框中 */
.hint-btn :deep(img),
.hint-btn :deep(.missing) {
  width: 84px;
  height: 84px;
  padding: 4px;
  border-radius: 16px;
  background: #fff;
  object-fit: contain;
  box-shadow: 0 0 10px rgba(0, 0, 0, 0.6);
}
.hint-btn:disabled {
  cursor: default;
  opacity: 0.7;
}

/* 名牌位置對齊圖上原本的名牌 */
.nameplate {
  position: absolute;
  left: 4.85%;
  top: 63.6%;
  width: 14.9%;
  height: 8.3%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #000;
  color: #fff;
  font-size: 26px;
  font-weight: bold;
  letter-spacing: 0.15em;
}

/* 說明列位置對齊圖上原本的對話框 */
.panel {
  position: absolute;
  left: 4.85%;
  right: 6.25%;
  top: 71.9%;
  bottom: 5.7%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 16px;
  padding: 0 40px;
  background: rgba(30, 14, 40, 0.92);
  color: #fff;
}
.instruction {
  margin: 0;
  font-size: 30px;
  letter-spacing: 0.06em;
}
.slots {
  display: flex;
  gap: 24px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.slots li {
  display: flex;
  align-items: center;
  gap: 12px;
  opacity: 0.55;
}
.slots li.got {
  opacity: 1;
}
.slot-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  overflow: hidden;
  border: 2px solid rgba(240, 215, 140, 0.6);
  border-radius: 6px;
  background: #fff;
  color: #555;
  font-size: 28px;
  object-fit: contain;
}
.slot-name {
  font-size: 22px;
}

.intro-flash {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle, rgba(120, 40, 180, 0.2) 0%, rgba(30, 0, 50, 0.95) 70%);
  pointer-events: none;
  animation: intro 1.4s ease-out forwards;
}

@keyframes intro {
  0% { opacity: 1; }
  40% { opacity: 0.9; }
  100% { opacity: 0; }
}
@keyframes found {
  0% { transform: scale(1.4); opacity: 0; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes hint {
  from { box-shadow: 0 0 6px 2px rgba(217, 166, 255, 0.4); }
  to { box-shadow: 0 0 26px 8px rgba(217, 166, 255, 0.95); }
}
@keyframes miss {
  0% { opacity: 1; transform: translate(-50%, -50%) scale(0.6); }
  30% { transform: translate(-50%, -50%) scale(1.1) rotate(-8deg); }
  60% { transform: translate(-50%, -50%) scale(1) rotate(8deg); }
  100% { opacity: 0; transform: translate(-50%, -70%) scale(1); }
}
@keyframes pulse {
  0%, 100% { box-shadow: 0 0 4px 1px rgba(120, 170, 255, 0.4); }
  50% { box-shadow: 0 0 18px 4px rgba(120, 170, 255, 0.9); }
}
</style>
