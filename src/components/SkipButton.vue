<script setup>
// 跳過按鈕：只在黑屏字幕／動畫段落顯示，進入段落約 1 秒後才出現（避免連點誤觸）
// 一按整段跳過，直接到下一段對話；同一段內換字幕卡時按鈕持續顯示
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { useGameStore } from '../stores/game.js'

const SHOW_DELAY = 1000

const game = useGameStore()
const inSegment = computed(() => !game.error && ['caption', 'video'].includes(game.node?.type))
const visible = ref(false)
let timer = null

watch(
  inSegment,
  (v) => {
    clearTimeout(timer)
    visible.value = false
    if (v) timer = setTimeout(() => (visible.value = true), SHOW_DELAY)
  },
  { immediate: true },
)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <transition name="fade">
    <button v-if="inSegment && visible" class="skip" @click.stop="game.skipSegment()">
      跳過 <span aria-hidden="true">▶▶</span>
    </button>
  </transition>
</template>

<style scoped>
.skip {
  position: absolute;
  top: 18px;
  right: 18px;
  z-index: 15;
  padding: 16px 36px;
  border: 2px solid rgba(255, 255, 255, 0.5);
  border-radius: 999px;
  background: rgba(82, 84, 105, 0.75);
  color: #fff;
  font-size: 32px;
  letter-spacing: 0.15em;
  cursor: pointer;
  touch-action: manipulation;
}
/* 看不見的感應範圍：手機上畫面縮小後，點到按鈕附近也算 */
.skip::before {
  content: '';
  position: absolute;
  inset: -24px -18px;
}
/* 只有滑鼠裝置才有移入效果（避免 iPhone 需要點兩下） */
@media (hover: hover) {
  .skip:hover {
    border-color: #f0d78c;
    background: rgba(82, 84, 105, 0.95);
  }
}
.skip:active {
  transform: scale(0.96);
}
.skip span {
  margin-left: 8px;
  letter-spacing: -0.1em;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
