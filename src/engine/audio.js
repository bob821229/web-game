// 音效引擎：背景音樂（BGM）與音效（SFX）
// 使用 Web Audio API：iPhone Safari 無法用 <audio>.volume 調音量，改用 GainNode 才能淡入淡出、個別調整音量；
// BGM 以 AudioBuffer 循環播放，接回開頭時不會有空隙。
// 檔案來源：npm run audio 產生的 public/assets/audio/bgm/*.mp3、sfx/*.mp3（檔名不含副檔名即為名稱）
import { assetUrl } from './assets.js'

// 各檔案音量（0～1）：原始素材大小聲不一，在這裡個別調整到差不多
const BGM_VOLUME = { 主畫面: 0.4, 偵探社: 0.55, 市場: 0.55, 保險箱: 0.38, 工廠: 0.36, 吸油遊戲: 0.5, 宴會上: 0.36, 大決戰: 0.42, 戰鬥: 0.42, 新聞播報: 0.36, END結尾: 0.36 }
const SFX_VOLUME = {
  警報聲: 0.45, 開鎖: 1, 油泥怪物: 0.3, 錘子: 1, 主角攻擊音效: 0.8, 紫色護目鏡那隻: 0.6, 王: 0.6,
  遊戲開始按鍵: 0.8, 木門開啟聲: 1, 魔眼開啟: 0.6, 馬車聲: 0.45, 鐵門開啟: 0.9, 齒輪機器運轉聲: 0.9,
  蒸氣: 0.5, 醫生腳步聲: 1, 掌聲: 0.5, 信封開啟聲: 1, 酒杯碰撞聲: 1,
}
const DEFAULT_BGM_VOLUME = 0.5
const DEFAULT_SFX_VOLUME = 0.8
const FADE_SEC = 1.2

let ctx = null
let master = null // 總音量（靜音用），所有聲音都接到這裡
const MUTE_KEY = 'web-game:muted'
let muted = false
try {
  muted = localStorage.getItem(MUTE_KEY) === '1'
} catch {
  // 無痕模式等無法存取時，預設有聲音
}
const buffers = new Map() // url → Promise<AudioBuffer>
let bgm = null // { name, source, gain }
let bgmWanted = '' // 目前應該播放的 BGM（載入中切換時用來判斷是否作廢）

function getCtx() {
  if (!ctx) {
    const AC = window.AudioContext ?? window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = muted ? 0 : 1
    master.connect(ctx.destination)
  }
  return ctx
}

// iPhone 側邊「靜音開關」打開時，Web Audio 預設會被靜音（<audio> 影音播放則不會）。
// 解法：把音訊類型設為「播放」（iOS 17+ 的 navigator.audioSession），
// 舊版 iOS 則同時用 <audio> 循環播放一段無聲音檔，讓 Safari 把整個頁面當成影音播放
let silentEl = null
function makeSilentWavUrl() {
  const rate = 8000
  const samples = rate / 2 // 0.5 秒
  const buf = new ArrayBuffer(44 + samples)
  const v = new DataView(buf)
  const str = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + samples, true); str(8, 'WAVE')
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true)
  str(36, 'data'); v.setUint32(40, samples, true)
  new Uint8Array(buf, 44).fill(128) // 8-bit 無聲
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))
}
function bypassSilentSwitch() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback'
  } catch {
    // 不支援就略過
  }
  if (silentEl) return
  try {
    silentEl = document.createElement('audio')
    silentEl.setAttribute('x-webkit-airplay', 'deny')
    silentEl.preload = 'auto'
    silentEl.loop = true
    silentEl.src = makeSilentWavUrl()
    silentEl.play().catch(() => { silentEl = null }) // 失敗時下次點擊再試
  } catch {
    silentEl = null
  }
}

// 手機瀏覽器必須在玩家點擊後才能出聲：在第一次點擊（例如「開始遊戲」）時呼叫
export function unlockAudio() {
  bypassSilentSwitch()
  const c = getCtx()
  if (c && c.state !== 'running') c.resume().catch(() => {})
}
// 任何點擊／觸控都順便解鎖（例如用 ?start= 直接進入時）
for (const type of ['pointerdown', 'touchend', 'keydown']) {
  window.addEventListener(type, unlockAudio, { capture: true, passive: true })
}

function load(url) {
  if (!buffers.has(url)) {
    const p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.arrayBuffer()
      })
      // Safari 舊版只支援 callback 形式
      .then((data) => new Promise((ok, ng) => getCtx().decodeAudioData(data, ok, ng)))
    p.catch(() => buffers.delete(url)) // 失敗時下次可重試
    buffers.set(url, p)
  }
  return buffers.get(url)
}

const bgmUrl = (name) => assetUrl(`audio/bgm/${name}.mp3`)
const sfxUrl = (name) => assetUrl(`audio/sfx/${name}.mp3`)

function fadeTo(gain, value, sec = FADE_SEC) {
  const now = ctx.currentTime
  gain.gain.cancelScheduledValues(now)
  gain.gain.setValueAtTime(gain.gain.value, now)
  gain.gain.linearRampToValueAtTime(value, now + sec)
}

function stopBgmNow(sec = FADE_SEC) {
  if (!bgm) return
  const { source, gain } = bgm
  fadeTo(gain, 0, sec)
  source.stop(ctx.currentTime + sec + 0.05)
  bgm = null
}

// 切換背景音樂：name 為空字串／null 時淡出停止；與目前相同則不動作（不會從頭播）
export async function playBgm(name, { fade } = {}) {
  name = name || ''
  bgmWanted = name
  const c = getCtx()
  if (!c) return
  if (bgm?.name === name) return
  stopBgmNow(fade ?? FADE_SEC)
  if (!name) return
  try {
    const buffer = await load(bgmUrl(name))
    if (bgmWanted !== name || bgm?.name === name) return // 載入期間已切到別首
    const source = c.createBufferSource()
    source.buffer = buffer
    source.loop = true
    const gain = c.createGain()
    gain.gain.value = 0
    source.connect(gain).connect(master)
    source.start()
    fadeTo(gain, BGM_VOLUME[name] ?? DEFAULT_BGM_VOLUME)
    bgm = { name, source, gain }
  } catch (e) {
    console.warn(`[音效] 背景音樂「${name}」載入失敗：${bgmUrl(name)}`, e)
  }
}

// 播放音效；maxSec：最多播放幾秒（到時淡出），未指定則播完整個檔案
export async function playSfx(name, { maxSec } = {}) {
  const c = getCtx()
  if (!c) return
  try {
    const buffer = await load(sfxUrl(name))
    const source = c.createBufferSource()
    source.buffer = buffer
    const gain = c.createGain()
    gain.gain.value = SFX_VOLUME[name] ?? DEFAULT_SFX_VOLUME
    source.connect(gain).connect(master)
    source.start()
    if (maxSec && maxSec < buffer.duration) {
      const end = c.currentTime + maxSec
      gain.gain.setValueAtTime(gain.gain.value, end - 0.5)
      gain.gain.linearRampToValueAtTime(0, end)
      source.stop(end + 0.05)
    }
  } catch (e) {
    console.warn(`[音效] 音效「${name}」載入失敗：${sfxUrl(name)}`, e)
  }
}

// 先下載解碼，之後播放不延遲（例如保險箱小遊戲開始時預先載入警報聲）
export function preloadSfx(name) {
  if (getCtx()) load(sfxUrl(name)).catch(() => {})
}

// 靜音切換：記在瀏覽器裡，下次開啟仍維持
export function isMuted() {
  return muted
}
export function setMuted(value) {
  muted = !!value
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0')
  } catch {
    // 無法儲存時只影響這次遊玩
  }
  if (master) fadeTo(master, muted ? 0 : 1, 0.15)
}
