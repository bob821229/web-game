// 小遊戲註冊表：自動載入 src/minigames/*.vue（檔名即遊戲名稱），新增小遊戲不需改這支程式
// 劇情節點寫法：{ "type": "minigame", "game": "MagicEyeSearch", "params": {...}, "onSuccess": "...", "onFail": "..." }
// 小遊戲元件約定：接收 props `params`，結束時 emit('finish', true｜false)
import { defineAsyncComponent } from 'vue'

const modules = import.meta.glob('../minigames/*.vue') // 延遲載入，用到才下載

const registry = {}
for (const [path, loader] of Object.entries(modules)) {
  const name = path.split('/').pop().replace('.vue', '')
  registry[name] = defineAsyncComponent(loader)
}

// 找不到（尚未製作）回傳 null，由 MinigameHost 顯示替代畫面
export function getMinigame(name) {
  return registry[name] ?? null
}

export function minigameNames() {
  return Object.keys(registry)
}
