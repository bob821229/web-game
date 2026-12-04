<script setup>
// 小遊戲⑦：Boss 戰（油泥怪梅烏斯）
// 即時制：Boss 每隔幾秒攻擊「目前上場的角色」；玩家點下方頭像切換角色，點目前角色就攻擊。
// 每個角色攻擊後要冷卻，單靠一人打不贏，必須輪流換人出手、分攤傷害。
// 規則與數值說明：docs/Boss戰規則.md（數值集中在下方 RULES，調整後重新整理即可）
// 素材：docs/素材/大決戰（npm run assets 轉成 boss/…，位置對照 src/data/layers.generated.json）
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue'
import AssetImage from '../components/AssetImage.vue'
import HpBar from '../components/HpBar.vue'
import layers from '../data/layers.generated.json'
import { playSfx, preloadSfx } from '../engine/audio.js'
import { resolveAsset } from '../engine/assets.js'

const emit = defineEmits(['finish'])
defineProps({ params: { type: Object, default: () => ({}) } })

// ===== 規則數值（詳見 docs/Boss戰規則.md）=====
const RULES = {
  bossHp: 2000, // Boss 血量
  playerDamage: 250, // 我方每次攻擊傷害（血條圖每格 250）
  memberHp: 300, // 每位角色血量
  bossDamage: 100, // Boss 每次攻擊傷害（3 下倒地）
  lowHp: 100, // 血量 ≤ 這個值時頭像閃 ⚠
  cooldown: 3600, // 角色攻擊後的冷卻（毫秒）
  firstAttack: 3000, // 開場後 Boss 第一次攻擊（毫秒）
  bossInterval: [3200, 3800], // Boss 攻擊間隔（毫秒，在範圍內隨機）
  enragedAt: 1000, // Boss 血量 ≤ 這個值後進入狂暴
  enragedInterval: [2400, 3000], // 狂暴後的攻擊間隔
  windup: 700, // Boss 出招前的預備動作（這段時間內換人就能讓別人擋）
}

// ===== 角色 =====
// card：按鍵素材編號（1 Alex、2 Noktua、3 Brille）；sprite：上場的 Q 版全身圖；排列依對位圖：Alex、Brille、Noktua
const MEMBERS = [
  { id: 'alex', name: 'Alex', card: 1, sprite: '1', sfx: '主角攻擊音效',
    fx: ['艾力克斯招式1', '艾力克斯招式2', '艾力克斯招式3', '艾力克斯招式4'], frame: 110 },
  { id: 'bryer', name: 'Brille', card: 3, sprite: '2', sfx: '紫色護目鏡那隻',
    fx: ['布利爾招式1', '布利爾招式2'], frame: 200 },
  { id: 'noctua', name: 'Noktua', card: 2, sprite: '3', sfx: '主角攻擊音效',
    fx: ['諾克圖婭招式1', '諾克圖婭招式2', '諾克圖婭招式3'], frame: 130 },
]
const CARD_LEFT = [100, 333, 572] // 頭像位置（畫面 1280×905，依對位圖量測）
const CARD_TOP = 662
const CARD_W = 218

// 戰鬥中插入的劇本台詞（Boss 血量降到門檻時出現一次；台詞顯示期間 Boss 暫停攻擊）
const LINES = [
  { at: 2000, speaker: '布利爾', text: '核心在胸口！' },
  { at: 1250, speaker: '艾力克斯', text: '（開啟魔眼）弱點：油液循環管線！' },
  { at: 500, speaker: '諾克圖婭', text: '布利爾！打開蒸氣閥！' },
]
const LINE_MS = 2000
// 特效大小（1＝美術稿原尺寸；以各特效自己的中心縮放，飛行路線不變）
const FX_SCALE = 0.75 // 我方攻擊
const BOSS_FX_SCALE = 0.85 // Boss 的油泥 // 台詞顯示時間；這段時間 Boss 暫停（玩家仍可攻擊）

// ===== 狀態 =====
const bossHp = ref(RULES.bossHp)
const members = reactive(MEMBERS.map((m) => ({ ...m, hp: RULES.memberHp, readyAt: 0 })))
const current = ref(0)
const phase = ref('loading') // loading｜fight｜lose｜win
const loaded = ref(0) // 預先載入進度（張數）
const now = ref(0)
const fx = ref([]) // 目前顯示中的特效 [{ id, key, style }]
const bossState = ref('') // windup｜hit
const heroState = ref('') // attack｜hit
const line = shallowRef(null) // 目前顯示的台詞（shallowRef：才能用 === 比對是不是同一句）
const blink = ref(false)
const shownLines = new Set()
let bossNext = 0 // Boss 下次出招的時間點（遊戲時間）
let attacking = false
let pausedUntil = 0
let clock = 0 // 遊戲時間（毫秒，暫停時不前進）
let last = 0
let raf = 0
let fxId = 0
let runId = 0 // 重來時遞增，讓舊的計時動作作廢
const timers = new Set()

const sleep = (ms) => new Promise((ok) => {
  const t = setTimeout(() => { timers.delete(t); ok() }, ms)
  timers.add(t)
})
const rand = ([a, b]) => a + Math.random() * (b - a)
const alive = (m) => m.hp > 0
const hero = computed(() => members[current.value])

// ===== 圖層位置 =====
// 畫在整張畫布上的圖層：直接依原畫布上的位置（%）疊在畫面上
function layerStyle(key) {
  const l = layers[`boss/${key}`]
  if (!l) return { display: 'none' }
  return { left: `${l.x}%`, top: `${l.y}%`, width: `${l.w}%`, height: `${l.h}%` }
}
// 子圖層相對於父圖層的位置（例：⚠ 在頭像上的位置）
function childStyle(child, parent) {
  const c = layers[`boss/${child}`]
  const p = layers[`boss/${parent}`]
  if (!c || !p) return { display: 'none' }
  return {
    left: `${((c.x - p.x) / p.w) * 100}%`, top: `${((c.y - p.y) / p.h) * 100}%`,
    width: `${(c.w / p.w) * 100}%`, height: `${(c.h / p.h) * 100}%`,
  }
}
const cardBox = layers['boss/按鍵/1原始']
const cardStyle = (i) => ({
  left: `${CARD_LEFT[i]}px`, top: `${CARD_TOP}px`, width: `${CARD_W}px`,
  height: `${CARD_W * (cardBox ? (cardBox.h * 2480) / (cardBox.w * 3508) : 0.9)}px`,
})

// 上方血條寬度（左上角色、右上 Boss 相同）
const HP_BAR_W = 440
// 角色血條：滿／2 格／1 格／空
const memberBar = (m) => `boss/主角群血條${[4, 3, 2, 1][Math.ceil((m.hp / RULES.memberHp) * 3)]}`

function cardImage(m, i) {
  if (!alive(m)) return `boss/按鍵/${m.card}死亡`
  if (m.hp <= RULES.lowHp) return `boss/按鍵/${m.card}三角形用`
  return `boss/按鍵/${m.card}${i === current.value ? '亮' : '原始'}`
}
// 冷卻剩餘比例（1 → 0）
const cooling = (m) => Math.max(0, (m.readyAt - now.value) / RULES.cooldown)

// ===== 特效 =====
async function showFx(key, ms, style = layerStyle(key), scale = 1, dx = 0, cls = '') {
  const id = ++fxId
  const s = scale === 1 && !dx ? style : { ...style, transform: `translateX(${dx}px) scale(${scale})` }
  fx.value = [...fx.value, { id, key: `boss/${key}`, style: s, cls }]
  await sleep(ms)
  fx.value = fx.value.filter((f) => f.id !== id)
}

// ===== 玩家操作 =====
function onCard(i) {
  if (phase.value !== 'fight') return
  const m = members[i]
  if (!alive(m)) return
  if (i !== current.value) {
    current.value = i
    return
  }
  attack()
}

async function attack() {
  const m = hero.value
  if (attacking || m.readyAt > now.value) {
    heroState.value = 'deny'
    await sleep(250)
    if (heroState.value === 'deny') heroState.value = ''
    return
  }
  const run = runId
  attacking = true
  m.readyAt = now.value + RULES.cooldown
  heroState.value = 'attack'
  playSfx(m.sfx)
  for (const key of m.fx) {
    await showFx(`招式/${key}`, m.frame, undefined, FX_SCALE)
    if (run !== runId) return
  }
  heroState.value = ''
  attacking = false
  hitBoss()
}

async function hitBoss() {
  const run = runId
  bossHp.value = Math.max(0, bossHp.value - RULES.playerDamage)
  bossState.value = 'hit'
  showFx('招式/王被打到的特效', 600, bossHitStyle)
  await sleep(450)
  if (run !== runId) return
  bossState.value = ''
  if (bossHp.value <= 0) return win()
  checkLines()
}

function checkLines() {
  const next = LINES.find((l) => bossHp.value <= l.at && !shownLines.has(l.at))
  if (next) say(next)
}

async function say(l) {
  shownLines.add(l.at)
  line.value = l
  pausedUntil = clock + LINE_MS
  await sleep(LINE_MS)
  if (line.value === l) line.value = null
}

// ===== Boss 行動 =====
async function bossAttack() {
  const run = runId
  bossState.value = 'windup'
  await sleep(RULES.windup)
  if (run !== runId || phase.value !== 'fight') return
  bossState.value = ''
  playSfx('油泥怪物')
  // 油泥從 Boss 往角色飛：王招式 3 → 2 → 1；角色站位比美術稿偏左，越接近角色的影格往左偏移越多
  for (const [key, dx] of [['王招式3', 0], ['王招式2', -50], ['王招式1', -110]]) {
    await showFx(`招式/${key}`, 170, undefined, BOSS_FX_SCALE, dx)
    if (run !== runId) return
  }
  hitHero()
}

async function hitHero() {
  const run = runId
  const i = current.value // 打中「當下」上場的角色
  const m = members[i]
  if (!alive(m)) return
  m.hp = Math.max(0, m.hp - RULES.bossDamage)
  heroState.value = 'hit'
  showFx('招式/主角群被打到_爆炸', 450, HERO_HIT.burst, 1, 0, 'pop')
  showFx('招式/主角群被打到_數字', 800, HERO_HIT.num, 1, 0, 'float')
  await sleep(500)
  if (run !== runId) return
  heroState.value = ''
  if (alive(m)) return
  // 倒地：自動換下一位還活著的角色；全倒就失敗
  const next = members.findIndex((x, j) => j !== i && alive(x))
  if (next < 0) {
    phase.value = 'lose'
    return
  }
  await sleep(300)
  if (run === runId) current.value = next
}

// 主角群被打到的特效：爆炸在角色頭部右上、「-100」在爆炸右側往上飄（原圖切成兩張，比例 640:940、840:350）
const HERO_HIT = {
  burst: { left: '385px', top: '200px', width: '100px', height: `${(100 * 940) / 640}px` },
  num: { left: '478px', top: '244px', width: '130px', height: `${(130 * 350) / 840}px` },
}
// Boss 被打到的特效（左「-250」、右紅色衝擊）：縮小放在 Boss 頭部左側（原圖寬高比約 2.38）
const bossHitStyle = { left: '640px', top: '220px', width: '440px', height: `${440 / 2.376}px` }

// ===== 遊戲迴圈 =====
function tick(t) {
  raf = requestAnimationFrame(tick)
  const dt = last ? Math.min(100, t - last) : 0
  last = t
  if (phase.value !== 'fight') return
  clock += dt
  if (clock < pausedUntil) bossNext += dt // 台詞顯示期間 Boss 的出招計時暫停
  now.value = clock
  blink.value = Math.floor(t / 400) % 2 === 0
  if (clock >= bossNext && clock >= pausedUntil && bossState.value !== 'windup') {
    const range = bossHp.value <= RULES.enragedAt ? RULES.enragedInterval : RULES.bossInterval
    bossNext = clock + RULES.windup + 510 + rand(range)
    bossAttack()
  }
}

async function win() {
  phase.value = 'win'
  const run = runId
  line.value = { speaker: '', text: '轟——！高溫蒸氣衝出，油泥怪開始崩解。' }
  await sleep(2200)
  if (run === runId) emit('finish', true)
}

function reset() {
  runId++
  timers.forEach(clearTimeout)
  timers.clear()
  bossHp.value = RULES.bossHp
  members.forEach((m) => { m.hp = RULES.memberHp; m.readyAt = 0 })
  current.value = 0
  fx.value = []
  bossState.value = ''
  heroState.value = ''
  line.value = null
  shownLines.clear()
  attacking = false
  clock = 0
  pausedUntil = 0
  bossNext = RULES.firstAttack
  phase.value = 'fight'
  sleep(500).then(checkLines)
}

// 預先下載並解碼所有 Boss 戰圖片：特效每格只顯示 0.1～0.2 秒，若等到顯示時才下載，
// 網路上（GitHub Pages）第一次放技能會來不及出現。全部載完（或逾時）才開始戰鬥。
const PRELOAD_KEYS = [...Object.keys(layers), '1', '2', '3', '再一次按鍵']
const PRELOAD_TIMEOUT = 15000
const keepAlive = [] // 保留 Image 物件，避免被瀏覽器回收快取
function preloadImages() {
  const jobs = PRELOAD_KEYS.map((key) => {
    const { url, missing } = resolveAsset(key)
    if (missing || !url) return Promise.resolve()
    const img = new Image()
    keepAlive.push(img)
    img.src = url
    return img.decode().catch(() => {}).finally(() => loaded.value++)
  })
  return Promise.race([Promise.all(jobs), new Promise((ok) => setTimeout(ok, PRELOAD_TIMEOUT))])
}

let unmounted = false
onMounted(async () => {
  ;['主角攻擊音效', '紫色護目鏡那隻', '油泥怪物'].forEach(preloadSfx)
  raf = requestAnimationFrame(tick)
  await preloadImages()
  if (!unmounted) reset()
})
onBeforeUnmount(() => {
  unmounted = true
  cancelAnimationFrame(raf)
  timers.forEach(clearTimeout)
})
</script>

<template>
  <div class="boss" @click.stop>
    <AssetImage class="bg" src="boss/背景" />

    <!-- Boss -->
    <div class="monster" :class="bossState">
      <AssetImage src="boss/油泥怪" kind="char" />
    </div>

    <!-- 血條：左上＝目前上場角色、右上＝Boss（同一個元件，樣式完全相同） -->
    <HpBar class="top-hp hero-hp" :name="hero.name" :hp="hero.hp" :max="RULES.memberHp" :width="HP_BAR_W" />
    <HpBar class="top-hp boss-hp" name="Marius" :hp="bossHp" :max="RULES.bossHp" :width="HP_BAR_W" />

    <!-- 上場角色 -->
    <div :key="hero.id" class="hero" :class="[heroState, hero.id]">
      <AssetImage :src="hero.sprite" kind="char" />
    </div>

    <!-- 特效 -->
    <div v-for="f in fx" :key="f.id" class="fx" :class="f.cls" :style="f.style"><AssetImage :src="f.key" kind="item" /></div>

    <!-- 角色頭像：點別人＝切換、點目前角色＝攻擊 -->
    <button
      v-for="(m, i) in members"
      :key="m.id"
      class="card"
      :class="{ current: i === current, dead: !alive(m), low: alive(m) && m.hp <= RULES.lowHp }"
      :style="cardStyle(i)"
      :aria-label="`${m.name}${i === current ? '（攻擊）' : '（切換）'}`"
      @click="onCard(i)"
    >
      <AssetImage :src="cardImage(m, i)" kind="item" />
      <span v-if="alive(m) && m.hp <= RULES.lowHp && blink" class="warn" :style="childStyle('按鍵/三角形', '按鍵/1原始')">
        <AssetImage src="boss/按鍵/三角形" kind="item" />
      </span>
      <!-- 冷卻：灰色遮罩由上往下退去 -->
      <span v-if="alive(m) && cooling(m) > 0" class="cool" :style="{ height: `${cooling(m) * 100}%` }" />
      <span class="hp"><AssetImage :src="memberBar(m)" kind="item" /></span>
    </button>

    <!-- 操作提示 -->
    <p v-if="phase === 'fight'" class="tip">點頭像切換角色，再點一次目前角色發動攻擊</p>

    <!-- 戰鬥台詞 -->
    <transition name="line">
      <div v-if="line" class="line">
        <span v-if="line.speaker" class="who">{{ line.speaker }}</span>
        <span class="text">{{ line.text }}</span>
      </div>
    </transition>

    <!-- 載入中：圖片全部下載完才開始戰鬥 -->
    <div v-if="phase === 'loading'" class="loading">
      <p>載入中…… {{ Math.round((loaded / PRELOAD_KEYS.length) * 100) }}%</p>
    </div>

    <!-- 全滅：AGAIN -->
    <div v-if="phase === 'lose'" class="lose">
      <p>全員倒下了……</p>
      <button class="again" aria-label="再一次" @click="reset"><AssetImage src="再一次按鍵" kind="item" /></button>
    </div>
  </div>
</template>

<style scoped>
.boss {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: #120c1a;
  user-select: none;
}
.bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.boss :deep(img) {
  object-fit: contain;
}

/* Boss：依對位圖放在右側 */
.monster {
  position: absolute;
  left: 852px;
  top: 172px;
  width: 406px;
  height: 700px;
  transform-origin: 50% 100%;
  animation: breathe 2.4s ease-in-out infinite;
}
.monster.windup {
  animation: windup 0.35s ease-in-out infinite alternate;
  filter: drop-shadow(0 0 18px rgba(255, 200, 40, 0.95));
}
.monster.hit {
  animation: shake 0.12s linear 3;
  filter: brightness(1.8) saturate(0.6);
}

/* 上方兩條血條：同寬、同高度位置，左右對稱 */
.top-hp {
  position: absolute;
  top: 30px;
  z-index: 7;
}
.hero-hp {
  left: 40px; /* 與右側 Boss 血條距邊框相同，左右對稱（靜音按鈕疊在上面沒關係） */
}
.boss-hp {
  right: 40px;
}

/* 上場角色：舞台左側 */
.hero {
  position: absolute;
  left: 120px;
  top: 236px;
  width: 360px;
  height: 400px;
  animation: idle 1.6s ease-in-out infinite;
}
.hero.attack {
  animation: lunge 0.35s ease-out;
}
.hero.hit {
  animation: shake 0.1s linear 4;
  filter: brightness(1.6) sepia(1) hue-rotate(-30deg) saturate(3);
}
.hero.deny {
  animation: shake 0.08s linear 2;
}

.fx {
  position: absolute;
  pointer-events: none;
  z-index: 5;
}
/* 被打到：爆炸彈出、數字往上飄並淡出 */
.fx.pop {
  animation: pop 0.45s ease-out both;
}
.fx.float {
  animation: float-up 0.8s ease-out both;
}
@keyframes pop {
  0% { transform: scale(0.4); opacity: 0; }
  30% { transform: scale(1.15); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes float-up {
  0% { transform: translateY(10px); opacity: 0; }
  20% { transform: translateY(0); opacity: 1; }
  70% { opacity: 1; }
  100% { transform: translateY(-30px); opacity: 0; }
}

/* 頭像按鈕 */
.card {
  position: absolute;
  z-index: 6;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 0.15s;
}
.card.current {
  transform: translateY(-10px);
}
.card.dead {
  cursor: default;
  filter: grayscale(0.4);
}
.warn {
  position: absolute;
  pointer-events: none;
}
/* 冷卻遮罩：只蓋住頭像本體（素材內頭像約在右側 73%、上方 80%） */
.cool {
  position: absolute;
  top: 0;
  right: 0;
  width: 75%;
  max-height: 80%;
  background: rgba(20, 16, 40, 0.55);
  pointer-events: none;
}
.hp {
  position: absolute;
  left: 44%;
  top: -34px;
  width: 61%;
  height: 28px;
  pointer-events: none;
}

.tip {
  position: absolute;
  left: 50%;
  bottom: 4px;
  margin: 0;
  transform: translateX(-50%);
  color: rgba(255, 255, 255, 0.85);
  font-size: 18px;
  letter-spacing: 0.1em;
  text-shadow: 0 1px 3px #000;
  white-space: nowrap;
  z-index: 7;
}

/* 戰鬥台詞：上方中央，不擋住頭像 */
.line {
  position: absolute;
  left: 50%;
  top: 230px;
  z-index: 8;
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 16px 34px;
  transform: translateX(-50%);
  border: 1.5px solid rgba(246, 234, 178, 0.9);
  background: rgba(82, 84, 105, 0.82);
  box-shadow: 0 0 28px 6px rgba(255, 238, 170, 0.35);
  color: #fff;
  font-size: 30px;
  letter-spacing: 0.12em;
  white-space: nowrap;
}
.line .who {
  color: #f0d78c;
  font-size: 24px;
}
.line-enter-active,
.line-leave-active {
  transition: opacity 0.25s, transform 0.25s;
}
.line-enter-from,
.line-leave-to {
  opacity: 0;
  transform: translate(-50%, -12px);
}

.lose {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 30px;
  background: rgba(10, 4, 16, 0.78);
  color: #fff;
  font-size: 40px;
  letter-spacing: 0.2em;
}
.loading {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(10, 4, 16, 0.6);
  color: #fff;
  font-size: 32px;
  letter-spacing: 0.15em;
}
.loading p {
  margin: 0;
}
.lose p {
  margin: 0;
}
.again {
  width: 520px;
  height: 115px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
}
@media (hover: hover) {
  .again:hover {
    filter: brightness(1.15);
  }
  .card:not(.dead):hover {
    filter: brightness(1.08);
  }
}

@keyframes breathe {
  50% { transform: scale(1.015, 0.985); }
}
@keyframes windup {
  from { transform: scale(1) rotate(0); }
  to { transform: scale(1.04) rotate(-2deg); }
}
@keyframes idle {
  50% { transform: translateY(-6px); }
}
@keyframes lunge {
  40% { transform: translateX(40px); }
}
@keyframes shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-9px); }
  75% { transform: translateX(9px); }
}
</style>
