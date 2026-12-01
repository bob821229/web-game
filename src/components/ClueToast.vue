<script setup>
// 取得線索／道具提示：畫面上方淡入「獲得道具：○○」，數秒後自動消失，不擋點擊
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import AssetImage from './AssetImage.vue'
import { getClue, KIND_LABEL } from '../engine/clues.js'
import { useGameStore } from '../stores/game.js'

const SHOW_MS = 1800 // 提示顯示時間（毫秒），使用者 12/01 要求縮短（原 2800）

const game = useGameStore()
const visible = ref(false)
const clue = computed(() => (game.lastClue ? getClue(game.lastClue) : null))
let timer = null

// clueSeq 每取得一次就 +1，同一個道具重複取得也會再提示
watch(
  () => game.clueSeq,
  (n) => {
    if (!n) return
    visible.value = true
    clearTimeout(timer)
    timer = setTimeout(() => (visible.value = false), SHOW_MS)
  },
)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <transition name="toast">
    <div v-if="visible && clue" :key="game.clueSeq" class="toast">
      <div class="icon"><AssetImage :src="clue.icon" kind="item" /></div>
      <div class="text">
        <p class="label">獲得{{ KIND_LABEL[clue.kind] ?? '線索' }}</p>
        <p class="name">{{ clue.name }}</p>
      </div>
    </div>
  </transition>
</template>

<style scoped>
/* 依「彈窗樣式參考.jpg」：半透明灰藍底、淡黃細框＋柔光、圖示無框、細明體字距拉開 */
.toast {
  position: absolute;
  top: 56px;
  left: 50%;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 34px;
  min-width: 600px;
  padding: 20px 64px 20px 40px;
  transform: translateX(-50%);
  border: 1.5px solid rgba(246, 234, 178, 0.9);
  background: rgba(82, 84, 105, 0.62);
  backdrop-filter: blur(6px);
  box-shadow: 0 0 28px 6px rgba(255, 238, 170, 0.35);
  color: #fff;
  font-family: 'Noto Serif TC', 'Songti TC', 'PMingLiU', 'MingLiU', serif;
  pointer-events: none;
}
.icon {
  width: 110px;
  height: 110px;
  flex: none;
  object-fit: contain;
  filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.35));
}
.label {
  margin: 0 0 8px;
  color: rgba(255, 255, 255, 0.88);
  font-size: 24px;
  letter-spacing: 0.12em;
}
.name {
  margin: 0;
  color: #fff;
  font-size: 42px;
  font-weight: 400;
  letter-spacing: 0.35em;
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.4s ease, transform 0.4s ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, -16px);
}
</style>
