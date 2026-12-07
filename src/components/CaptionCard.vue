<script setup>
// 黑屏字幕卡：劇本中的動畫段落先以黑底白字呈現，逐行淡入
// 點擊／空白鍵：字幕還在淡入 → 立即全部顯示；已全部顯示 → 推進下一張
// 節點欄位：heading（標題，例：「Scene 01｜奧利亞市・白天」）、lines[]（字幕）、
//           video（動畫影片素材名稱，有檔案時改播影片，播完自動前進；點擊可略過）、
//           duration（選填，全部顯示後幾毫秒自動前進）、
//           style（選填）："news" 報紙號外，每行為一則標題，一次只顯示一則、輪流替換；"big" 單行大字（例：信封上的 X）
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { resolveAsset } from '../engine/assets.js'

const props = defineProps({
  node: { type: Object, required: true },
  nodeKey: { type: String, default: '' },
})
const emit = defineEmits(['advance'])

const LINE_DELAY = 700 // 每行出現間隔（毫秒）
const NEWS_DELAY = 1500 // 新聞標題輪播間隔（毫秒）

const lines = computed(() => props.node.lines ?? (props.node.text ? props.node.text.split('\n') : []))
const video = computed(() => {
  const v = props.node.video ? resolveAsset(props.node.video) : null
  return v && !v.missing ? v.url : ''
})

const shown = ref(0) // 已顯示的行數
const allShown = computed(() => shown.value >= lines.value.length)
const isNews = computed(() => props.node.style === 'news')
// 新聞輪播一次只顯示最新一則；其他樣式逐行累加
const visibleLines = computed(() =>
  lines.value
    .map((text, i) => ({ text, i }))
    .slice(isNews.value ? Math.max(shown.value - 1, 0) : 0, shown.value),
)
let lineTimer = null
let autoTimer = null

function clearTimers() {
  clearInterval(lineTimer)
  clearTimeout(autoTimer)
  lineTimer = autoTimer = null
}

function scheduleAuto() {
  if (props.node.duration) autoTimer = setTimeout(() => emit('advance'), props.node.duration)
}

function start() {
  clearTimers()
  shown.value = 0
  if (video.value) return
  // 第一行稍等一下再出現，讓黑屏轉場有呼吸感
  shown.value = lines.value.length ? 1 : 0
  if (allShown.value) return scheduleAuto()
  lineTimer = setInterval(() => {
    shown.value++
    if (allShown.value) {
      clearInterval(lineTimer)
      scheduleAuto()
    }
  }, isNews.value ? NEWS_DELAY : LINE_DELAY)
}

function onClick() {
  if (!video.value && !allShown.value) {
    clearTimers()
    shown.value = lines.value.length
    scheduleAuto()
  } else {
    clearTimers()
    emit('advance')
  }
}

function onKey(e) {
  if (e.repeat) return
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault()
    onClick()
  }
}

watch(() => props.nodeKey, start)
onMounted(() => {
  start()
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  clearTimers()
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div class="caption-card" @click="onClick">
    <video
      v-if="video"
      :key="video"
      class="video"
      :src="video"
      autoplay
      muted
      playsinline
      @ended="emit('advance')"
    />

    <transition v-else name="card" mode="out-in" appear>
      <div :key="nodeKey" class="content" :class="node.style">
        <p v-if="node.heading" class="heading">{{ node.heading }}</p>
        <transition-group name="line" tag="div" class="lines">
          <p v-for="l in visibleLines" :key="l.i" class="line">{{ l.text }}</p>
        </transition-group>
      </div>
    </transition>

    <span v-if="video || allShown" class="next-mark" aria-hidden="true">▼</span>
  </div>
</template>

<style scoped>
.caption-card {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #000;
  color: #fff;
  cursor: pointer;
}

.video {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.content {
  max-width: 980px;
  padding: 0 60px;
  text-align: center;
}

.heading {
  margin: 0 0 40px;
  color: #d9a6ff;
  font-size: 30px;
  letter-spacing: 0.2em;
}

.lines {
  display: flex;
  flex-direction: column;
  gap: 22px;
}
.line {
  margin: 0;
  font-size: 34px;
  line-height: 1.6;
  letter-spacing: 0.08em;
  white-space: pre-wrap;
}

.next-mark {
  position: absolute;
  right: 56px;
  bottom: 48px;
  color: #f3c9ff;
  font-size: 24px;
  animation: blink 1s ease-in-out infinite;
}

/* 整張字幕卡淡入淡出 */
.card-enter-active,
.card-leave-active {
  transition: opacity 0.45s ease;
}
.card-enter-from,
.card-leave-to {
  opacity: 0;
}

/* 每行字幕淡入並微微上浮 */
.line-enter-active {
  transition: opacity 0.8s ease, transform 0.8s ease;
}
.line-enter-from {
  opacity: 0;
  transform: translateY(10px);
}

/* 新聞號外：泛黃報紙版面，標題一則一則替換 */
.news {
  width: 860px;
  padding: 44px 60px 56px;
  background: #efe4c8;
  color: #2a1d10;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.6);
  transform: rotate(-1.5deg);
}
.news .heading {
  margin-bottom: 28px;
  padding-bottom: 16px;
  border-bottom: 4px double #2a1d10;
  color: #2a1d10;
  font-size: 30px;
  font-weight: bold;
}
.news .lines {
  position: relative;
  display: block;
  height: 110px;
}
.news .line {
  position: absolute;
  inset: 0;
  font-size: 62px;
  font-weight: bold;
  line-height: 110px;
  letter-spacing: 0.12em;
}
.news .line-leave-active {
  transition: opacity 0.4s ease, transform 0.4s ease;
}
.news .line-leave-to {
  opacity: 0;
  transform: translateY(-14px);
}

/* 單行大字 */
.big .line {
  color: #f0d78c;
  font-size: 180px;
  font-family: Georgia, 'Times New Roman', serif;
  text-shadow: 0 0 30px rgba(240, 215, 140, 0.5);
}

@keyframes blink {
  0%, 100% { opacity: 0.2; transform: translateY(0); }
  50% { opacity: 1; transform: translateY(4px); }
}
</style>
