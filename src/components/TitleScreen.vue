<script setup>
// 標題畫面：遊戲名稱、章節名稱、開始遊戲
// 背景圖可在 src/data/assets.json 設定 "title_bg"（未設定時使用深色漸層與齒輪裝飾）
import { computed } from 'vue'
import AssetImage from './AssetImage.vue'
import { resolveAsset } from '../engine/assets.js'
import { shouldShowHomeScreenHint } from '../engine/fullscreen.js'

const emit = defineEmits(['start'])
const hasBg = computed(() => !resolveAsset('title_bg').missing)
</script>

<template>
  <div class="title-screen">
    <div v-if="hasBg" class="bg"><AssetImage src="title_bg" kind="bg" /></div>
    <template v-else>
      <div class="gear gear-a" aria-hidden="true"></div>
      <div class="gear gear-b" aria-hidden="true"></div>
    </template>

    <div class="center">
      <p class="genre">2D 視覺小說 × 推理</p>
      <h1 class="title">奧利亞密案</h1>
      <p class="chapter">第一章　〈金色之下〉</p>
      <button class="start" @click="emit('start')">開始遊戲</button>

      <!-- iPhone 在 Safari 中開啟時：提示加入主畫面以全螢幕遊玩 -->
      <p v-if="shouldShowHomeScreenHint" class="home-hint">
        想要全螢幕遊玩？點 Safari 的
        <svg class="share" viewBox="0 0 24 24" aria-label="分享"><path d="M12 3v12M7 8l5-5 5 5M5 12v8h14v-8" /></svg>
        分享 →「加入主畫面」，再從主畫面圖示開啟
      </p>
    </div>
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

.bg {
  position: absolute;
  inset: 0;
  object-fit: cover;
  opacity: 0.55;
}

/* 背景齒輪：以虛線圓框加旋轉動畫表現蒸氣龐克感 */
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
  animation: glow 3s ease-in-out infinite;
}
.chapter {
  margin: 20px 0 80px;
  color: #f0d78c;
  font-size: 32px;
  letter-spacing: 0.25em;
}

.home-hint {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 36px 0 0;
  padding: 12px 28px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 999px;
  background: rgba(82, 84, 105, 0.45);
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

.start {
  padding: 18px 72px;
  border: 2px solid #d9a6ff;
  background: rgba(58, 32, 62, 0.7);
  color: #fff;
  font-size: 32px;
  letter-spacing: 0.3em;
  cursor: pointer;
  transition: background 0.2s, transform 0.2s;
}
.start:hover,
.start:focus-visible {
  background: rgba(120, 60, 140, 0.85);
  transform: scale(1.04);
  outline: none;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
@keyframes glow {
  0%, 100% { text-shadow: 0 0 24px rgba(217, 166, 255, 0.55), 0 4px 0 #000; }
  50% { text-shadow: 0 0 40px rgba(217, 166, 255, 0.9), 0 4px 0 #000; }
}
</style>
