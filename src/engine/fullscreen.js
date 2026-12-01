// 手機全螢幕相關工具
// - Android／iPad：點「開始遊戲」時進入全螢幕並嘗試鎖定橫向
// - iPhone：Safari 不允許網頁自行全螢幕，只能請玩家「加入主畫面」後從圖示開啟

const ua = navigator.userAgent

// iPhone／iPod（iPad 支援全螢幕 API，不需要提示）
export const isIPhone = /iPhone|iPod/.test(ua)

// 是否已從主畫面圖示開啟（此時本來就沒有網址列）
export function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    navigator.standalone === true
  )
}

// 觸控裝置才自動全螢幕（桌機點開始遊戲不會突然全螢幕）
const isTouch = window.matchMedia?.('(pointer: coarse)').matches ?? false

// iPhone 在 Safari 中瀏覽時，顯示「加入主畫面」提示
// 網址加 ?hint 可在電腦上預覽提示樣式
export const shouldShowHomeScreenHint =
  (isIPhone && !isStandalone()) || new URLSearchParams(window.location.search).has('hint')

// 進入全螢幕＋鎖定橫向；必須在使用者點擊事件中呼叫，失敗時安靜略過
export async function enterFullscreen() {
  if (!isTouch || isStandalone()) return
  const el = document.documentElement
  const request = el.requestFullscreen ?? el.webkitRequestFullscreen
  if (!request || document.fullscreenElement || document.webkitFullscreenElement) return
  try {
    await request.call(el, { navigationUI: 'hide' })
    await screen.orientation?.lock?.('landscape')
  } catch {
    // 瀏覽器不支援或使用者拒絕：維持一般模式即可
  }
}
