<script setup>
// 靜音按鈕：左上角圓形按鈕，切換所有背景音樂與音效；設定會記在瀏覽器，下次開啟仍維持
import { ref } from 'vue'
import { isMuted, setMuted, unlockAudio } from '../engine/audio.js'

const muted = ref(isMuted())

function toggle() {
  unlockAudio()
  muted.value = !muted.value
  setMuted(muted.value)
}
</script>

<template>
  <button class="mute" :aria-label="muted ? '開啟聲音' : '關閉聲音'" @click.stop="toggle">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      <template v-if="muted">
        <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </template>
      <template v-else>
        <path d="M16 9a4 4 0 0 1 0 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        <path d="M18.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </template>
    </svg>
  </button>
</template>

<style scoped>
/* 與「線索／道具」按鈕同樣式（灰藍底、白框），放在左上角 */
.mute {
  position: absolute;
  top: 18px;
  left: 18px;
  z-index: 15;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  padding: 0;
  border: 2px solid rgba(255, 255, 255, 0.45);
  border-radius: 50%;
  background: rgba(82, 84, 105, 0.75);
  color: #fff;
  cursor: pointer;
  touch-action: manipulation;
}
/* 看不見的感應範圍，手機較好點 */
.mute::before {
  content: '';
  position: absolute;
  inset: -16px;
}
svg {
  width: 40px;
  height: 40px;
}
@media (hover: hover) {
  .mute:hover {
    border-color: #f0d78c;
    background: rgba(82, 84, 105, 0.95);
  }
}
</style>
