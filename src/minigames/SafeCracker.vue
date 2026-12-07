<script setup>
// 小遊戲④：破解保險箱
// 左：保險箱（上面的玩偶輪流比「六」「七」手勢當提示）；右：放大的直立式數字鍵盤（素材「保險箱輸入畫面」裁切＋旋轉）
// 魔眼按鈕開啟後，可看到 6、7 鍵上的爪印（素材「指紋」）
// 輸入正確 → 「喀。」＋開鎖音效 → finish(true)；錯誤 → 警報 → finish(false)
// params：
//   code：正確密碼（預設 "6767"）
//   fingerprints：有指紋的按鍵（預設 ["6", "7"]）
//   dolls：玩偶輪播的素材（預設 ["保險箱", "保險箱2"]）
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import AssetImage from '../components/AssetImage.vue'
import { playSfx, preloadSfx } from '../engine/audio.js'

const props = defineProps({ params: { type: Object, default: () => ({}) } })
const emit = defineEmits(['finish'])

const code = computed(() => String(props.params.code ?? '6767'))
const prints = computed(() => props.params.fingerprints ?? ['6', '7'])
const dolls = computed(() => props.params.dolls ?? ['保險箱', '保險箱2'])

// 鍵盤配置：直立式 3 欄 × 4 列，對應素材上的粉紅按鈕；位置為鍵盤圖寬高的百分比（由素材量測後換算旋轉）
const KEYS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['del', '0', 'ok'],
]
const COL_X = [22.0, 48.0, 73.0]
const ROW_Y = [35.4, 53.5, 69.8, 87.7]
const KEY_W = 17.8
const KEY_H = 14.1

const input = ref('')
const eye = ref(false)
const state = ref('input') // input｜alarm｜open
const dollFrame = ref(0)
const pressed = ref('')
const timers = []
let dollTimer = null

function later(fn, ms) {
  timers.push(setTimeout(fn, ms))
}

function press(k) {
  if (state.value !== 'input') return
  pressed.value = k
  later(() => (pressed.value = ''), 120)
  if (k === 'del') {
    input.value = input.value.slice(0, -1)
  } else if (k === 'ok') {
    submit()
  } else if (input.value.length < code.value.length) {
    input.value += k
  }
}

function submit() {
  if (input.value.length < code.value.length) return
  if (input.value === code.value) {
    state.value = 'open'
    playSfx('開鎖')
    later(() => emit('finish', true), 1600)
  } else {
    state.value = 'alarm'
    playSfx('警報聲', { maxSec: 5 }) // 響到黑屏字幕「警報響起！」期間後淡出
    later(() => emit('finish', false), 2000)
  }
}

function onKey(e) {
  if (/^[0-9]$/.test(e.key)) press(e.key)
  else if (e.key === 'Backspace') press('del')
  else if (e.key === 'Enter') press('ok')
  else if (e.key === 'm' || e.key === 'M') eye.value = !eye.value
  else return
  e.preventDefault()
}

onMounted(() => {
  preloadSfx('警報聲')
  preloadSfx('開鎖')
  window.addEventListener('keydown', onKey)
  dollTimer = setInterval(() => (dollFrame.value = (dollFrame.value + 1) % dolls.value.length), 650)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  clearInterval(dollTimer)
  timers.forEach(clearTimeout)
})

const keyStyle = (r, c) => ({
  left: `${COL_X[c] - KEY_W / 2}%`,
  top: `${ROW_Y[r] - KEY_H / 2}%`,
  width: `${KEY_W}%`,
  height: `${KEY_H}%`,
})
const LABEL = { del: '←', ok: '✓' }
</script>

<template>
  <div class="safe" :class="{ alarm: state === 'alarm', eye }" @click.stop>
    <header class="info">
      <h2>破解保險箱</h2>
      <p>輸入 4 位數密碼後按 ✓　<span class="sub">提示：保險箱上的玩偶好像在比什麼……</span></p>
    </header>

    <!-- 保險箱＋玩偶（兩張圖輪流顯示，做出比手勢的動畫） -->
    <div class="safe-box">
      <div v-for="(d, i) in dolls" :key="d" class="safe-img" :class="{ show: i === dollFrame }">
        <AssetImage :src="d" kind="item" />
      </div>
    </div>

    <!-- 數字鍵盤 -->
    <div class="keypad">
      <AssetImage src="保險箱輸入畫面" kind="item" />
      <template v-for="(row, r) in KEYS" :key="r">
        <button
          v-for="(k, c) in row"
          :key="k"
          class="key"
          :class="{ down: pressed === k, print: eye && prints.includes(k) }"
          :style="keyStyle(r, c)"
          :aria-label="{ del: '刪除', ok: '確認' }[k] ?? k"
          @click="press(k)"
        >
          <span class="label">{{ LABEL[k] ?? k }}</span>
          <!-- 爪印：魔眼開啟時才看得到 -->
          <span v-if="eye && prints.includes(k)" class="fingerprint"><AssetImage src="指紋" kind="item" /></span>
        </button>
      </template>

      <!-- 上方螢幕：一格一個數字 -->
      <div class="screen" :class="state">
        <template v-if="state === 'open'"><span class="msg">OPEN</span></template>
        <template v-else-if="state === 'alarm'"><span class="msg">ERROR</span></template>
        <template v-else>
          <span v-for="i in code.length" :key="i" class="digit">{{ input[i - 1] ?? '·' }}</span>
        </template>
      </div>
    </div>

    <!-- 魔眼按鈕：灰＝未開啟、亮＝開啟 -->
    <button class="eye-btn" :class="{ on: eye }" :aria-pressed="eye" aria-label="魔眼" @click="eye = !eye">
      <span class="eye-img"><AssetImage :src="eye ? '魔眼圖' : '魔眼圖（2）'" kind="item" /></span>
      <span class="eye-label">魔眼</span>
    </button>

    <!-- 結果 -->
    <transition name="pop">
      <div v-if="state === 'open'" class="banner open">喀。</div>
    </transition>
    <div v-if="state === 'alarm'" class="alarm-layer">
      <span class="banner alarm-text">警報！</span>
    </div>
  </div>
</template>

<style scoped>
.safe {
  --ui-bg: #525469;
  --ui-line: rgba(255, 255, 255, 0.3);
  --ui-accent: #f0d78c;
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: radial-gradient(ellipse at 50% 55%, #2c2838 0%, #121016 75%);
  color: #fff;
  user-select: none;
}
/* 魔眼開啟：整體轉為偏藍紫的視野 */
.safe.eye {
  background: radial-gradient(ellipse at 50% 55%, #26305a 0%, #0c0e1c 75%);
}

.info {
  position: absolute;
  left: 112px; /* 左上角留給靜音按鈕 */
  top: 34px;
}
.info h2 {
  margin: 0;
  color: var(--ui-accent);
  font-size: 32px;
  letter-spacing: 0.15em;
}
.info p {
  margin: 6px 0 0;
  font-size: 22px;
  opacity: 0.9;
}
.info .sub {
  margin-left: 12px;
  opacity: 0.65;
}

/* 保險箱圖：原圖 3508×2480，物件位於 x 510～2165、y 156～1687，只顯示物件範圍 */
.safe-box {
  position: absolute;
  left: 50px;
  top: 170px;
  width: 520px;
  aspect-ratio: 1655 / 1531;
  overflow: hidden;
}
.safe-img {
  position: absolute;
  left: -30.82%;
  top: -10.19%;
  width: 211.96%;
  height: 161.98%;
  opacity: 0;
}
.safe-img.show {
  opacity: 1;
}

/* 鍵盤：裁切旋轉後 305×399（直立式） */
.keypad {
  position: absolute;
  right: 230px;
  top: 150px;
  width: 400px;
  aspect-ratio: 305 / 399;
  filter: drop-shadow(0 12px 24px rgba(0, 0, 0, 0.55));
}
.key {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
}
.key .label {
  color: #fff;
  font-size: 34px;
  font-weight: bold;
  text-shadow: 0 2px 0 rgba(120, 20, 60, 0.8);
  transform: translateY(-6%);
}
.key:hover {
  background: rgba(255, 255, 255, 0.12);
}
.key.down {
  background: rgba(0, 0, 0, 0.25);
  transform: translateY(3px);
}
.fingerprint {
  position: absolute;
  inset: 4%;
  object-fit: contain;
  pointer-events: none;
  filter: drop-shadow(0 0 6px rgba(150, 240, 255, 0.95));
  animation: print-in 0.5s ease-out;
}
.key.print .label {
  opacity: 0.55;
}

/* 螢幕位置：鍵盤圖寬 6.6%～90.1%、高 8.5%～24.4% */
.screen {
  position: absolute;
  left: 6.6%;
  top: 8.5%;
  width: 83.5%;
  height: 15.9%;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-evenly;
  font-family: 'Courier New', monospace;
  color: #1f4d47;
  font-weight: bold;
}
.digit {
  font-size: 40px;
}
.screen .msg {
  font-size: 40px;
  letter-spacing: 0.2em;
}
.screen.open {
  color: #0d7a3a;
}
.screen.alarm {
  color: #c0182a;
  animation: blink 0.3s step-end infinite;
}

/* 魔眼按鈕：與探索畫面按鈕同風格 */
.eye-btn {
  position: absolute;
  right: 70px;
  bottom: 60px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 0;
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.8);
  font-size: 22px;
  letter-spacing: 0.2em;
  cursor: pointer;
}
.eye-img {
  display: block;
  width: 104px;
  height: 104px;
  overflow: hidden;
  border: 1.5px solid var(--ui-line);
  border-radius: 50%;
  background: var(--ui-bg);
  object-fit: cover;
  transition: border-color 0.3s, box-shadow 0.3s;
}
/* 原圖眼睛只佔中央，放大裁成圓形 */
.eye-img :deep(img) {
  transform: scale(1.75);
}
.eye-btn.on .eye-img {
  border-color: var(--ui-accent);
  box-shadow: 0 0 18px rgba(120, 170, 255, 0.7);
}
.eye-btn.on {
  color: var(--ui-accent);
}

.banner {
  position: absolute;
  left: 50%;
  top: 50%;
  padding: 18px 70px;
  transform: translate(-50%, -50%);
  font-size: 56px;
  font-weight: bold;
  letter-spacing: 0.3em;
}
.banner.open {
  border: 2px solid var(--ui-accent);
  background: rgba(0, 0, 0, 0.8);
  color: var(--ui-accent);
}
.alarm-layer {
  position: absolute;
  inset: 0;
  background: rgba(200, 0, 30, 0.35);
  animation: alarm 0.4s ease-in-out infinite alternate;
}
.alarm-text {
  border: 3px solid #ff4a5a;
  background: rgba(40, 0, 0, 0.85);
  color: #ff6b78;
}
.safe.alarm {
  animation: shake 0.25s linear 4;
}

.pop-enter-active {
  transition: opacity 0.3s, transform 0.3s;
}
.pop-enter-from {
  opacity: 0;
  transform: translate(-50%, -50%) scale(0.8);
}

@keyframes print-in {
  from { opacity: 0; transform: scale(1.3); }
}
@keyframes alarm {
  from { background: rgba(200, 0, 30, 0.15); }
  to { background: rgba(200, 0, 30, 0.45); }
}
@keyframes shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-8px); }
  75% { transform: translateX(8px); }
}
@keyframes blink {
  50% { opacity: 0; }
}
</style>
