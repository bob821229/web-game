<script setup>
// 俯視角走動探索（商會辦公室等）：角色在地圖上移動，靠近「目前要調查的物件」時「調查」按鈕才會亮起
// 操作：螢幕方向鍵（按住連續移動）、鍵盤方向鍵／WASD；調查：按鈕、空白鍵、Enter、E
// 調查後會記住角色位置與已完成的物件，劇情演完再回到這個節點時接續（同一 sceneId 共用進度）
// params（寫在劇情 JSON）：
//   sceneId：進度存檔的名稱（例："office"）
//   map：地圖素材名稱（例："第二幕後"）
//   grid：字串陣列，# 不能走、. 可以走；每格對應地圖等分的一格
//   start：{ x, y } 入口位置（格子座標，可帶小數）
//   objects：依調查順序排列 [{ id, label, x, y, next, markDone }]，x／y 為格子座標，next 為調查後跳到的劇情節點；
//            markDone 為 false 時調查後不會自動完成（例如保險箱要密碼正確才算完成，由劇情的 scene 節點標記）
//            reveal：兩段式調查。第一次調查只把物件換成另一張圖層（例如櫃門打開），第二次調查才進入劇情
//                    { "src": "43-3(2)", "dy": -4.34 }：src 為與地圖同尺寸的圖層，dx／dy 為位移（格），用來對齊位置
//                    from：{ dx, dy } 出現時從這個位移滑到最終位置（例如書櫃被推開的動畫）
//                    cover：{ x, y, w, h }（格）在原位置畫出暗色階梯入口，蓋住底圖上原本的物件
//                    block：{ x, y, w, h }（格）開啟後這塊區域不能走（例如移開後的書櫃）
//                    box：{ x, y, w, h }（格）src 不是整張地圖大小時，指定圖層放在地圖上的位置與大小
//            idle：開啟前疊在地圖上的圖層（與地圖同尺寸，可帶 dx／dy），reveal 觸發後換成 reveal 圖層
//                  例：{ "src": "43-4(2)" } 書櫃上的雕像在入口開啟前比「讚」手勢
//   radius：可調查的距離（格），預設 2.2
//   title、hint：畫面上方的標題與說明
//   party：隊伍小人素材名稱，第一個是玩家控制的角色，其餘依序跟在後面（例：["1", "2", "3"]）；
//          沒填時以「偵」字圓形標記代替
//   spriteHeight：小人顯示高度（格），預設 1.8
//   startTrail：跟隨者一開始站的位置（由近到遠），沒填時排在入口左側
//   pickups：收集模式（例：吸塵器遊戲）。角色走過去碰到就收走，不用按按鈕
//            [{ id, src, box: { x, y, w, h } }]：src 為圖片名稱，box 為在地圖上的位置與大小（格）
//   pickupReach：碰到的判定距離（格），角色腳底離 box 邊緣多近就算碰到，預設 0.5
//   meter：收集進度圖（例：吸塵桶）["0 個時的圖", "1 個", …]，顯示在畫面右下角
//   pickupsNext：全部收集完後跳到的劇情節點
//   沒有 objects 時不顯示「調查」按鈕
// 網址加 ?debug 會顯示可走區域與物件位置，方便調整
import { computed, reactive, ref, onMounted, onBeforeUnmount } from 'vue'
import AssetImage from '../components/AssetImage.vue'
import { STAGE_WIDTH, STAGE_HEIGHT } from '../engine/assets.js'
import { useGameStore } from '../stores/game.js'

const props = defineProps({ params: { type: Object, default: () => ({}) } })
const emit = defineEmits(['finish'])

const SPEED = 4.2        // 每秒移動幾格
const SPACING = 1.2      // 隊伍成員之間的距離（格）
const TRAIL_STEP = 0.06  // 每移動多少格記錄一次足跡
const BODY = 0.3         // 角色碰撞半徑（格）
const DEBUG = new URLSearchParams(window.location.search).has('debug')

const game = useGameStore()
const grid = computed(() => props.params.grid ?? [])
const rows = computed(() => grid.value.length)
const cols = computed(() => grid.value[0]?.length ?? 0)
const cell = computed(() => Math.min(STAGE_WIDTH / (cols.value || 1), STAGE_HEIGHT / (rows.value || 1)))
const radius = computed(() => props.params.radius ?? 2.2)

// 同時按住的方向（鍵盤與螢幕方向鍵共用）
const held = reactive(new Set()) // reactive：方向盤可顯示按下中的方向

// 讀取先前的進度（位置、已調查的物件）
const saved = game.getScene(props.params.sceneId)
const start = props.params.start ?? { x: 1.5, y: 1.5 }
const pos = ref({ x: saved?.x ?? start.x, y: saved?.y ?? start.y })
const done = ref([...(saved?.done ?? [])])
const opened = ref([...(saved?.opened ?? [])]) // 已觸發 reveal（第一段調查）的物件
const facing = ref(saved?.facing ?? 'right')

// ── 隊伍跟隨：記錄隊長走過的足跡，隊員沿足跡落後固定距離 ──
const party = computed(() => props.params.party ?? [])
const spriteH = computed(() => props.params.spriteHeight ?? 1.8)
// 足跡：最新的在最前面
const trail = ref(
  saved?.trail ?? [
    { x: pos.value.x, y: pos.value.y },
    ...(props.params.startTrail ?? [
      { x: pos.value.x - SPACING, y: pos.value.y },
      { x: pos.value.x - SPACING * 2, y: pos.value.y },
    ]),
  ],
)
const memberFacing = ref(saved?.memberFacing ?? party.value.map(() => facing.value))

function recordTrail() {
  const head = trail.value[0]
  if (Math.hypot(pos.value.x - head.x, pos.value.y - head.y) < TRAIL_STEP) return
  trail.value.unshift({ x: pos.value.x, y: pos.value.y })
  if (trail.value.length > 120) trail.value.length = 120
}

// 沿著足跡往回量 dist 格，取得該處的位置
function pointBehind(dist) {
  let remain = dist
  let prev = pos.value
  for (const p of trail.value) {
    const seg = Math.hypot(prev.x - p.x, prev.y - p.y)
    if (seg >= remain && seg > 0) {
      const t = remain / seg
      return { x: prev.x + (p.x - prev.x) * t, y: prev.y + (p.y - prev.y) * t }
    }
    remain -= seg
    prev = p
  }
  return prev
}

// 隊伍成員位置（含隊長），y 越大越前面（畫在上層）
const members = computed(() =>
  party.value.map((src, i) => {
    const p = i === 0 ? pos.value : pointBehind(SPACING * i)
    return { src, i, x: p.x, y: p.y, facing: i === 0 ? facing.value : memberFacing.value[i] ?? facing.value }
  }),
)
let lastMemberX = []
function updateMemberFacing() {
  members.value.forEach((m, i) => {
    if (i === 0) return
    const prevX = lastMemberX[i]
    if (prevX !== undefined && Math.abs(m.x - prevX) > 0.01) memberFacing.value[i] = m.x > prevX ? 'right' : 'left'
    lastMemberX[i] = m.x
  })
}
const moving = computed(() => held.size > 0)

const objects = computed(() => props.params.objects ?? [])
const target = computed(() => objects.value.find((o) => !done.value.includes(o.id)) ?? null)
const inRange = computed(() => {
  const t = target.value
  if (!t) return false
  return Math.hypot(pos.value.x - t.x, pos.value.y - t.y) <= radius.value
})

// ── 收集模式（pickups）：碰到就收走，全部收完後跳到 pickupsNext ──
const pickups = computed(() => props.params.pickups ?? [])
const collected = ref([])
const remaining = computed(() => pickups.value.filter((p) => !collected.value.includes(p.id)))
const meterSrc = computed(() => {
  const m = props.params.meter ?? []
  return m[Math.min(collected.value.length, m.length - 1)] ?? ''
})
const allCollected = computed(() => pickups.value.length > 0 && remaining.value.length === 0)
let finishTimer = 0
function checkPickups() {
  if (allCollected.value) return
  const reach = props.params.pickupReach ?? 0.5
  const fx = pos.value.x
  const fy = pos.value.y + 0.3 // 腳底
  for (const p of remaining.value) {
    const b = p.box
    // 腳底到 box 的最短距離
    const dx = Math.max(b.x - fx, 0, fx - (b.x + b.w))
    const dy = Math.max(b.y - fy, 0, fy - (b.y + b.h))
    if (Math.hypot(dx, dy) <= reach) collected.value.push(p.id)
  }
  // 收完：停一下讓玩家看到裝滿的進度圖，再進下一段劇情
  if (allCollected.value) {
    held.clear()
    finishTimer = setTimeout(() => emit('finish', { next: props.params.pickupsNext }), 1200)
  }
}

function walkable(x, y) {
  const r = Math.floor(y)
  const c = Math.floor(x)
  return grid.value[r]?.[c] === '.'
}
// 兩段式物件開啟後新增的阻擋區（例如移開後的書櫃）
const blocks = computed(() =>
  objects.value.filter((o) => o.reveal?.block && opened.value.includes(o.id)).map((o) => o.reveal.block),
)
function blocked(x, y) {
  return blocks.value.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)
}
function canStandRaw(x, y, useBlocks) {
  for (const [ox, oy] of [[-BODY, -BODY], [BODY, -BODY], [-BODY, BODY], [BODY, BODY]]) {
    if (!walkable(x + ox, y + oy)) return false
    if (useBlocks && blocked(x + ox, y + oy)) return false
  }
  return true
}
// 角色若剛好站在新出現的阻擋區裡，暫時忽略阻擋，讓他能走出來
function canStand(x, y) {
  return canStandRaw(x, y, canStandRaw(pos.value.x, pos.value.y, true))
}

const VEC = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
let raf = 0
let last = 0

const MAX_SUBSTEP = 0.2 // 每次碰撞檢查最多移動幾格，避免畫面更新慢時穿牆
const ASSIST = 0.5      // 轉角輔助範圍（格）

// 轉角輔助：往前被擋住時，若把側向座標對齊到格子中央就能前進（例如一格寬的走道入口），
// 就把角色往格子中央推一點，玩家不必精準對齊
function assist(v, canGo, step) {
  // 檢查所在格與左右相鄰格的中央，取距離最近、且對齊後能前進的那一格
  const base = Math.floor(v)
  const target = [base - 0.5, base + 0.5, base + 1.5]
    .filter((c) => Math.abs(c - v) <= ASSIST && canGo(c))
    .sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0]
  if (target === undefined || Math.abs(target - v) < 0.01) return v
  return v + Math.sign(target - v) * Math.min(Math.abs(target - v), step)
}

function tick(t) {
  // 依實際經過時間移動（上限 0.3 秒，避免切回分頁時暴衝）
  const dt = Math.min((t - last) / 1000, 0.3)
  last = t
  if (held.size && !allCollected.value) {
    let dx = 0
    let dy = 0
    for (const d of held) {
      dx += VEC[d][0]
      dy += VEC[d][1]
    }
    const len = Math.hypot(dx, dy) || 1
    const dist = SPEED * dt
    const n = Math.max(1, Math.ceil(dist / MAX_SUBSTEP))
    const sx = ((dx / len) * dist) / n
    const sy = ((dy / len) * dist) / n
    let { x, y } = pos.value
    const stepLen = Math.hypot(sx, sy)
    for (let i = 0; i < n; i++) {
      // 分開檢查 x、y，碰到牆時可以沿牆滑動
      if (sx) {
        if (canStand(x + sx, y)) x += sx
        else y = assist(y, (ny) => canStand(x + sx, ny), stepLen)
      }
      if (sy) {
        if (canStand(x, y + sy)) y += sy
        else x = assist(x, (nx) => canStand(nx, y + sy), stepLen)
      }
    }
    pos.value = { x, y }
    if (dx) facing.value = dx > 0 ? 'right' : 'left'
    recordTrail()
    updateMemberFacing()
    if (pickups.value.length) checkPickups()
  }
  raf = requestAnimationFrame(tick)
}

function investigate() {
  if (!inRange.value) return
  const t = target.value
  // 兩段式：第一次只換圖層，留在原地
  if (t.reveal && !opened.value.includes(t.id)) {
    opened.value.push(t.id)
    game.saveScene(props.params.sceneId, { opened: [...opened.value] })
    return
  }
  game.saveScene(props.params.sceneId, {
    x: pos.value.x,
    y: pos.value.y,
    facing: facing.value,
    trail: trail.value.slice(0, 60),
    memberFacing: [...memberFacing.value],
    done: t.markDone === false ? [...done.value] : [...done.value, t.id],
  })
  emit('finish', { next: t.next })
}

const KEYMAP = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right',
}
function onKeyDown(e) {
  if ([' ', 'Enter', 'e', 'E'].includes(e.key)) {
    e.preventDefault()
    if (!e.repeat) investigate()
    return
  }
  const dir = KEYMAP[e.key]
  if (!dir) return
  e.preventDefault()
  held.add(dir)
}
function onKeyUp(e) {
  const dir = KEYMAP[e.key]
  if (dir) held.delete(dir)
}
function onBlur() {
  held.clear()
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  last = performance.now()
  raf = requestAnimationFrame(tick)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('blur', onBlur)
  cancelAnimationFrame(raf)
  clearTimeout(finishTimer)
})

// 版面：地圖依比例縮放置中
const mapStyle = computed(() => {
  const w = cols.value * cell.value
  const h = rows.value * cell.value
  return { width: `${w}px`, height: `${h}px`, left: `${(STAGE_WIDTH - w) / 2}px`, top: `${(STAGE_HEIGHT - h) / 2}px` }
})
// 圖層與地圖同尺寸，dx／dy（格）用來校正圖層在檔案中的位置
const revealStyle = (r) => ({
  transform: `translate(${(r.dx ?? 0) * cell.value}px, ${(r.dy ?? 0) * cell.value}px)`,
  '--from': `translate(${(r.from?.dx ?? r.dx ?? 0) * cell.value}px, ${(r.from?.dy ?? r.dy ?? 0) * cell.value}px)`,
})
const boxStyle = (b) => ({
  left: `${b.x * cell.value}px`,
  top: `${b.y * cell.value}px`,
  width: `${b.w * cell.value}px`,
  height: `${b.h * cell.value}px`,
})

// 小人：腳底踩在 (x, y + 0.3)，往上長 spriteH 格
const spriteStyle = (m) => ({
  height: `${spriteH.value * cell.value}px`,
  transform: `translate(${m.x * cell.value}px, ${(m.y + 0.3) * cell.value}px) translate(-50%, -100%)`,
  zIndex: Math.round(m.y * 10),
})
const at = (x, y, size = 1) => ({
  width: `${size * cell.value}px`,
  height: `${size * cell.value}px`,
  transform: `translate(${(x - size / 2) * cell.value}px, ${(y - size / 2) * cell.value}px)`,
})
</script>

<template>
  <div class="explore" @click.stop>
    <div class="map" :style="mapStyle">
      <AssetImage :src="params.map" kind="bg" />

      <!-- 除錯：可走區域與物件位置 -->
      <template v-if="DEBUG">
        <template v-for="(row, r) in grid" :key="r">
          <span
            v-for="(ch, c) in row"
            :key="c"
            class="debug-cell"
            :class="{ open: ch === '.' }"
            :style="{ left: `${c * cell}px`, top: `${r * cell}px`, width: `${cell}px`, height: `${cell}px` }"
          />
        </template>
        <span v-for="o in objects" :key="o.id" class="debug-obj" :style="at(o.x, o.y, radius * 2)">{{ o.label }}</span>
      </template>

      <!-- 開啟前的圖層（例如書櫃雕像手勢），開啟後換成 reveal 圖層 -->
      <template v-for="o in objects" :key="`idle-${o.id}`">
        <div v-if="o.idle && !opened.includes(o.id)" class="idle" :style="revealStyle(o.idle)">
          <AssetImage :src="o.idle.src" kind="item" />
        </div>
      </template>

      <!-- 兩段式物件的圖層（例如櫃門打開） -->
      <template v-for="o in objects" :key="`reveal-${o.id}`">
        <template v-if="o.reveal && opened.includes(o.id)">
          <!-- 原位置露出的暗色入口（蓋住底圖上原本的物件） -->
          <div v-if="o.reveal.cover" class="cover" :style="boxStyle(o.reveal.cover)">
            <span class="stairs" aria-hidden="true"></span>
          </div>
          <div
            class="reveal"
            :class="{ slide: o.reveal.from, boxed: o.reveal.box }"
            :style="o.reveal.box ? boxStyle(o.reveal.box) : revealStyle(o.reveal)"
          >
            <AssetImage :src="o.reveal.src" kind="item" />
          </div>
        </template>
      </template>

      <!-- 收集模式的物件（例：地上的油漬），收走時淡出 -->
      <transition-group name="pickup">
        <div v-for="p in remaining" :key="p.id" class="pickup" :style="boxStyle(p.box)">
          <AssetImage :src="p.src" kind="item" />
        </div>
      </transition-group>
      <template v-if="DEBUG">
        <span v-for="p in pickups" :key="`dbg-${p.id}`" class="debug-pickup" :style="boxStyle(p.box)" />
      </template>

      <!-- 目前可調查物件的光圈（靠近時才出現） -->
      <span v-if="target && inRange" class="target-glow" :style="at(target.x, target.y, 1.6)" />

      <!-- 隊伍小人（第一個是玩家控制，其餘跟隨） -->
      <template v-if="party.length">
        <div
          v-for="m in members"
          :key="m.src"
          class="sprite"
          :class="[m.facing, { walking: moving }]"
          :style="spriteStyle(m)"
        >
          <span class="shadow" aria-hidden="true"></span>
          <AssetImage :src="m.src" kind="char" />
        </div>
      </template>
      <!-- 沒有小人素材時的替代標記 -->
      <div v-else class="player" :style="at(pos.x, pos.y, 0.9)">
        <span class="avatar" :class="facing">偵</span>
      </div>
    </div>

    <header class="info">
      <h2>{{ params.title ?? '探索' }}</h2>
      <p>{{ params.hint ?? '靠近可疑的地方，按「調查」' }}</p>
    </header>

    <!-- 螢幕方向盤：圓形底＋四向細線箭頭 -->
    <div class="dpad" @contextmenu.prevent>
      <button
        v-for="d in ['up', 'right', 'down', 'left']"
        :key="d"
        class="dir"
        :class="[d, { on: held.has(d) }]"
        :aria-label="{ up: '上', down: '下', left: '左', right: '右' }[d]"
        @pointerdown.prevent="held.add(d)"
        @pointerup="held.delete(d)"
        @pointerleave="held.delete(d)"
        @pointercancel="held.delete(d)"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 15 12 9 18 15" /></svg>
      </button>
      <span class="hub" aria-hidden="true"></span>
    </div>

    <!-- 收集進度圖（例：吸塵桶，收集越多裝越滿） -->
    <div v-if="meterSrc" class="meter" :class="{ full: allCollected }">
      <AssetImage :src="meterSrc" kind="item" />
      <span class="meter-count">{{ collected.length }} / {{ pickups.length }}</span>
    </div>

    <!-- 調查按鈕（放大鏡）：靠近目標才亮 -->
    <button
      v-if="objects.length"
      class="act-btn"
      :class="{ ready: inRange }"
      :disabled="!inRange"
      aria-label="調查"
      title="調查"
      @click="investigate"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="10.5" cy="10.5" r="6.5" />
        <line x1="15.5" y1="15.5" x2="20" y2="20" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.explore {
  position: absolute;
  inset: 0;
  overflow: hidden;
  /* 自成圖層：小人依 y 座標排的前後層級只在地圖內比較，不會蓋過道具欄等介面 */
  isolation: isolate;
  background: #0b0b0d;
  user-select: none;
  touch-action: none;
}
.map {
  position: absolute;
  object-fit: contain;
}

.player,
.target-glow,
.debug-obj {
  position: absolute;
  left: 0;
  top: 0;
}
.avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  border: 3px solid #fff;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #7fe0d6, #2a8f88);
  color: #fff;
  font-size: 20px;
  font-weight: bold;
  box-shadow: 0 0 12px rgba(127, 224, 214, 0.9), 0 4px 6px rgba(0, 0, 0, 0.6);
}
.reveal,
.idle {
  position: absolute;
  inset: 0;
}
.idle {
  pointer-events: none;
}
.reveal.boxed {
  inset: auto;
}
.reveal {
  pointer-events: none;
  animation: reveal-in 0.45s ease-out;
}
@keyframes reveal-in {
  from { opacity: 0; filter: brightness(1.8); }
}
/* 滑開：從 --from 位置移到最終位置（例如書櫃被推開） */
.reveal.slide {
  animation: reveal-slide 1.1s cubic-bezier(0.3, 0.1, 0.2, 1);
}
@keyframes reveal-slide {
  from { transform: var(--from); }
}
/* 暗色階梯入口 */
.cover {
  position: absolute;
  overflow: hidden;
  border: 3px solid #2b2230;
  background: radial-gradient(ellipse at 50% 30%, #1c1524 0%, #07050a 75%);
  box-shadow: inset 0 0 24px rgba(0, 0, 0, 0.9);
  pointer-events: none;
  animation: reveal-in 1.1s ease-out;
}
.stairs {
  position: absolute;
  left: 18%;
  right: 18%;
  top: 22%;
  bottom: 8%;
  background: repeating-linear-gradient(to bottom, rgba(150, 120, 170, 0.35) 0 4px, transparent 4px 18px);
  clip-path: polygon(18% 0, 82% 0, 100% 100%, 0 100%);
  opacity: 0.8;
}

.sprite {
  position: absolute;
  left: 0;
  top: 0;
  aspect-ratio: 9 / 10; /* 預留寬度給拿大型武器的小人（例：諾克圖婭的槌子） */
  pointer-events: none;
  object-fit: contain;
  object-position: bottom;
}
.sprite :deep(img) {
  transform-origin: 50% 100%;
}
/* 面向左邊時水平翻轉 */
.sprite.left :deep(img) {
  transform: scaleX(-1);
}
/* 走路時輕微上下彈跳 */
.sprite.walking :deep(img) {
  animation: bob 0.32s ease-in-out infinite alternate;
}
.sprite.left.walking :deep(img) {
  animation-name: bob-left;
}
.shadow {
  position: absolute;
  left: 50%;
  bottom: -4%;
  width: 70%;
  height: 12%;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.35);
  transform: translateX(-50%);
  filter: blur(2px);
}
@keyframes bob {
  from { transform: translateY(0); }
  to { transform: translateY(-5%); }
}
@keyframes bob-left {
  from { transform: scaleX(-1) translateY(0); }
  to { transform: scaleX(-1) translateY(-5%); }
}

.target-glow {
  /* 半透明的細黃圈＋向外呼吸的柔光 */
  border: 2px solid rgba(240, 215, 140, 0.45);
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 224, 150, 0.18) 0%, rgba(255, 224, 150, 0) 70%);
  pointer-events: none;
  animation: glow 1.8s ease-in-out infinite;
}

.debug-cell {
  position: absolute;
  background: rgba(255, 0, 0, 0.25);
  outline: 1px solid rgba(255, 255, 255, 0.15);
}
.debug-cell.open {
  background: rgba(0, 255, 0, 0.18);
}
.debug-obj {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px dashed #ff0;
  border-radius: 50%;
  color: #ff0;
  font-size: 18px;
  text-shadow: 0 0 4px #000;
}

.info {
  position: absolute;
  left: 112px; /* 左上角留給靜音按鈕 */
  top: 34px;
  color: #fff;
  pointer-events: none;
}
.info h2 {
  margin: 0;
  color: #f0d78c;
  font-size: 30px;
  letter-spacing: 0.15em;
}
.info p {
  margin: 4px 0 0;
  font-size: 22px;
  opacity: 0.85;
}

/* ── 操作按鈕：簡約風格（半透明深色圓形底、細白邊、線條圖示），方向盤與調查鈕一致 ── */
.dpad,
.act-btn {
  --ui-bg: #525469; /* 使用者指定的按鍵底色 */
  --ui-line: rgba(255, 255, 255, 0.3);
  --ui-icon: rgba(255, 255, 255, 0.85);
  --ui-accent: #f0d78c;
  backdrop-filter: blur(4px);
}

/* 方向盤：放在辦公室地圖左下角的黑色區域內 */
.dpad {
  position: absolute;
  left: 112px;
  bottom: 30px;
  width: 210px;
  height: 210px;
  border: 1.5px solid var(--ui-line);
  border-radius: 50%;
  background: var(--ui-bg);
}
.dir {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 70px;
  height: 70px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
  touch-action: none;
  transition: background 0.15s;
}
.dir svg {
  width: 30px;
  height: 30px;
  fill: none;
  stroke: var(--ui-icon);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: stroke 0.15s;
}
.dir.up { left: 70px; top: 0; }
.dir.down { left: 70px; bottom: 0; }
.dir.left { left: 0; top: 70px; }
.dir.right { right: 0; top: 70px; }
.dir.right svg { transform: rotate(90deg); }
.dir.down svg { transform: rotate(180deg); }
.dir.left svg { transform: rotate(-90deg); }
.dir.on,
.dir:active {
  background: rgba(255, 255, 255, 0.12);
}
.dir.on svg,
.dir:active svg {
  stroke: var(--ui-accent);
}
.hub {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--ui-line);
  transform: translate(-50%, -50%);
  pointer-events: none;
}

/* 調查鈕（放大鏡）：放在辦公室地圖右下角的黑色區域內 */
.act-btn {
  position: absolute;
  right: 56px;
  bottom: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 104px;
  height: 104px;
  padding: 0;
  border: 1.5px solid var(--ui-line);
  border-radius: 50%;
  background: var(--ui-bg);
  cursor: not-allowed;
  transition: border-color 0.3s, box-shadow 0.3s, transform 0.15s;
}
.act-btn svg {
  width: 44px;
  height: 44px;
  fill: none;
  stroke: rgba(255, 255, 255, 0.28);
  stroke-width: 2;
  stroke-linecap: round;
  transition: stroke 0.3s;
}
/* 靠近目標：淡金色＋柔和呼吸光暈 */
.act-btn.ready {
  border-color: var(--ui-accent);
  cursor: pointer;
  animation: ready 1.6s ease-in-out infinite;
}
.act-btn.ready svg {
  stroke: var(--ui-accent);
}
.act-btn.ready:active {
  transform: scale(0.95);
}

@keyframes glow {
  0%, 100% { box-shadow: 0 0 6px 1px rgba(240, 215, 140, 0.25), inset 0 0 6px rgba(240, 215, 140, 0.15); }
  50% { box-shadow: 0 0 20px 6px rgba(240, 215, 140, 0.55), inset 0 0 14px rgba(240, 215, 140, 0.35); }
}
@keyframes ready {
  0%, 100% { box-shadow: 0 0 0 0 rgba(240, 215, 140, 0.0), 0 0 10px rgba(240, 215, 140, 0.25); }
  50% { box-shadow: 0 0 0 6px rgba(240, 215, 140, 0.12), 0 0 22px rgba(240, 215, 140, 0.45); }
}

/* 收集模式 */
.pickup,
.debug-pickup {
  position: absolute;
  pointer-events: none;
}
.pickup :deep(img) {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.pickup-leave-active {
  transition: opacity 0.35s ease, transform 0.35s ease;
}
.pickup-leave-to {
  opacity: 0;
  transform: scale(0.4);
}
.debug-pickup {
  outline: 2px dashed #ff0;
}
.meter {
  position: absolute;
  right: 40px;
  bottom: 30px;
  width: 190px;
  height: 230px;
  pointer-events: none;
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.6));
}
.meter :deep(img) {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.meter.full {
  animation: meter-pop 0.5s ease-out;
}
.meter-count {
  position: absolute;
  left: 50%;
  bottom: -6px;
  transform: translateX(-50%);
  padding: 2px 14px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
  font-size: 22px;
  white-space: nowrap;
}
@keyframes meter-pop {
  50% { transform: scale(1.12); }
}
</style>
