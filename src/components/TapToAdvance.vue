<script setup>
// 整張畫面圖模式的點擊層：點擊畫面或按空白鍵／Enter 推進下一句
import { onMounted, onBeforeUnmount } from 'vue'

const emit = defineEmits(['advance'])

function onKey(e) {
  if (e.repeat) return
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault()
    emit('advance')
  }
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="tap-layer" @click="emit('advance')">
    <span class="next-mark" aria-hidden="true">▼</span>
  </div>
</template>

<style scoped>
.tap-layer {
  position: absolute;
  inset: 0;
  cursor: pointer;
}
.next-mark {
  position: absolute;
  right: 72px;
  bottom: 120px;
  color: #f3c9ff;
  font-size: 26px;
  animation: blink 1s ease-in-out infinite;
}
@keyframes blink {
  0%, 100% { opacity: 0.2; transform: translateY(0); }
  50% { opacity: 1; transform: translateY(4px); }
}
</style>
