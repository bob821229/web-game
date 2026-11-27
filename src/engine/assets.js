// 素材路徑工具：統一加上 Vite 的 base（/web-game/），避免部署到 GitHub Pages 後缺圖
const BASE = import.meta.env.BASE_URL

export function assetUrl(path) {
  if (!path) return ''
  if (/^(https?:|data:)/.test(path)) return path
  return `${BASE}assets/${path.replace(/^\/+/, '')}`
}

// 遊戲設計解析度：所有 UI 都以此尺寸排版，再依螢幕等比縮放
export const STAGE_WIDTH = 1280
export const STAGE_HEIGHT = 720
