<script setup>
// END 畫面：畫面黑 → 結束畫面淡入 → 稍後出現「Return」按鍵（回到標題）
// 素材：docs/素材/遊戲結束畫面（npm run assets 轉成 end/…，按鍵位置對照 src/data/layers.generated.json）
//   背景：整張結束畫面（含 END 字樣）；按鍵：紫色按鍵底圖；按鍵文字：「Return」
// 素材缺少時改用黑底＋齒輪裝飾與文字「END」
// 節點欄位（type: "end"）：text（選填，文字版 END 下方的副標，預設為章節名稱）
// 回到標題時遊戲狀態全部重設（線索欄清空），可重新開始
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import AssetImage from './AssetImage.vue'
import layers from '../data/layers.generated.json'
import { resolveAsset } from '../engine/assets.js'
import { useGameStore } from '../stores/game.js'
import { playSfx } from '../engine/audio.js'

defineProps({ node: { type: Object, required: true } })

const BUTTON_DELAY = 2500 // 「END」出現後多久顯示按鈕（毫秒），避免連點直接跳回標題

const game = useGameStore()
// 回到標題：與標題畫面 Start 相同的按鍵音
function onBack() {
  playSfx('遊戲開始按鍵')
  game.backToTitle()
}
const showButton = ref(false)
let timer = null

const hasArt = computed(() => !resolveAsset('end/背景').missing && !!layers['end/按鍵'])

// 依原畫布上的位置（%）擺放
function layerStyle(key) {
  const l = layers[key]
  if (!l) return {}
  return { left: `${l.x}%`, top: `${l.y}%`, width: `${l.w}%`, height: `${l.h}%` }
}

onMounted(() => {
  timer = setTimeout(() => (showButton.value = true), BUTTON_DELAY)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="end-screen">
    <template v-if="hasArt">
      <AssetImage class="art" src="end/背景" kind="bg" />
      <transition name="fade">
        <div v-if="showButton" class="art-layer">
          <button class="art-back" :style="layerStyle('end/按鍵')" aria-label="回到標題" @click.stop="onBack">
            <AssetImage class="fill" src="end/按鍵" kind="bg" />
          </button>
          <!-- 文字另外疊上，不吃點擊（點到文字也算按到按鍵） -->
          <AssetImage class="art-text" :style="layerStyle('end/按鍵文字')" src="end/按鍵文字" kind="bg" />
        </div>
      </transition>
    </template>

    <template v-else>
      <div class="gear gear-a" aria-hidden="true"></div>
      <div class="gear gear-b" aria-hidden="true"></div>

      <div class="center">
        <h1 class="end">END</h1>
        <p class="sub">{{ node.text || '第一章　〈金色之下〉　完' }}</p>
        <transition name="fade">
          <button v-if="showButton" class="back" @click.stop="onBack">回到標題</button>
        </transition>
      </div>
    </template>
  </div>
</template>

<style scoped>
.end-screen {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: #000;
  color: #fff;
  animation: fade-in 1.2s ease both;
}

/* ── 結束畫面美術版 ── */
.art,
.art-layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.art-layer {
  pointer-events: none; /* 只有按鍵吃點擊 */
}
.art-back {
  position: absolute;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  pointer-events: auto;
  transition: transform 0.2s, filter 0.2s;
  animation: breathe 2.4s ease-in-out infinite; /* 呼吸燈：與標題畫面 Start 相同，光暈改為按鍵的紫色 */
}
.art-back:hover,
.art-back:focus-visible {
  animation: none;
  filter: brightness(1.2);
  outline: none;
}
.art-back:active {
  transform: scale(0.97);
}
.fill,
.art-text {
  display: block;
  width: 100%;
  height: 100%;
}
.art-text {
  position: absolute;
  pointer-events: none;
  animation: breathe-text 2.4s ease-in-out infinite; /* 與按鍵同步 */
}

/* ── 文字版（素材缺少時）── */
/* 齒輪：與標題畫面同款，表現劇本「齒輪聲響起」 */
.gear {
  position: absolute;
  border-radius: 50%;
  border: 18px dashed rgba(217, 166, 255, 0.14);
  animation: spin 30s linear infinite;
}
.gear-a {
  width: 520px;
  height: 520px;
  left: -140px;
  bottom: -160px;
}
.gear-b {
  width: 380px;
  height: 380px;
  right: -90px;
  top: -100px;
  animation-direction: reverse;
  animation-duration: 22s;
}

.center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.end {
  margin: 0;
  font-size: 150px;
  letter-spacing: 0.3em;
  text-indent: 0.3em; /* 抵銷字距，讓文字置中 */
  font-family: Georgia, 'Times New Roman', serif;
  text-shadow: 0 0 28px rgba(217, 166, 255, 0.6);
  animation: fade-in 2s 0.8s ease both;
}
.sub {
  margin: 16px 0 70px;
  color: #f0d78c;
  font-size: 30px;
  letter-spacing: 0.25em;
  animation: fade-in 2s 1.4s ease both;
}

.back {
  padding: 16px 56px;
  border: 2px solid #d9a6ff;
  border-radius: 999px;
  background: rgba(217, 166, 255, 0.12);
  color: #fff;
  font-size: 30px;
  letter-spacing: 0.2em;
  cursor: pointer;
}
.back:hover {
  background: rgba(217, 166, 255, 0.3);
}

.fade-enter-active {
  transition: opacity 0.8s ease;
}
.fade-enter-from {
  opacity: 0;
}

@keyframes breathe {
  0%, 100% { filter: brightness(0.8) drop-shadow(0 0 0 rgba(190, 80, 255, 0)); }
  50% { filter: brightness(1.25) drop-shadow(0 0 28px rgba(190, 80, 255, 0.95)); }
}
@keyframes breathe-text {
  0%, 100% { opacity: 0.75; filter: drop-shadow(0 0 0 rgba(255, 255, 255, 0)); }
  50% { opacity: 1; filter: drop-shadow(0 0 14px rgba(255, 255, 255, 0.9)); }
}
@keyframes spin {
  to { transform: rotate(360deg); }
}
@keyframes fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
</style>
