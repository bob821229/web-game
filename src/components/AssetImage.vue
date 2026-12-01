<script setup>
// 素材圖片：依素材名稱或路徑顯示圖片；
// 素材尚未製作、對照表沒有、或檔案載入失敗時，改顯示「缺圖」佔位框，遊戲照常進行
import { computed, ref, watch } from 'vue'
import { resolveAsset, SHOW_ASSET_LABEL } from '../engine/assets.js'

const props = defineProps({
  src: { type: String, default: '' },    // 素材名稱（例：'office'）或路徑（例：'bg/office.jpg'）
  kind: { type: String, default: 'bg' }, // bg｜char｜item，決定佔位框外觀
})

const asset = computed(() => resolveAsset(props.src))
const loadFailed = ref(false)
watch(() => props.src, () => { loadFailed.value = false })

const showPlaceholder = computed(() => asset.value.missing || loadFailed.value)

function onError() {
  loadFailed.value = true
  console.warn(`[素材] 載入失敗：「${asset.value.name}」→ ${asset.value.url}`)
}
</script>

<template>
  <div v-if="showPlaceholder" class="missing" :class="kind">
    <span v-if="SHOW_ASSET_LABEL" class="label">缺圖：{{ asset.name }}</span>
  </div>
  <img v-else :src="asset.url" alt="" draggable="false" @error="onError" />
</template>

<style scoped>
img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: inherit;
}

.missing {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
}
.missing.bg {
  align-items: flex-start;
  justify-content: flex-start;
  padding: 56px 12px; /* 標籤放左上角，避免和立繪、對話框重疊 */
  background: linear-gradient(135deg, #1d1226, #2b1a38);
}
.missing.char {
  border: 3px dashed rgba(217, 166, 255, 0.6);
  border-radius: 12px;
  background: rgba(40, 20, 50, 0.5);
}
.missing.item {
  border: 2px dashed rgba(255, 255, 255, 0.5);
  background: rgba(0, 0, 0, 0.4);
}

.label {
  padding: 6px 14px;
  background: rgba(0, 0, 0, 0.6);
  color: #ffb3b3;
  font-size: 22px;
  font-family: monospace;
}
</style>
