<script setup>
// 對話框：黑底名牌＋半透明深紫文字框、打字機效果
// 點擊：打字中 → 立即顯示整句；已顯示完 → 推進下一句
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'

const props = defineProps({
  type: { type: String, default: 'dialogue' }, // 'dialogue' | 'narration'
  name: { type: String, default: '' },
  text: { type: String, default: '' },
  nodeKey: { type: String, default: '' }, // 節點改變時重新開始打字
  speed: { type: Number, default: 35 },   // 每個字的毫秒數
})
const emit = defineEmits(['advance'])

// 台詞以 \n 分行；dialogue 每行加上「」
const lines = computed(() => {
  const raw = props.text.split('\n').filter((l) => l.length)
  return props.type === 'dialogue' ? raw.map((l) => `「${l}」`) : raw
})
const totalChars = computed(() => lines.value.reduce((n, l) => n + [...l].length, 0))

const shown = ref(0)
const typing = computed(() => shown.value < totalChars.value)
let timer = null

// 依目前已顯示字數切出每一行要顯示的部分
const visibleLines = computed(() => {
  let remain = shown.value
  return lines.value.map((line) => {
    const chars = [...line]
    const n = Math.min(chars.length, Math.max(0, remain))
    remain -= chars.length
    return { part: chars.slice(0, n).join(''), rest: chars.slice(n).join('') }
  })
})

function stopTimer() {
  if (timer) clearInterval(timer)
  timer = null
}

function startTyping() {
  stopTimer()
  shown.value = 0
  timer = setInterval(() => {
    shown.value++
    if (!typing.value) stopTimer()
  }, props.speed)
}

function onClick() {
  if (typing.value) {
    stopTimer()
    shown.value = totalChars.value
  } else {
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

watch(() => [props.nodeKey, props.text], startTyping)
onMounted(() => {
  startTyping()
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  stopTimer()
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div class="click-layer" @click="onClick">
    <div class="dialogue" :class="type">
      <div v-if="type === 'dialogue' && name" class="nameplate">{{ name }}</div>
      <div class="textbox">
        <p v-for="(l, i) in visibleLines" :key="i" class="line">
          <span>{{ l.part }}</span><span class="ghost">{{ l.rest }}</span>
        </p>
        <span v-if="!typing" class="next-mark">▼</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.click-layer {
  position: absolute;
  inset: 0;
  cursor: pointer;
}

.dialogue {
  position: absolute;
  left: 64px;
  right: 64px;
  bottom: 36px;
}

/* 名牌：黑底白字，下方加一條細黑邊呈現 LINE 示意圖的階梯造型 */
.nameplate {
  position: relative;
  display: inline-block;
  min-width: 200px;
  margin-left: 24px;
  padding: 10px 36px;
  background: #000;
  color: #fff;
  font-size: 26px;
  font-weight: bold;
  letter-spacing: 0.15em;
  text-align: center;
}
.nameplate::after {
  content: '';
  position: absolute;
  left: -24px;
  right: -24px;
  bottom: -10px;
  height: 10px;
  background: #000;
}

.textbox {
  position: relative;
  min-height: 200px;
  padding: 36px 48px 40px;
  background: rgba(58, 32, 62, 0.78);
  color: #fff;
  font-size: 30px;
  line-height: 1.7;
  letter-spacing: 0.04em;
}

.line {
  margin: 0;
  white-space: pre-wrap;
}

/* 尚未打出的字先佔位（透明），避免文字換行跳動 */
.ghost {
  visibility: hidden;
}

/* 旁白：沒有名牌，字色較淡 */
.narration .textbox {
  color: #e6d8ea;
  font-size: 28px;
}

.next-mark {
  position: absolute;
  right: 32px;
  bottom: 16px;
  font-size: 22px;
  color: #f3c9ff;
  animation: blink 1s ease-in-out infinite;
}

@keyframes blink {
  0%, 100% { opacity: 1; transform: translateY(0); }
  50% { opacity: 0.3; transform: translateY(4px); }
}
</style>
