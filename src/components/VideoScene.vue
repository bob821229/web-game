<script setup>
// 動畫影片節點（"type": "video", "video": "a-1"）：全畫面播放一次，播完自動進下一個節點
// 影片：npm run video 產生的 public/assets/video/<名稱>.mp4（無聲，音效由節點的 sfx 另外播放）
// 操作：播放中點擊不會跳過（避免誤觸，要略過請用右上角「跳過」）；出現「▼」後點擊（或空白鍵／Enter）→ 下一個節點
// 影片載入失敗時直接顯示「▼」，點擊可繼續，不會卡住劇情
// cues：播到指定秒數時播放音效，例：[{ "at": 1.45, "sfx": { "name": "齒輪機器運轉聲", "maxSec": 4 } }]
//       sfx 寫法與節點的 sfx 相同
//       也可切換背景音樂：{ "at": 3.14, "bgm": "", "bgmFade": 0.15 }（寫法同節點的 bgm／bgmFade）；
//       影片提早結束（載入失敗等）時，還沒播到的 bgm 仍會套用；按「跳過」時由 game.skipSegment 套用
// autoNext：預設 true；設 false 時改為播完停在最後一格、出現「▼」等玩家點擊（例：d-1 停在合格章）
// loop：true 時影片不斷循環，一開始就顯示「▼」，點擊直接進下一個節點（例：新聞快訊逐則點擊）
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { assetUrl } from '../engine/assets.js'
import { playSfx } from '../engine/audio.js'
import { useGameStore } from '../stores/game.js'

const props = defineProps({ node: { type: Object, required: true } })
const emit = defineEmits(['advance'])
const game = useGameStore()

const el = ref(null)
const loop = !!props.node.loop
const ended = ref(loop) // 循環影片沒有「播完」，一開始就可以點擊往下
const autoNext = !loop && props.node.autoNext !== false
const src = assetUrl(`video/${props.node.video}.mp4`)

// 依影片目前時間播放 cues 裡的音效（用 requestAnimationFrame 追時間，比 timeupdate 準）
const cues = [...(props.node.cues ?? [])].sort((a, b) => a.at - b.at)
let cueIndex = 0
let raf = 0
function watchCues() {
  const v = el.value
  while (v && cueIndex < cues.length && v.currentTime >= cues[cueIndex].at) {
    const cue = cues[cueIndex++]
    game.applyAudio(cue)
    if (!cue.sfx) continue
    const { name, maxSec } = typeof cue.sfx === 'string' ? { name: cue.sfx } : cue.sfx
    playSfx(name, { maxSec })
  }
  if (cueIndex < cues.length && !ended.value) raf = requestAnimationFrame(watchCues)
}

function finish() {
  ended.value = true
  cancelAnimationFrame(raf)
  // 還沒播到的音樂切換仍要套用（音效則不補播）
  for (; cueIndex < cues.length; cueIndex++) game.applyAudio(cues[cueIndex])
}
// 自然播完時，autoNext 節點自動往下
function onEnded() {
  finish()
  if (autoNext) emit('advance')
}

// 播放中點擊不動作（避免誤觸跳過動畫）；出現「▼」後才往下
function onTap() {
  if (ended.value) emit('advance')
}

function onKey(e) {
  if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return
  e.preventDefault()
  onTap()
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  // 部分瀏覽器（省電模式等）擋自動播放：play() 失敗就當作已播完，玩家點擊即可繼續
  if (loop) return el.value?.play()?.catch(() => {})
  el.value?.play()?.then(() => { if (cues.length) raf = requestAnimationFrame(watchCues) }).catch(() => finish())
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  cancelAnimationFrame(raf)
})
</script>

<template>
  <div class="video-scene" @click="onTap">
    <video
      ref="el"
      :src="src"
      :loop="loop"
      muted
      playsinline
      webkit-playsinline
      preload="auto"
      disablepictureinpicture
      @ended="onEnded"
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
