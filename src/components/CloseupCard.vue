<script setup>
// 道具特寫卡：畫面變暗，中央顯示道具圖（選填）與內容文字，點擊或空白鍵繼續
// 節點寫法：{ "type": "closeup", "title": "文件", "image": "素材名稱（選填）", "lines": ["…", "…"] }
// 沒有圖時以紙張樣式排版文字
// "size": "large"：大圖（例：結尾的信封，背面手寫字要看得清楚）
import { onMounted, onBeforeUnmount } from 'vue'
import AssetImage from './AssetImage.vue'
import { resolveAsset } from '../engine/assets.js'

const props = defineProps({ node: { type: Object, required: true } })
const emit = defineEmits(['advance'])

const hasImage = () => props.node.image && !resolveAsset(props.node.image).missing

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
  <div class="closeup" @click="emit('advance')">
    <div class="card" :class="[hasImage() ? 'photo' : 'paper', { large: node.size === 'large' }]">
      <div v-if="hasImage()" class="image"><AssetImage :src="node.image" kind="item" /></div>
      <h3 v-if="node.title">{{ node.title }}</h3>
      <p v-for="(line, i) in node.lines ?? []" :key="i">{{ line }}</p>
    </div>
    <span class="next-mark" aria-hidden="true">▼</span>
  </div>
</template>

<style scoped>
.closeup {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.72);
  cursor: pointer;
  animation: fade-in 0.35s ease-out;
}
.card {
  min-width: 560px;
  max-width: 900px;
  padding: 36px 56px;
  border: 2px solid #f0d78c;
  background: rgba(24, 12, 32, 0.95);
  color: #fff;
  text-align: center;
  animation: pop 0.35s ease-out;
}
/* 有道具圖時：與「獲得道具」提示（ClueToast.vue）同樣式：半透明灰藍底、淡黃細框＋柔光、白字（道具圖皆為去背，見 scripts/build-assets.mjs 的 SPRITES、WHITE_BG） */
.card.photo {
  border: 1.5px solid rgba(246, 234, 178, 0.9);
  background: rgba(82, 84, 105, 0.62);
  backdrop-filter: blur(6px);
  box-shadow: 0 0 28px 6px rgba(255, 238, 170, 0.35);
  color: #fff;
}
/* 字體與「獲得道具」提示相同：細明體、字距拉開 */
.card.photo {
  font-family: 'Noto Serif TC', 'Songti TC', 'PMingLiU', 'MingLiU', serif;
}
.card.photo h3 {
  font-weight: 400;
  letter-spacing: 0.35em;
}
.card.photo p {
  letter-spacing: 0.12em;
}
.card.photo .image :deep(img) {
  filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.35));
}
/* 沒有道具圖時：泛黃紙張樣式 */
.card.paper {
  border: none;
  background: linear-gradient(170deg, #f4ead2, #e3d3ad);
  color: #3a2a1a;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.6), inset 0 0 60px rgba(120, 90, 40, 0.25);
  transform: rotate(-1.5deg);
  text-align: left;
}
/* 大圖：圖片放大，卡片外框貼近圖片 */
.card.large {
  max-width: none;
  padding: 24px 32px;
}
.card.large .image {
  height: 600px;
}
.card.large p:last-child {
  margin-bottom: 0;
}
.image {
  height: 360px;
  margin-bottom: 20px;
  object-fit: contain;
}
h3 {
  margin: 0 0 20px;
  padding-bottom: 12px;
  border-bottom: 2px solid currentColor;
  font-size: 36px;
  letter-spacing: 0.2em;
}
p {
  margin: 0 0 14px;
  font-size: 32px;
  line-height: 1.5;
  letter-spacing: 0.06em;
}
.next-mark {
  position: absolute;
  right: 56px;
  bottom: 48px;
  color: #f3c9ff;
  font-size: 24px;
  animation: blink 1s ease-in-out infinite;
}
@keyframes fade-in {
  from { opacity: 0; }
}
@keyframes pop {
  from { opacity: 0; transform: scale(0.9); }
}
@keyframes blink {
  0%, 100% { opacity: 0.2; }
  50% { opacity: 1; }
}
</style>
