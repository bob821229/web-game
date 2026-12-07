<script setup>
// END 畫面：畫面黑 → 齒輪轉動 → 「END」淡入 → 稍後出現「回到標題」按鈕
// 節點欄位（type: "end"）：text（選填，END 下方的副標，預設為章節名稱）
// 回到標題時遊戲狀態全部重設（線索欄清空），可重新開始
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useGameStore } from '../stores/game.js'

defineProps({ node: { type: Object, required: true } })

const BUTTON_DELAY = 2500 // 「END」出現後多久顯示按鈕（毫秒），避免連點直接跳回標題

const game = useGameStore()
const showButton = ref(false)
let timer = null

onMounted(() => {
  timer = setTimeout(() => (showButton.value = true), BUTTON_DELAY)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="end-screen">
    <div class="gear gear-a" aria-hidden="true"></div>
    <div class="gear gear-b" aria-hidden="true"></div>

    <div class="center">
      <h1 class="end">END</h1>
      <p class="sub">{{ node.text || '第一章　〈金色之下〉　完' }}</p>
      <transition name="fade">
        <button v-if="showButton" class="back" @click.stop="game.backToTitle()">回到標題</button>
      </transition>
    </div>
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

@keyframes spin {
  to { transform: rotate(360deg); }
}
@keyframes fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
</style>
