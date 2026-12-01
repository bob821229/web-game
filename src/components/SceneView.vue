<script setup>
// 場景容器：背景層 → 立繪層 → UI 層（對話框、按鈕等由 slot 傳入）
// bg／char 可填素材名稱（查 src/data/assets.json）或直接填路徑
import AssetImage from './AssetImage.vue'

defineProps({
  bg: { type: String, default: '' },     // 例：'office' 或 'bg/office.jpg'
  char: { type: String, default: '' },   // 例：'char_alex' 或 'char/alex.png'
  screen: { type: String, default: '' }, // 整張畫面圖，例：'01'
})
</script>

<template>
  <div class="scene">
    <!-- 背景層 -->
    <div class="layer bg-layer">
      <AssetImage v-if="bg" :src="bg" kind="bg" />
    </div>

    <!-- 立繪層 -->
    <div class="layer char-layer">
      <transition name="fade">
        <div v-if="char" :key="char" class="char-slot">
          <AssetImage :src="char" kind="char" />
        </div>
      </transition>
    </div>

    <!-- 整張畫面層：蓋住背景與立繪 -->
    <div v-if="screen" class="layer screen-layer">
      <AssetImage :src="screen" kind="bg" />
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

.bg-layer {
  object-fit: cover;
}

.char-layer,
.screen-layer {
  pointer-events: none;
}
.screen-layer {
  object-fit: contain;
  background: #000;
}
.char-slot {
  position: absolute;
  right: 6%;
  bottom: 0;
  height: 96%;
  aspect-ratio: 1 / 1.41;
  object-fit: contain;
  object-position: bottom;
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
