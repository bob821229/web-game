<script setup>
// 線索／道具欄：右上角按鈕開啟；左側清單、右側選中項目的大圖與說明
// 開啟時攔截空白鍵／Enter，避免在背景推進劇情；Esc 關閉
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import AssetImage from './AssetImage.vue'
import { getClue, KIND_LABEL } from '../engine/clues.js'
import { useGameStore } from '../stores/game.js'

const game = useGameStore()
const open = ref(false)
const selectedId = ref(null)

// 依取得順序倒序：最新取得的排在最上面
const items = computed(() => [...game.clues].reverse().map(getClue))
const selected = computed(() => items.value.find((c) => c.id === selectedId.value) ?? items.value[0] ?? null)

function show() {
  selectedId.value = game.lastClue
  open.value = true
}
function close() {
  open.value = false
}

function onKey(e) {
  if (e.key === 'Escape') close()
  // 擋下會推進劇情或操作小遊戲（迷宮方向鍵）的按鍵
  if ([' ', 'Enter', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D'].includes(e.key)) {
    e.preventDefault()
    e.stopImmediatePropagation()
  }
}
// 以 capture 階段註冊，比劇情元件的鍵盤監聽更早收到事件
watch(open, (v) => {
  if (v) window.addEventListener('keydown', onKey, true)
  else window.removeEventListener('keydown', onKey, true)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <button class="open-btn" :class="{ has: items.length }" @click.stop="show">
    線索／道具<span v-if="items.length" class="count">{{ items.length }}</span>
  </button>

  <transition name="fade">
    <div v-if="open" class="overlay" @click.stop="close">
      <div class="panel" @click.stop>
        <header>
          <h2>線索／道具</h2>
          <button class="close" @click="close">關閉 ✕</button>
        </header>

        <p v-if="!items.length" class="empty">目前還沒有取得任何線索或道具。</p>

        <div v-else class="body">
          <ul class="list">
            <li v-for="c in items" :key="c.id">
              <button :class="{ active: c.id === selected?.id }" @click="selectedId = c.id">
                <span class="thumb"><AssetImage :src="c.icon" kind="item" /></span>
                <span class="meta">
                  <span class="kind">{{ KIND_LABEL[c.kind] ?? '線索' }}</span>
                  <span class="name">{{ c.name }}</span>
                </span>
              </button>
            </li>
          </ul>

          <section v-if="selected" class="detail">
            <div class="big"><AssetImage :src="selected.icon" kind="item" /></div>
            <h3>{{ selected.name }}</h3>
            <p>{{ selected.desc }}</p>
          </section>
        </div>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.open-btn {
  position: absolute;
  top: 18px;
  right: 18px;
  z-index: 15;
  padding: 14px 30px;
  border: 2px solid rgba(255, 255, 255, 0.45);
  border-radius: 999px;
  background: rgba(82, 84, 105, 0.75);
  color: #fff;
  font-size: 28px;
  letter-spacing: 0.1em;
  cursor: pointer;
  touch-action: manipulation;
}
/* 看不見的感應範圍，手機較好點 */
.open-btn::before {
  content: '';
  position: absolute;
  inset: -20px -16px;
}
@media (hover: hover) {
  .open-btn:hover {
    border-color: #f0d78c;
    background: rgba(82, 84, 105, 0.95);
  }
}
.count {
  display: inline-block;
  min-width: 28px;
  margin-left: 10px;
  padding: 0 6px;
  border-radius: 14px;
  background: #f0d78c;
  color: #1a0d22;
  font-weight: bold;
  text-align: center;
}

.overlay {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.6);
}
.panel {
  width: 1080px;
  height: 720px;
  display: flex;
  flex-direction: column;
  border: 2px solid #d9a6ff;
  background: rgba(24, 12, 32, 0.96);
  color: #fff;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 28px;
  border-bottom: 1px solid rgba(217, 166, 255, 0.3);
}
h2 {
  margin: 0;
  font-size: 30px;
  letter-spacing: 0.2em;
}
.close {
  padding: 8px 18px;
  border: 1px solid rgba(255, 255, 255, 0.4);
  background: transparent;
  color: #fff;
  font-size: 22px;
  cursor: pointer;
}
.empty {
  margin: auto;
  font-size: 26px;
  opacity: 0.7;
}

.body {
  flex: 1;
  display: flex;
  min-height: 0;
}
.list {
  width: 380px;
  margin: 0;
  padding: 16px;
  overflow-y: auto;
  list-style: none;
  border-right: 1px solid rgba(217, 166, 255, 0.3);
}
.list button {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  margin-bottom: 10px;
  padding: 10px;
  border: 1px solid transparent;
  background: rgba(255, 255, 255, 0.05);
  color: #fff;
  text-align: left;
  cursor: pointer;
}
.list button.active {
  border-color: #f0d78c;
  background: rgba(240, 215, 140, 0.12);
}
.thumb {
  width: 72px;
  height: 72px;
  flex: none;
  overflow: hidden;
  border-radius: 4px;
  background: #000;
  object-fit: cover;
}
.meta {
  display: flex;
  flex-direction: column;
}
.kind {
  color: #d9a6ff;
  font-size: 18px;
}
.name {
  font-size: 24px;
}

.detail {
  flex: 1;
  padding: 28px 36px;
  overflow-y: auto;
}
.big {
  height: 380px;
  margin-bottom: 20px;
  background: #000;
  object-fit: contain;
}
h3 {
  margin: 0 0 12px;
  font-size: 32px;
  color: #f0d78c;
}
.detail p {
  margin: 0;
  font-size: 24px;
  line-height: 1.7;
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
