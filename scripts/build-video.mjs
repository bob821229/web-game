// 動畫影片轉檔：把 docs/素材/動畫 裡的原始影片（Procreate 匯出的 mp4，約 3500px 寬）
// 縮小、重新壓縮成手機可順暢播放的 H.264 mp4（不含聲音，音效由劇情節點另外播放），
// 輸出到 public/assets/video/<檔名>.mp4，劇情 JSON 的 video 節點直接用檔名（例："a-1"）引用。
// 用法：npm run video          （只處理有更新的檔案）
//       npm run video -- --all （全部重新產生）
import { readdir, mkdir, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import ffmpeg from 'ffmpeg-static'

const ROOT = path.resolve(import.meta.dirname, '..')
const SRC_DIR = path.join(ROOT, 'docs', '素材', '動畫')
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'video')

const MAX_WIDTH = 1600 // 遊戲畫面寬 1280，留一點給高解析度螢幕
const CRF = 26 // 畫質（數字越小越清楚、檔案越大）
const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.webm'])

const forceAll = process.argv.includes('--all')
const kb = (n) => `${Math.round(n / 1024)}KB`

async function main() {
  if (!existsSync(SRC_DIR)) return console.log('找不到 docs/素材/動畫，略過')
  await mkdir(OUT_DIR, { recursive: true })
  let made = 0
  let skipped = 0
  for (const file of await readdir(SRC_DIR)) {
    if (!VIDEO_EXT.has(path.extname(file).toLowerCase())) continue
    const name = path.basename(file, path.extname(file)).trim()
    const src = path.join(SRC_DIR, file)
    const out = path.join(OUT_DIR, `${name}.mp4`)
    if (!forceAll && existsSync(out) && (await stat(out)).mtimeMs >= (await stat(src)).mtimeMs) {
      skipped++
      continue
    }
    // 寬度超過 MAX_WIDTH 才縮小（高度取偶數）；yuv420p + faststart：iPhone Safari 可邊下載邊播
    const r = spawnSync(ffmpeg, ['-hide_banner', '-y', '-i', src, '-an',
      '-vf', `scale='min(${MAX_WIDTH},iw)':-2`,
      '-c:v', 'libx264', '-preset', 'slow', '-crf', String(CRF), '-pix_fmt', 'yuv420p',
      '-profile:v', 'high', '-movflags', '+faststart', out], { encoding: 'utf8' })
    if (r.status !== 0) {
      console.error(`✗ ${file} 轉檔失敗：\n${(r.stderr ?? '').split('\n').slice(-5).join('\n')}`)
      continue
    }
    const [s, o] = await Promise.all([stat(src), stat(out)])
    console.log(`✓ 動畫/${file}  ${kb(s.size)} → ${kb(o.size)}`)
    made++
  }
  console.log(`\n完成：新產生 ${made} 個、略過（未變更）${skipped} 個 → public/assets/video/`)
}

main()
