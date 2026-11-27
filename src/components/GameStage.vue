<script setup>
// 遊戲舞台：以 1280×720 設計尺寸排版，依視窗等比縮放置中，四周補黑邊
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { STAGE_WIDTH, STAGE_HEIGHT } from '../engine/assets.js'

const scale = ref(1)

function updateScale() {
  const vv = window.visualViewport
  const w = vv ? vv.width : window.innerWidth
  const h = vv ? vv.height : window.innerHeight
  scale.value = Math.min(w / STAGE_WIDTH, h / STAGE_HEIGHT)
}

onMounted(() => {
  updateScale()
  window.addEventListener('resize', updateScale)
  window.addEventListener('orientationchange', updateScale)
  window.visualViewport?.addEventListener('resize', updateScale)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateScale)
  window.removeEventListener('orientationchange', updateScale)
  window.visualViewport?.removeEventListener('resize', updateScale)
})
</script>

<template>
  <div class="viewport">
    <div
      class="stage"
      :style="{
        width: STAGE_WIDTH + 'px',
        height: STAGE_HEIGHT + 'px',
        transform: `translate(-50%, -50%) scale(${scale})`,
      }"
    >
      <slot />
    </div>

    <!-- 手機直向時提示轉為橫向 -->
    <div class="rotate-hint">
      <div class="phone-icon" aria-hidden="true"></div>
      <p>請將手機轉為橫向</p>
      <p class="sub">本遊戲以橫向畫面遊玩</p>
    </div>
  </div>
</template>

<style scoped>
.viewport {
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: #000;
  touch-action: manipulation;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

.stage {
  position: absolute;
  left: 50%;
  top: 50%;
  transform-origin: center center;
  overflow: hidden;
  background: #111;
}

.rotate-hint {
  display: none;
}

/* 觸控裝置直向：蓋上轉向提示 */
@media (orientation: portrait) and (pointer: coarse) {
  .rotate-hint {
    position: absolute;
    inset: 0;
    z-index: 100;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    background: #0b0610;
    color: #fff;
    text-align: center;
    font-size: 1.25rem;
  }
  .rotate-hint p {
    margin: 0;
  }
  .rotate-hint .sub {
    font-size: 0.9rem;
    opacity: 0.6;
  }
  .phone-icon {
    width: 48px;
    height: 80px;
    margin-bottom: 1.5rem;
    border: 4px solid #d9a6ff;
    border-radius: 8px;
    animation: rotate-phone 2s ease-in-out infinite;
  }
}

@keyframes rotate-phone {
  0%, 20% { transform: rotate(0deg); }
  50%, 80% { transform: rotate(-90deg); }
  100% { transform: rotate(0deg); }
}
</style>
