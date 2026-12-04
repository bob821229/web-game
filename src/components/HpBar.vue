<script setup>
// 血條（Boss 戰用；左上角色、右上 Boss 共用，樣式完全一致）
// 底圖來自素材「大決戰血條1」：npm run assets 產生 boss/血條框（空槽）與 boss/血條滿（去掉文字）
// 綠色填充依 hp / max 裁切；「HP/數字」與名字用文字疊上，位置依原圖量測換算（原圖 bbox 2595×706）
import { computed } from 'vue'
import AssetImage from './AssetImage.vue'

const props = defineProps({
  name: { type: String, default: '' },
  hp: { type: Number, required: true },
  max: { type: Number, required: true },
  width: { type: Number, default: 440 }, // 顯示寬度（px），高度依原圖比例
})

const RATIO = 706 / 2595
const FILL_LEFT = 1.773 // 填充區左緣（%）
const FILL_WIDTH = 96.8 // 填充區寬度（%）

const height = computed(() => props.width * RATIO)
const pct = computed(() => Math.max(0, Math.min(1, props.hp / props.max)))
// 只保留填充區左邊 pct 的部分（外框、帽子區塊由下層空框提供）
const fillClip = computed(() => {
  const right = 100 - (FILL_LEFT + FILL_WIDTH * pct.value)
  return { clipPath: `inset(0 ${right}% 0 0)` }
})
</script>

<template>
  <div class="hpbar" :style="{ width: `${width}px`, height: `${height}px`, fontSize: `${height}px` }">
    <AssetImage class="layer" src="boss/血條框" kind="item" />
    <AssetImage class="layer fill" src="boss/血條滿" kind="item" :style="fillClip" />
    <span class="num">HP/{{ Math.max(0, hp) }}</span>
    <span v-if="name" class="name">{{ name }}</span>
  </div>
</template>

<style scoped>
.hpbar {
  position: relative;
  pointer-events: none;
}
.layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.fill {
  transition: clip-path 0.35s ease-out;
}
/* 「HP/2000」：原圖文字左緣 29.2%、底線約在 61% 高度、字高約 14% */
.num {
  position: absolute;
  left: 29.2%;
  bottom: 38.6%;
  color: #6460d0;
  font: 500 0.2em/1 'Helvetica Neue', Helvetica, Arial, sans-serif;
  white-space: nowrap;
}
/* 名字：靠右、在血條外框上方（對位圖中 Marius 的位置） */
.name {
  position: absolute;
  right: 1.5%;
  bottom: 41%;
  color: #6ff3ff;
  font: italic 900 0.3em/1 'Arial Black', 'Helvetica Neue', sans-serif;
  text-shadow: 0.08em 0.08em 0 #3a50d8;
  white-space: nowrap;
}
</style>
