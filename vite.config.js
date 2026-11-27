import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// GitHub Pages 部署於 https://bob821229.github.io/web-game/
export default defineConfig({
  base: '/web-game/',
  plugins: [vue()],
})
