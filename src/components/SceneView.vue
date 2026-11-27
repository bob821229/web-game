<script setup>
// 場景容器：背景層 → 立繪層 → UI 層（對話框、按鈕等由 slot 傳入）
import { computed } from 'vue'
import { assetUrl } from '../engine/assets.js'

const props = defineProps({
  bg: { type: String, default: '' },     // 例：'bg/office.jpg'
  char: { type: String, default: '' },   // 例：'char/alex.png'
})

const bgUrl = computed(() => assetUrl(props.bg))
const charUrl = computed(() => assetUrl(props.char))
</script>

<template>
  <div class="scene">
    <!-- 背景層 -->
    <div class="layer bg-layer">
      <img v-if="bgUrl" :src="bgUrl" alt="" draggable="false" />
    </div>

    <!-- 立繪層 -->
    <div class="layer char-layer">
      <transition name="fade">
        <img v-if="charUrl" :key="charUrl" :src="charUrl" alt="" draggable="false" />
      </transition>
    </div>

    <!-- UI 層 -->
    <div class="layer ui-layer">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.scene {
  position: absolute;
  inset: 0;
}

.layer {
  position: absolute;
  inset: 0;
}

.bg-layer img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.char-layer {
  pointer-events: none;
}
.char-layer img {
  position: absolute;
  right: 6%;
  bottom: 0;
  height: 96%;
  object-fit: contain;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.25s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
