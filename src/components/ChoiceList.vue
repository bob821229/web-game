<script setup>
// 選項：兩種呈現方式（由劇情 JSON 決定）
// 1. 一般選項：畫面變暗，中間顯示大按鈕（手機好點）；選過的選項標示「已問過」，仍可再選
//    { "type": "choice", "screen": "20", "prompt": "要怎麼問小販？",
//      "options": [{ "text": "…", "next": "a2_23", "flag": "market_A" }] }
// 2. 圖上已畫好按鈕（例如 AGAIN）：tapAnywhere 為 true 時點畫面任一處即選第一個選項，
//    area 標出圖上按鈕位置（百分比），顯示光暈提示
//    { "type": "choice", "screen": "23", "tapAnywhere": true,
//      "area": { "x": 78, "y": 87.7, "w": 13.6, "h": 4.3 }, "options": [{ "text": "再選一次", "next": "a2_22" }] }
import { computed, onMounted, onBeforeUnmount } from 'vue'
import { useGameStore } from '../stores/game.js'

const game = useGameStore()
const node = computed(() => game.node)
const options = computed(() => node.value?.options ?? [])
// 圖不存在時退回一般按鈕，避免玩家看不到可以點的東西
const tapMode = computed(() => node.value?.tapAnywhere && game.screenShown)

// 圖上按鈕模式：空白鍵／Enter 等同點擊，與其他畫面操作一致
function onKey(e) {
  if (e.repeat || !tapMode.value) return
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault()
    game.choose(options.value[0])
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

function areaStyle(a) {
  return { left: `${a.x}%`, top: `${a.y}%`, width: `${a.w}%`, height: `${a.h}%` }
}
</script>

<template>
  <!-- 圖上已畫好按鈕：點任一處 -->
  <div v-if="tapMode" class="tap-layer" @click="game.choose(options[0])">
    <span v-if="node.area" class="area-glow" :style="areaStyle(node.area)" aria-hidden="true"></span>
  </div>

  <!-- 一般選項 -->
  <div v-else class="choice-layer" @click.stop>
    <p v-if="node.prompt" class="prompt">{{ node.prompt }}</p>
    <ul class="options">
      <li v-for="(opt, i) in options" :key="i">
        <button :class="{ tried: opt.flag && game.flags[opt.flag] }" @click="game.choose(opt)">
          <span class="arrow" aria-hidden="true">▶</span>
          <span class="text">{{ opt.text }}</span>
          <span v-if="opt.flag && game.flags[opt.flag]" class="tag">已問過</span>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.tap-layer {
  position: absolute;
  inset: 0;
  cursor: pointer;
}
.area-glow {
  position: absolute;
  border-radius: 4px;
  pointer-events: none;
  animation: glow 1.2s ease-in-out infinite alternate;
}

.choice-layer {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 32px;
  background: rgba(10, 4, 16, 0.75);
}
.prompt {
  margin: 0;
  padding: 10px 40px;
  background: #000;
  color: #fff;
  font-size: 32px;
  font-weight: bold;
  letter-spacing: 0.15em;
}
.options {
  display: flex;
  flex-direction: column;
  gap: 22px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.options button {
  position: relative;
  width: 760px;
  min-height: 96px;
  padding: 16px 40px;
  border: 2px solid rgba(217, 166, 255, 0.7);
  background: rgba(58, 32, 62, 0.92);
  color: #fff;
  font-size: 32px;
  letter-spacing: 0.08em;
  cursor: pointer;
  transition: background 0.2s, transform 0.15s;
}
.options button:hover,
.options button:focus-visible {
  background: rgba(120, 60, 140, 0.95);
  transform: scale(1.02);
  outline: none;
}
.options button.tried {
  border-color: rgba(255, 255, 255, 0.25);
  background: rgba(40, 30, 45, 0.85);
  color: rgba(255, 255, 255, 0.6);
}
.arrow {
  margin-right: 14px;
  color: #f0d78c;
  font-size: 24px;
  vertical-align: 2px;
}
.options button.tried .arrow {
  color: rgba(240, 215, 140, 0.45);
}
.options button:hover .arrow {
  animation: nudge 0.6s ease-in-out infinite alternate;
}
@keyframes nudge {
  to { margin-right: 8px; margin-left: 6px; }
}
.tag {
  position: absolute;
  right: 20px;
  top: 50%;
  transform: translateY(-50%);
  padding: 2px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.15);
  font-size: 20px;
}

@keyframes glow {
  from { box-shadow: 0 0 6px 2px rgba(255, 255, 255, 0.4); }
  to { box-shadow: 0 0 22px 8px rgba(243, 201, 255, 0.95); }
}
</style>
