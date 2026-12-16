<script>
let tappedOnce = false // 跨元件實例保留（回到標題時元件會重建）
</script>

<script setup>
// 標題畫面：整張主視覺（含遊戲名稱）＋ Start 按鍵
// 素材：docs/素材/遊戲主畫面（npm run assets 轉成 title/…，按鍵位置對照 src/data/layers.generated.json）
//   遊戲主畫面：整張背景；按鍵：紅色按鍵底圖；按鍵文字：「Start」；對位用：參考圖，不打包
// 素材缺少時改用深色漸層＋齒輪裝飾與文字標題
import { computed, ref } from 'vue'
import AssetImage from './AssetImage.vue'
import CharacterProfiles from './CharacterProfiles.vue'
import layers from '../data/layers.generated.json'
import { resolveAsset } from '../engine/assets.js'
import { unlockAudio } from '../engine/audio.js'
import { shouldShowHomeScreenHint } from '../engine/fullscreen.js'

const emit = defineEmits(['start'])

// 「點擊畫面開始」：手機瀏覽器要玩家點過畫面才能出聲，先點一下才顯示 Start、播放主畫面音樂
// 只在第一次進入時出現（END 回到標題時聲音早已解鎖，不再顯示）
const ready = ref(tappedOnce)
function onTapToBegin() {
  unlockAudio()
  tappedOnce = true
  ready.value = true
}
// 角色簡介：左上角「?」按鈕（靜音按鈕右邊）開啟
const showProfiles = ref(false)
const hasProfileIcon = computed(() => !resolveAsset('profile/按鈕').missing)

const hasArt = computed(() => !resolveAsset('title/遊戲主畫面').missing && !!layers['title/按鍵'])

// 依原畫布上的位置（%）擺放
function layerStyle(key) {
  const l = layers[key]
  if (!l) return {}
  return { left: `${l.x}%`, top: `${l.y}%`, width: `${l.w}%`, height: `${l.h}%` }
}
</script>

<template>
  <div class="title-screen">
    <template v-if="hasArt">
      <AssetImage class="art" src="title/遊戲主畫面" kind="bg" />
      <template v-if="ready">
        <button class="art-start" :style="layerStyle('title/按鍵')" aria-label="開始遊戲" @click="emit('start')">
          <AssetImage class="fill" src="title/按鍵" kind="bg" />
        </button>
        <!-- 文字另外疊上，不吃點擊（點到文字也算按到按鍵） -->
        <AssetImage class="art-text" :style="layerStyle('title/按鍵文字')" src="title/按鍵文字" kind="bg" />
      </template>
    </template>

    <template v-else>
      <div class="gear gear-a" aria-hidden="true"></div>
      <div class="gear gear-b" aria-hidden="true"></div>
      <div class="center">
        <p class="genre">2D 視覺小說 × 推理</p>
        <h1 class="title">奧利亞密案</h1>
        <p class="chapter">第一章　〈金色之下〉</p>
        <button v-if="ready" class="start" @click="emit('start')">開始遊戲</button>
      </div>
    </template>

    <!-- 角色簡介按鈕：與 Start 同時出現 -->
    <button v-if="ready" class="profile-btn" :class="{ text: !hasProfileIcon }" aria-label="角色簡介" @click.stop="showProfiles = true">
      <AssetImage v-if="hasProfileIcon" class="fill" src="profile/按鈕" kind="item" />
      <template v-else>?</template>
    </button>
    <CharacterProfiles v-if="showProfiles" @close="showProfiles = false" />

    <!-- 點擊畫面開始：蓋住整個畫面，點一下後淡出 -->
    <transition name="tap-fade">
      <div v-if="!ready" class="tap-cover" role="button" aria-label="點擊畫面開始" @click="onTapToBegin">
        <p class="tap-text">— 點擊畫面開始 —</p>
      </div>
    </transition>

    <!-- iPhone 在 Safari 中開啟時：提示加入主畫面以全螢幕遊玩 -->
    <p v-if="shouldShowHomeScreenHint" class="home-hint">
      想要全螢幕遊玩？點 Safari 的
      <svg class="share" viewBox="0 0 24 24" aria-label="分享"><path d="M12 3v12M7 8l5-5 5 5M5 12v8h14v-8" /></svg>
      分享 →「加入主畫面」，再從主畫面圖示開啟
    </p>
  </div>
</template>

<style scoped>
.title-screen {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: radial-gradient(ellipse at 50% 40%, #3a2046 0%, #170b1f 60%, #07030a 100%);
  color: #fff;
}

/* ── 主視覺版 ── */
.art {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.art-start {
  position: absolute;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  transition: transform 0.2s, filter 0.2s;
  animation: breathe 2.4s ease-in-out infinite;
}
.art-start:hover,
.art-start:focus-visible {
  animation: none;
  filter: brightness(1.2);
  outline: none;
}
.art-start:active {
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

/* ── 角色簡介按鈕：靜音按鈕（左上 18px、72px）右邊，同樣大小 ── */
.profile-btn {
  position: absolute;
  top: 18px;
  left: 106px;
  z-index: 15;
  width: 72px;
  height: 72px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  cursor: pointer;
  touch-action: manipulation;
  filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.45));
  transition: transform 0.2s, filter 0.2s;
}
/* 看不見的感應範圍，手機較好點 */
.profile-btn::before {
  content: '';
  position: absolute;
  inset: -16px;
}
.profile-btn.text {
  border: 2px solid rgba(255, 255, 255, 0.45);
  background: rgba(82, 84, 105, 0.75);
  color: #fff;
  font-size: 40px;
  font-weight: 700;
}
@media (hover: hover) {
  .profile-btn:hover {
    filter: brightness(1.15) drop-shadow(0 2px 10px rgba(255, 90, 70, 0.8));
  }
}
.profile-btn:active {
  transform: scale(0.94);
}

/* ── 點擊畫面開始 ── */
.tap-cover {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding-bottom: 14%;
  background: rgba(8, 4, 14, 0.55);
  cursor: pointer;
}
.tap-text {
  margin: 0;
  color: #fff;
  font-size: 44px;
  letter-spacing: 0.3em;
  text-shadow: 0 0 16px rgba(0, 0, 0, 0.9), 0 2px 0 #000;
  animation: tap-blink 2s ease-in-out infinite;
}
.tap-fade-leave-active {
  transition: opacity 0.6s ease;
}
.tap-fade-leave-to {
  opacity: 0;
}
@keyframes tap-blink {
  0%, 100% { opacity: 0.35; }
  50% { opacity: 1; }
}

/* ── 無素材時的備用版 ── */
.gear {
  position: absolute;
  border-radius: 50%;
  border: 18px dashed rgba(217, 166, 255, 0.12);
  animation: spin 40s linear infinite;
}
.gear-a {
  width: 520px;
  height: 520px;
  left: -140px;
  top: -120px;
}
.gear-b {
  width: 380px;
  height: 380px;
  right: -90px;
  bottom: -80px;
  animation-direction: reverse;
  animation-duration: 28s;
}
.center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
}
.genre {
  margin: 0 0 18px;
  color: #d9a6ff;
  font-size: 22px;
  letter-spacing: 0.4em;
  opacity: 0.8;
}
.title {
  margin: 0;
  font-size: 104px;
  letter-spacing: 0.18em;
  text-shadow: 0 0 24px rgba(217, 166, 255, 0.55), 0 4px 0 #000;
}
.chapter {
  margin: 20px 0 80px;
  color: #f0d78c;
  font-size: 32px;
  letter-spacing: 0.25em;
}
.start {
  padding: 18px 72px;
  border: 2px solid #d9a6ff;
  background: rgba(58, 32, 62, 0.7);
  color: #fff;
  font-size: 32px;
  letter-spacing: 0.3em;
  cursor: pointer;
}

/* iPhone 全螢幕提示：放在畫面頂端中央，不擋住 Start 按鍵 */
.home-hint {
  position: absolute;
  top: 24px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 12px 28px;
  white-space: nowrap;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 999px;
  background: rgba(20, 12, 30, 0.75);
  color: rgba(255, 255, 255, 0.9);
  /* iPhone 在 Safari 中畫面會縮到約 3 成，字要夠大才看得清楚 */
  font-size: 30px;
  letter-spacing: 0.04em;
}
.home-hint .share {
  width: 34px;
  height: 34px;
  fill: none;
  stroke: #f0d78c;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
/* 呼吸燈：按鍵由暗轉亮並向外發出紅光，文字同時發白光 */
@keyframes breathe {
  0%, 100% { filter: brightness(0.8) drop-shadow(0 0 0 rgba(255, 60, 40, 0)); }
  50% { filter: brightness(1.25) drop-shadow(0 0 28px rgba(255, 60, 40, 0.95)); }
}
@keyframes breathe-text {
  0%, 100% { opacity: 0.75; filter: drop-shadow(0 0 0 rgba(255, 255, 255, 0)); }
  50% { opacity: 1; filter: drop-shadow(0 0 14px rgba(255, 255, 255, 0.9)); }
}
</style>
