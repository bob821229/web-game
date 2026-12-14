<script setup>
// 動畫影片節點（"type": "video", "video": "a-1"）：全畫面播放一次，播完停在最後一格
// 影片：npm run video 產生的 public/assets/video/<名稱>.mp4（無聲，音效由節點的 sfx 另外播放）
// 操作：播放中點擊 → 直接跳到最後一格；播完後點擊（或空白鍵／Enter）→ 下一個節點
// 影片載入失敗時直接顯示「▼」，點擊可繼續，不會卡住劇情
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { assetUrl } from '../engine/assets.js'

const props = defineProps({ node: { type: Object, required: true } })
const emit = defineEmits(['advance'])

const el = ref(null)
const ended = ref(false)
const src = assetUrl(`video/${props.node.video}.mp4`)

function finish() {
  ended.value = true
}

// 跳到最後一格：duration 取得前先等 metadata
function jumpToEnd() {
  const v = el.value
  if (!v || !Number.isFinite(v.duration)) return finish()
  v.pause()
  v.currentTime = Math.max(0, v.duration - 0.01)
  finish()
}

function onTap() {
  if (ended.value) emit('advance')
  else jumpToEnd()
}

function onKey(e) {
  if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return
  e.preventDefault()
  onTap()
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  // 部分瀏覽器（省電模式等）擋自動播放：play() 失敗就當作已播完，玩家點擊即可繼續
  el.value?.play()?.catch(() => finish())
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="video-scene" @click="onTap">
    <video
      ref="el"
      :src="src"
      muted
      playsinline
      webkit-playsinline
      preload="auto"
      disablepictureinpicture
      @ended="finish"
      @error="finish"
    />
    <span v-if="ended" class="next-mark" aria-hidden="true">▼</span>
  </div>
</template>

<style scoped>
.video-scene {
  position: absolute;
  inset: 0;
  z-index: 5; /* 蓋住背景圖；跳過、靜音按鈕在更上層 */
  background: #000;
  cursor: pointer;
}
video {
  width: 100%;
  height: 100%;
  object-fit: contain; /* 比例與畫面不同時上下或左右留黑邊，不裁切 */
  pointer-events: none;
}
.next-mark {
  position: absolute;
  right: 40px;
  bottom: 32px;
  color: #f3c9ff;
  font-size: 26px;
  animation: blink 1s ease-in-out infinite;
}
@keyframes blink {
  0%, 100% { opacity: 0.2; transform: translateY(0); }
  50% { opacity: 1; transform: translateY(4px); }
}
</style>
