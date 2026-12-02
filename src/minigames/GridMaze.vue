<script setup>
// 小遊戲②⑥：格子迷宮（可重用，地圖與外觀由劇情 JSON 決定）
// 操作：螢幕方向鍵、手機滑動、鍵盤方向鍵／WASD；撞牆不會穿過；沒有失敗條件
// params：
//   map：字串陣列，# 牆、. 路、S 起點、E 終點（每列長度相同）
//   title：標題（例：「追蹤送油工的馬車」）
//   hint：說明文字
//   goalLabel：終點標示文字（例：「商會」）
//   doneText：抵達終點時顯示的文字
//   theme：street（城市街道，預設）｜factory（工廠地下）
//   avatar：玩家角色的素材名稱（例："1" 艾力克斯走動小人）；沒填時以「偵」字圓形標記代替
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import AssetImage from '../components/AssetImage.vue'

const props = defineProps({ params: { type: Object, default: () => ({}) } })
const emit = defineEmits(['finish'])

const MAZE_W = 860 // 迷宮可用區域（設計解析度 px）
const MAZE_H = 680

const grid = computed(() => (props.params.map ?? []).map((row) => [...row]))
const rows = computed(() => grid.value.length)
const cols = computed(() => grid.value[0]?.length ?? 0)
const cell = computed(() => Math.floor(Math.min(MAZE_W / (cols.value || 1), MAZE_H / (rows.value || 1))))

function find(ch) {
  for (let r = 0; r < rows.value; r++) {
    const c = grid.value[r].indexOf(ch)
    if (c >= 0) return { r, c }
  }
  return { r: 0, c: 0 }
}

const pos = ref(find('S'))
const goal = computed(() => find('E'))
const visited = ref(new Set([`${pos.value.r},${pos.value.c}`]))
const bump = ref(0)        // 撞牆時 +1，觸發晃動動畫
const facing = ref('right')
const done = ref(false)
let finishTimer = null

const isWall = (r, c) => r < 0 || c < 0 || r >= rows.value || c >= cols.value || grid.value[r][c] === '#'

const DIRS = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] }

function move(dir) {
  if (done.value) return
  const [dr, dc] = DIRS[dir]
  const nr = pos.value.r + dr
  const nc = pos.value.c + dc
  if (dir === 'left' || dir === 'right') facing.value = dir
  if (isWall(nr, nc)) {
    bump.value++
    return
  }
  pos.value = { r: nr, c: nc }
  visited.value.add(`${nr},${nc}`)
  if (nr === goal.value.r && nc === goal.value.c) {
    done.value = true
    finishTimer = setTimeout(() => emit('finish', true), 1400)
  }
}

// 鍵盤：方向鍵／WASD
const KEYMAP = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right',
}
function onKey(e) {
  const dir = KEYMAP[e.key]
  if (!dir) return
  e.preventDefault()
  move(dir)
}

// 手機滑動：在迷宮區域滑動超過 30px 判定方向
let touchStart = null
function onTouchStart(e) {
  const t = e.touches[0]
  touchStart = { x: t.clientX, y: t.clientY }
}
function onTouchEnd(e) {
  if (!touchStart) return
  const t = e.changedTouches[0]
  const dx = t.clientX - touchStart.x
  const dy = t.clientY - touchStart.y
  touchStart = null
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return
  move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
}

// 螢幕方向鍵：按住可連續移動
let holdTimer = null
function pressStart(dir) {
  move(dir)
  clearInterval(holdTimer)
  holdTimer = setInterval(() => move(dir), 180)
}
function pressEnd() {
  clearInterval(holdTimer)
  holdTimer = null
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  clearInterval(holdTimer)
  clearTimeout(finishTimer)
})

const boardStyle = computed(() => ({
  width: `${cols.value * cell.value}px`,
  height: `${rows.value * cell.value}px`,
  gridTemplateColumns: `repeat(${cols.value}, ${cell.value}px)`,
  gridTemplateRows: `repeat(${rows.value}, ${cell.value}px)`,
}))
const tokenStyle = (p) => ({
  width: `${cell.value}px`,
  height: `${cell.value}px`,
  transform: `translate(${p.c * cell.value}px, ${p.r * cell.value}px)`,
})
</script>

<template>
  <div class="maze" :class="`theme-${params.theme ?? 'street'}`" @click.stop>
    <header>
      <h2>{{ params.title ?? '迷宮' }}</h2>
      <p>{{ done ? (params.doneText ?? '抵達終點！') : (params.hint ?? '移動到終點') }}</p>
    </header>

    <div class="play-area">
      <div class="board-wrap" @touchstart.passive="onTouchStart" @touchend="onTouchEnd">
        <div class="board" :style="boardStyle">
          <template v-for="(row, r) in grid" :key="r">
            <div
              v-for="(ch, c) in row"
              :key="`${r}-${c}`"
              class="cell"
              :class="{ wall: ch === '#', path: ch !== '#', visited: visited.has(`${r},${c}`) }"
            />
          </template>

          <!-- 終點 -->
          <div class="token goal" :style="tokenStyle(goal)">
            <span>{{ params.goalLabel ?? '終點' }}</span>
          </div>

          <!-- 玩家 -->
          <div class="token player" :style="tokenStyle(pos)">
            <span v-if="params.avatar" :key="bump" class="sprite" :class="[facing, { bump: bump > 0 }]">
              <AssetImage :src="params.avatar" kind="char" />
            </span>
            <span v-else :key="bump" class="avatar" :class="[facing, { bump: bump > 0 }]">偵</span>
          </div>
        </div>
      </div>

      <!-- 螢幕方向鍵 -->
      <div class="dpad" @contextmenu.prevent>
        <button
          v-for="d in ['up', 'left', 'right', 'down']"
          :key="d"
          :class="d"
          :aria-label="{ up: '上', down: '下', left: '左', right: '右' }[d]"
          @pointerdown.prevent="pressStart(d)"
          @pointerup="pressEnd"
          @pointerleave="pressEnd"
          @pointercancel="pressEnd"
        >
          {{ { up: '▲', down: '▼', left: '◀', right: '▶' }[d] }}
        </button>
      </div>
    </div>

    <transition name="pop">
      <div v-if="done" class="done-banner">{{ params.doneText ?? '抵達終點！' }}</div>
    </transition>
  </div>
</template>

<style scoped>
.maze {
  --bg: #1d1029;
  --wall: #8a5aae;
  --wall-edge: #c9a0e8;
  --path: #150b1d;
  --visited: #2c1a3b;
  --accent: #f0d78c;
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: radial-gradient(ellipse at 40% 40%, #3a2046 0%, var(--bg) 70%);
  color: #fff;
  user-select: none;
  touch-action: none;
}
.maze.theme-factory {
  --bg: #121417;
  --wall: #6b6f76;
  --wall-edge: #b08a4a;
  --path: #121416;
  --visited: #2a2620;
  --accent: #ff9b3d;
  background: radial-gradient(ellipse at 40% 40%, #2a2c30 0%, var(--bg) 70%);
}

header {
  padding: 22px 40px 6px 112px; /* 左上角留給靜音按鈕 */
}
h2 {
  margin: 0;
  font-size: 34px;
  letter-spacing: 0.15em;
  color: var(--accent);
}
header p {
  margin: 6px 0 0;
  font-size: 24px;
  opacity: 0.85;
}

.play-area {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-around;
  padding: 0 30px 20px;
}
.board-wrap {
  padding: 8px;
  border: 3px solid var(--wall-edge);
  background: var(--wall);
  box-shadow: 0 0 30px rgba(0, 0, 0, 0.6);
}
.board {
  position: relative;
  display: grid;
}
.cell.wall {
  background: var(--wall);
  box-shadow: inset 0 -4px 0 rgba(0, 0, 0, 0.25), inset 0 2px 0 var(--wall-edge);
}
.cell.path {
  background: var(--path);
}
.cell.visited {
  background: var(--visited);
}

.token {
  position: absolute;
  left: 0;
  top: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.14s ease-out;
}
.goal span {
  padding: 4px 6px;
  border: 2px solid var(--accent);
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.55);
  color: var(--accent);
  font-size: 18px;
  font-weight: bold;
  animation: goal-pulse 1.4s ease-in-out infinite;
}
.avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 78%;
  height: 78%;
  border: 3px solid #fff;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #7fe0d6, #2a8f88);
  color: #fff;
  font-size: 24px;
  font-weight: bold;
  box-shadow: 0 0 14px rgba(127, 224, 214, 0.8);
}
/* 走動小人：比格子高一些，腳底對齊格子下緣；面向左時左右翻轉 */
.sprite {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  width: 100%;
  height: 150%;
  margin-top: -50%;
  filter: drop-shadow(0 0 8px rgba(255, 155, 61, 0.7));
}
.sprite :deep(img) {
  width: auto;
  height: 100%;
  object-fit: contain;
}
.sprite.left :deep(img) {
  transform: scaleX(-1);
}
.sprite.bump {
  animation: bump 0.25s ease-in-out;
}
.avatar.bump {
  animation: bump 0.25s ease-in-out;
}

.dpad {
  display: grid;
  grid-template-areas:
    '. up .'
    'left . right'
    '. down .';
  grid-template-columns: repeat(3, 104px);
  grid-template-rows: repeat(3, 104px);
  gap: 6px;
}
.dpad button {
  border: 2px solid rgba(217, 166, 255, 0.6);
  border-radius: 18px;
  background: rgba(58, 32, 62, 0.85);
  color: #fff;
  font-size: 38px;
  cursor: pointer;
  touch-action: none;
}
.dpad button:active {
  background: rgba(140, 80, 170, 0.95);
  transform: scale(0.95);
}
.dpad .up { grid-area: up; }
.dpad .down { grid-area: down; }
.dpad .left { grid-area: left; }
.dpad .right { grid-area: right; }

.done-banner {
  position: absolute;
  left: 50%;
  top: 45%;
  padding: 20px 60px;
  transform: translate(-50%, -50%);
  border: 3px solid var(--accent);
  background: rgba(0, 0, 0, 0.85);
  color: var(--accent);
  font-size: 44px;
  font-weight: bold;
  letter-spacing: 0.15em;
}

.pop-enter-active {
  transition: opacity 0.3s ease, transform 0.3s ease;
}
.pop-enter-from {
  opacity: 0;
  transform: translate(-50%, -50%) scale(0.8);
}

@keyframes bump {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-5px); }
  75% { transform: translateX(5px); }
}
@keyframes goal-pulse {
  0%, 100% { box-shadow: 0 0 4px rgba(240, 215, 140, 0.4); }
  50% { box-shadow: 0 0 16px rgba(240, 215, 140, 0.9); }
}
</style>
