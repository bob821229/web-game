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
.toast {
  position: absolute;
  top: 56px;
  left: 50%;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 20px;
  min-width: 420px;
  padding: 16px 32px 16px 18px;
  transform: translateX(-50%);
  border: 2px solid #f0d78c;
  background: rgba(20, 10, 28, 0.9);
  box-shadow: 0 0 24px rgba(240, 215, 140, 0.35);
  pointer-events: none;
}
.icon {
  width: 88px;
  height: 88px;
  flex: none;
  overflow: hidden;
  border-radius: 6px;
  background: #000;
  object-fit: cover;
}
.label {
  margin: 0 0 4px;
  color: #f0d78c;
  font-size: 22px;
  letter-spacing: 0.2em;
}
.name {
  margin: 0;
  color: #fff;
  font-size: 32px;
  font-weight: bold;
  letter-spacing: 0.08em;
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
