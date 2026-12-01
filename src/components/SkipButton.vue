<script setup>
// 跳過按鈕：只在黑屏字幕／動畫段落顯示，進入段落約 1 秒後才出現（避免連點誤觸）
// 一按整段跳過，直接到下一段對話；同一段內換字幕卡時按鈕持續顯示
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { useGameStore } from '../stores/game.js'

const SHOW_DELAY = 1000

const game = useGameStore()
const inSegment = computed(() => !game.error && game.node?.type === 'caption')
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
  top: 16px;
  right: 16px;
  z-index: 15;
  padding: 10px 24px;
  border: 2px solid rgba(255, 255, 255, 0.45);
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  font-size: 22px;
  letter-spacing: 0.15em;
  cursor: pointer;
}
.skip:hover {
  border-color: #d9a6ff;
  background: rgba(80, 40, 100, 0.85);
}
.skip span {
  margin-left: 6px;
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
