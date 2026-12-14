// 素材工具：
// 1. assetUrl()：統一加上 Vite 的 base（/web-game/），避免部署到 GitHub Pages 後缺圖
// 2. resolveAsset()：把劇情裡寫的「素材名稱」對應到實際檔案，查找順序：
//    (1) src/data/assets.json：手動對照表（可覆蓋、可填說明）
//    (2) src/data/assets.generated.json：npm run assets 自動產生（docs/素材 的檔名，例："01"、"09-2"）
//    找不到或尚未製作的素材回傳 missing，由 AssetImage 顯示「缺圖」佔位框
import manual from '../data/assets.json'
import generated from '../data/assets.generated.json'

const manifest = { ...generated, ...manual }

const BASE = import.meta.env.BASE_URL

// 遊戲設計解析度：所有 UI 都以此尺寸排版，再依螢幕等比縮放
// 比例與美術素材相同（A4 橫式 3508×2480 ≈ 1.414:1），整張圖可完整顯示不裁切
export const STAGE_WIDTH = 1280
export const STAGE_HEIGHT = 905

// 缺圖佔位框是否顯示素材名稱：開發模式，或網址帶 ?debug 時顯示
export const SHOW_ASSET_LABEL =
  import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug')

export function assetUrl(path) {
  if (!path) return ''
  if (/^(https?:|data:)/.test(path)) return path
  return `${BASE}assets/${path.replace(/^\/+/, '')}`
}

// 看起來像檔案路徑（含 / 或副檔名）就直接當路徑用，不經對照表
function looksLikePath(ref) {
  return ref.includes('/') || /\.(png|jpe?g|webp|gif|svg|mp4|webm)$/i.test(ref)
}

function entryFile(entry) {
  if (typeof entry === 'string') return entry
  if (entry && typeof entry === 'object') return entry.file ?? ''
  return ''
}

// 解析素材：可填對照表裡的名稱（例："office"），也可直接填路徑（例："bg/office.jpg"）
// 回傳 { url, name, missing }
export function resolveAsset(ref) {
  if (!ref) return { url: '', name: '', missing: false }
  if (Object.hasOwn(manifest, ref) && !ref.startsWith('_')) {
    const file = entryFile(manifest[ref])
    return { url: assetUrl(file), name: ref, missing: !file }
  }
  if (looksLikePath(ref)) return { url: assetUrl(ref), name: ref, missing: false }
  return { url: '', name: ref, missing: true } // 對照表沒有這個名稱
}

// 列出劇情引用到、但對照表沒有或尚未給檔案的素材名稱（開發時印在 console）
export function findMissingAssets(refs) {
  const missing = new Set()
  for (const ref of refs) {
    if (ref && resolveAsset(ref).missing) missing.add(ref)
  }
  return [...missing]
}

// 預先下載圖片（瀏覽器快取），讓換頁時整張畫面圖能立刻顯示；同一張只下載一次
const prefetched = new Set()
// 預先下載動畫影片（video 節點），進入時不用等待；只是優化，失敗不影響
export function prefetchVideo(name) {
  const url = assetUrl(`video/${name}.mp4`)
  if (prefetched.has(url)) return
  prefetched.add(url)
  fetch(url).catch(() => prefetched.delete(url))
}

export function prefetchAsset(ref) {
  const { url, missing } = resolveAsset(ref)
  if (!url || missing || prefetched.has(url)) return
  prefetched.add(url)
  const img = new Image()
  img.decoding = 'async'
  img.src = url
}
