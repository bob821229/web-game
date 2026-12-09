<script setup>
// 小遊戲⑤：油的遊戲（劇本 h【諾克圖婭的任務】72-1）
// 三段：
//   ① 廚房（oil/72-1）：點流理台上的貓咪勺子 → 換成「勺子拿取後」，勺子進道具欄 → 點大鍋
//   ② 鍋子特寫（oil/1）：把道具欄的顯影劑拖進鍋裡倒入
//   ③ 點道具欄的勺子拿起來，按住鍋子畫圈攪拌（攪拌的手跟著手指），油色隨圈數 oil/1 → oil/2 → oil/3 漸變 → finish(true)
// 手指游標：① 廚房用一般滑鼠游標；② 用「手」（手套）跟著滑鼠／手指移動；③ 點道具欄的勺子後換成「攪拌的手」
// 素材由 scripts/build-assets.mjs 的圖層資料夾「油的遊戲」產生（裁掉透明邊）
// params（皆選填）：
//   turns：攪拌幾圈完成（預設 3）
// 網址加 ?debug 可顯示熱區與鍋面範圍
import { computed, ref, onBeforeUnmount } from 'vue'
import AssetImage from '../components/AssetImage.vue'

const props = defineProps({ params: { type: Object, default: () => ({}) } })
const emit = defineEmits(['finish'])

const DEBUG = new URLSearchParams(window.location.search).has('debug')
const TURNS = computed(() => props.params.turns ?? 3)

// 廚房圖（裁切後）上的熱區，單位：廚房圖寬高的 %（由「72-1」與「勺子拿取後」兩張比對量出）
const SPOON_SPOT = { x: 7, y: 28, w: 17, h: 18 }
const POT_SPOT = { x: 12, y: 47, w: 39, h: 47 }

// 鍋子特寫（oil/1～3，與畫面同比例）的油面橢圓，單位：畫面寬高的 %
const OIL = { cx: 50.3, cy: 58, rx: 33, ry: 27 }

// 游標圖的大小（畫面 px）與「指尖」位置（圖寬高的比例）
const HAND = { w: 127, h: 170, ax: 0.45, ay: 0.03 }
const STIR_HAND = { w: 248, h: 420, ax: 0.34, ay: 0.89 } // 指尖＝勺面中央
const BOTTLE = { w: 170, h: 177 }

const phase = ref('kitchen') // kitchen｜pour｜stir｜done
const spoonTaken = ref(false)
const pointer = ref(null)    // { x, y }：畫面 %；null＝不顯示游標
const dragging = ref(false)  // 正在拖顯影劑
const pouring = ref(false)
const stirring = ref(false)
const spoonReady = ref(false) // 倒完顯影劑後，點道具欄的勺子才拿起來攪拌
const progress = ref(0)      // 0～1：攪拌進度
const prompt = computed(() => ({
  kitchen: spoonTaken.value ? '再點大鍋子，靠近一點。' : '找一個能攪拌的東西……',
  pour: pouring.value ? '倒進去了……' : '把顯影劑拖進油鍋裡。',
  stir: spoonReady.value ? '按住鍋子，畫圈攪拌！' : '點道具欄的勺子，拿起來攪拌。',
  done: '油液浮現了彩虹油膜……',
})[phase.value])

const root = ref(null)
const timers = []
function later(fn, ms) {
  timers.push(setTimeout(fn, ms))
}
onBeforeUnmount(() => timers.forEach(clearTimeout))

// ── 游標 ──
function toPct(e) {
  const r = root.value.getBoundingClientRect()
  return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }
}
function cursorStyle(c) {
  if (!pointer.value) return { display: 'none' }
  return {
    left: `calc(${pointer.value.x}% - ${c.w * c.ax}px)`,
    top: `calc(${pointer.value.y}% - ${c.h * c.ay}px)`,
    width: `${c.w}px`,
    height: `${c.h}px`,
  }
}
const bottleStyle = computed(() => {
  if (!pointer.value) return { display: 'none' }
  return {
    left: `calc(${pointer.value.x}% - ${BOTTLE.w / 2}px)`,
    top: `calc(${pointer.value.y}% - ${BOTTLE.h / 2}px)`,
    width: `${BOTTLE.w}px`,
    height: `${BOTTLE.h}px`,
  }
})

// 點在鍋面橢圓內（scale>1 可放寬範圍）
function inOil(p, scale = 1) {
  const dx = (p.x - OIL.cx) / OIL.rx
  const dy = (p.y - OIL.cy) / OIL.ry
  return dx * dx + dy * dy <= scale * scale
}

// ── ① 廚房 ──
function takeSpoon() {
  if (phase.value !== 'kitchen' || spoonTaken.value) return
  spoonTaken.value = true
}
function goPot() {
  if (phase.value !== 'kitchen' || !spoonTaken.value) return
  phase.value = 'pour'
}

// ── ② 倒顯影劑 ──
function startDrag(e) {
  if (phase.value !== 'pour' || pouring.value) return
  dragging.value = true
  pointer.value = toPct(e)
  root.value.setPointerCapture?.(e.pointerId)
}
function drop(p) {
  dragging.value = false
  if (p && inOil(p, 1.15)) {
    pouring.value = true
    later(() => {
      pouring.value = false
      phase.value = 'stir'
    }, 1800)
  }
}

// ── ③ 攪拌 ──
function equipSpoon(e) {
  if (phase.value !== 'stir' || spoonReady.value) return
  spoonReady.value = true
  pointer.value = toPct(e)
}
let lastAngle = null
let total = 0 // 累計轉過的角度（弧度，正負抵銷：要朝同一方向畫圈）
function angleOf(p) {
  // 以畫面 px 換算，讓橢圓變圓再算角度
  const dx = ((p.x - OIL.cx) / OIL.rx)
  const dy = ((p.y - OIL.cy) / OIL.ry)
  if (dx * dx + dy * dy < 0.04) return null // 太靠近中心，角度不穩定
  return Math.atan2(dy, dx)
}
function stirMove(p) {
  if (!stirring.value || !inOil(p, 1.3)) {
    lastAngle = null
    return
  }
  const a = angleOf(p)
  if (a === null) return
  if (lastAngle !== null) {
    let d = a - lastAngle
    if (d > Math.PI) d -= 2 * Math.PI
    if (d < -Math.PI) d += 2 * Math.PI
    total += d
    progress.value = Math.min(1, Math.abs(total) / (2 * Math.PI * TURNS.value))
    if (progress.value >= 1) finishStir()
  }
  lastAngle = a
}
function finishStir() {
  phase.value = 'done'
  stirring.value = false
  later(() => emit('finish', true), 2200)
}

// 油色：進度 0～0.5 淡入 2，0.5～1 淡入 3
const layer2 = computed(() => Math.min(1, progress.value / 0.5))
const layer3 = computed(() => Math.max(0, (progress.value - 0.5) / 0.5))

// ── 指標事件（滑鼠、觸控共用） ──
function onDown(e) {
  pointer.value = toPct(e)
  if (phase.value === 'stir' && spoonReady.value) {
    stirring.value = true
    lastAngle = null
    root.value.setPointerCapture?.(e.pointerId)
    stirMove(pointer.value)
  }
}
function onMove(e) {
  pointer.value = toPct(e)
  if (phase.value === 'stir') stirMove(pointer.value)
}
function onUp(e) {
  const p = toPct(e)
  if (dragging.value) drop(p)
  stirring.value = false
  lastAngle = null
  // 觸控放開後游標消失；滑鼠則保留（停在畫面上）
  if (e.pointerType !== 'mouse') pointer.value = null
}
function onLeave() {
  if (!dragging.value && !stirring.value) pointer.value = null
}

function boxStyle(b) {
  return { left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%` }
}
// 攪拌提示的橢圓：以畫面 px（1280×905）畫，避免非等比縮放讓箭頭變形；順時針一圈 GUIDE.sec 秒
const GUIDE = { w: (OIL.rx * 2 * 1280) / 100, h: (OIL.ry * 2 * 905) / 100, scale: 0.72, sec: 2.4 }
const guidePath = (() => {
  const cx = GUIDE.w / 2, cy = GUIDE.h / 2
  const rx = (GUIDE.w / 2) * GUIDE.scale, ry = (GUIDE.h / 2) * GUIDE.scale
  return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 1 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 1 ${cx - rx} ${cy}`
})()
const oilBox = { left: `${OIL.cx - OIL.rx}%`, top: `${OIL.cy - OIL.ry}%`, width: `${OIL.rx * 2}%`, height: `${OIL.ry * 2}%` }
</script>

<template>
  <div
    ref="root"
    class="oil-game"
    :class="{ 'in-kitchen': phase === 'kitchen' }"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
    @pointerleave="onLeave"
  >
    <Transition name="fade">
      <!-- ① 廚房 -->
      <div v-if="phase === 'kitchen'" key="kitchen" class="kitchen">
        <AssetImage class="fill" :src="spoonTaken ? 'oil/72-1（勺子拿取後）' : 'oil/72-1'" kind="bg" />
        <button
          v-if="!spoonTaken"
          class="spot"
          :class="{ debug: DEBUG }"
          :style="boxStyle(SPOON_SPOT)"
          aria-label="拿起勺子"
          @click="takeSpoon"
        ></button>
        <button
          class="spot"
          :class="{ debug: DEBUG, glow: spoonTaken }"
          :style="boxStyle(POT_SPOT)"
          aria-label="靠近大鍋"
          @click="goPot"
        ></button>
      </div>

      <!-- ②③ 鍋子特寫 -->
      <div v-else key="pot" class="pot">
        <AssetImage class="fill" src="oil/1" kind="bg" />
        <AssetImage class="fill" src="oil/2" kind="bg" :style="{ opacity: layer2 }" />
        <AssetImage class="fill" src="oil/3" kind="bg" :style="{ opacity: layer3 }" />
        <div v-if="DEBUG" class="oil-debug" :style="oilBox"></div>

        <!-- 倒入：粉紅色擴散 -->
        <div v-if="pouring" class="pour-ripple" :style="oilBox"></div>
        <div v-if="pouring" class="pour-bottle">
          <AssetImage class="fill" src="oil/顯影劑" kind="item" />
        </div>

        <!-- 攪拌提示：沿著油面橢圓流動的虛線＋繞圈的箭頭（拿起勺子後、沒按住時顯示） -->
        <Transition name="fade">
          <svg
            v-if="phase === 'stir' && spoonReady && !stirring"
            class="stir-guide"
            :style="oilBox"
            :viewBox="`0 0 ${GUIDE.w} ${GUIDE.h}`"
            aria-hidden="true"
          >
            <path id="oil-guide-path" class="guide-line" :d="guidePath" />
            <g v-for="i in 2" :key="i">
              <path class="guide-arrow" d="M -16 -16 L 6 0 L -16 16" />
              <animateMotion :dur="`${GUIDE.sec}s`" :begin="`${(-GUIDE.sec * (i - 1)) / 2}s`" repeatCount="indefinite" rotate="auto">
                <mpath href="#oil-guide-path" />
              </animateMotion>
            </g>
          </svg>
        </Transition>
        <div v-if="phase === 'done'" class="shine" :style="oilBox"></div>
      </div>
    </Transition>

    <p class="prompt">{{ prompt }}</p>

    <!-- 攪拌進度 -->
    <div v-if="spoonReady" class="meter">
      <div class="meter-fill" :style="{ width: `${progress * 100}%` }"></div>
    </div>

    <!-- 道具欄 -->
    <div v-if="phase !== 'done' && !spoonReady" class="tray">
      <div
        v-if="phase !== 'stir'"
        class="slot"
        :class="{ active: phase === 'pour' && !pouring, hidden: dragging || pouring }"
        @pointerdown.stop="startDrag"
      >
        <AssetImage class="fill contain" src="oil/顯影劑" kind="item" />
        <span>顯影劑</span>
      </div>
      <Transition name="pop">
        <div
          v-if="spoonTaken"
          class="slot"
          :class="{ active: phase === 'stir' }"
          @pointerdown.stop="equipSpoon"
        >
          <AssetImage class="fill contain" src="oil/勺子" kind="item" />
          <span>勺子</span>
        </div>
      </Transition>
    </div>

    <!-- 游標 -->
    <div v-if="dragging" class="cursor bottle" :style="bottleStyle">
      <AssetImage class="fill" src="oil/顯影劑" kind="item" />
    </div>
    <div v-else-if="spoonReady" class="cursor" :class="{ stirring }" :style="cursorStyle(STIR_HAND)">
      <AssetImage class="fill" src="oil/攪拌的手" kind="item" />
    </div>
    <div v-else-if="!pouring && phase !== 'kitchen'" class="cursor" :style="cursorStyle(HAND)">
      <AssetImage class="fill" src="oil/手" kind="item" />
    </div>
  </div>
</template>

<style scoped>
.oil-game {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: #000;
  touch-action: none;
  user-select: none;
  cursor: none;
}
/* 廚房：用一般滑鼠游標，熱區顯示手指；進入鍋子特寫後才換成手套游標 */
.oil-game.in-kitchen {
  cursor: default;
}
.oil-game.in-kitchen .spot,
.oil-game.in-kitchen .slot {
  cursor: pointer;
}
.fill {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.contain {
  object-fit: contain;
}

/* ① 廚房：裁切後比例 1588×1374，置中 */
.kitchen {
  position: absolute;
  left: 50%;
  top: 54%;
  height: 80%;
  aspect-ratio: 1588 / 1374;
  transform: translate(-50%, -50%);
}
.spot {
  position: absolute;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: none;
}
.spot.debug {
  outline: 2px dashed #ff0;
}
.spot.glow {
  border-radius: 50%;
  animation: glow 1.6s ease-in-out infinite;
}
@keyframes glow {
  0%, 100% { box-shadow: 0 0 0 0 rgba(255, 230, 120, 0); }
  50% { box-shadow: 0 0 40px 10px rgba(255, 230, 120, 0.55); }
}

/* ②③ 鍋子 */
.pot {
  position: absolute;
  inset: 0;
}
.pot .fill {
  transition: opacity 0.3s;
}
.oil-debug {
  position: absolute;
  border: 2px dashed #ff0;
  border-radius: 50%;
  pointer-events: none;
}
.pour-ripple {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
  background: radial-gradient(closest-side, rgba(235, 80, 160, 0.75), rgba(130, 60, 200, 0.4) 60%, transparent);
  animation: ripple 1.8s ease-out forwards;
}
@keyframes ripple {
  0% { transform: scale(0.05); opacity: 0; }
  40% { opacity: 1; }
  100% { transform: scale(1); opacity: 0.25; }
}
.pour-bottle {
  position: absolute;
  left: calc(50% - 20px);
  top: 18%;
  width: 190px;
  height: 198px;
  pointer-events: none;
  animation: tilt 1.8s ease-in-out forwards;
}
@keyframes tilt {
  0% { transform: rotate(0); opacity: 1; }
  35% { transform: rotate(-75deg); }
  75% { transform: rotate(-75deg); opacity: 1; }
  100% { transform: rotate(-20deg) translateY(-60px); opacity: 0; }
}
.stir-guide {
  position: absolute;
  overflow: visible;
  pointer-events: none;
  filter: drop-shadow(0 0 6px rgba(255, 255, 255, 0.8)) drop-shadow(0 2px 4px rgba(0, 0, 0, 0.45));
}
.guide-line {
  fill: none;
  stroke: rgba(255, 255, 255, 0.9);
  stroke-width: 7;
  stroke-linecap: round;
  stroke-dasharray: 2 26;
  animation: flow 0.9s linear infinite;
}
@keyframes flow {
  to { stroke-dashoffset: -28; }
}
.guide-arrow {
  fill: none;
  stroke: #fff;
  stroke-width: 9;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.shine {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
  background: radial-gradient(closest-side, rgba(255, 255, 255, 0.5), transparent);
  animation: shine 2.2s ease-out forwards;
}
@keyframes shine {
  0% { opacity: 0; }
  30% { opacity: 1; }
  100% { opacity: 0; }
}

/* 文字提示 */
.prompt {
  position: absolute;
  top: 2.5%;
  left: 50%;
  transform: translateX(-50%);
  margin: 0;
  padding: 8px 28px;
  border-radius: 999px;
  background: rgba(10, 5, 15, 0.7);
  color: #f3c9ff;
  font-size: 28px;
  white-space: nowrap;
  pointer-events: none;
}

/* 攪拌進度條 */
.meter {
  position: absolute;
  left: 50%;
  bottom: 4%;
  width: 40%;
  height: 16px;
  transform: translateX(-50%);
  border: 2px solid rgba(255, 255, 255, 0.8);
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.5);
  overflow: hidden;
  pointer-events: none;
}
.meter-fill {
  height: 100%;
  background: linear-gradient(90deg, #f5c400, #8a5a2b, #9b4dff, #3cc8ff);
  transition: width 0.15s;
}

/* 道具欄 */
.tray {
  position: absolute;
  right: 18px;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 12px;
  border-radius: 16px;
  background: rgba(10, 5, 15, 0.7);
}
.slot {
  position: relative;
  width: 120px;
  height: 140px;
  border: 2px solid rgba(243, 201, 255, 0.4);
  border-radius: 12px;
}
.slot .fill {
  /* img 是替換元素，inset 撐不開，需明確給寬高 */
  inset: 8px auto auto 8px;
  width: calc(100% - 16px);
  height: calc(100% - 38px);
}
.slot span {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 4px;
  text-align: center;
  color: #f3c9ff;
  font-size: 18px;
}
.slot.active {
  animation: glow 1.6s ease-in-out infinite;
  cursor: none;
}
.slot.hidden > * {
  opacity: 0.2;
}

/* 游標 */
.cursor {
  position: absolute;
  pointer-events: none;
  z-index: 5;
  filter: drop-shadow(0 6px 10px rgba(0, 0, 0, 0.5));
}
.cursor.stirring {
  filter: drop-shadow(0 6px 10px rgba(0, 0, 0, 0.5)) brightness(1.08);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.5s;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
.pop-enter-active {
  transition: transform 0.35s cubic-bezier(0.3, 1.6, 0.5, 1), opacity 0.35s;
}
.pop-enter-from {
  transform: scale(0.3);
  opacity: 0;
}
</style>
