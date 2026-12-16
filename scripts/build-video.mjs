// 動畫影片轉檔：把 docs/素材/動畫 裡的原始影片（Procreate 匯出的 mp4，約 3500px 寬）
// 縮小、重新壓縮成手機可順暢播放的 H.264 mp4（不含聲音，音效由劇情節點另外播放），
// 輸出到 public/assets/video/<檔名>.mp4，劇情 JSON 的 video 節點直接用檔名（例："a-1"）引用。
// 另外也把「連續圖」資料夾組成影片（SEQUENCES，例：m-1 新聞 20 張圖 → 4 則新聞各循環 2 秒）
// 用法：npm run video          （只處理有更新的檔案）
//       npm run video -- --all （全部重新產生）
import { readdir, mkdir, stat, writeFile, rm } from 'node:fs/promises'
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

// 連續圖 → 影片：dir 內的圖依檔名數字排序，每 group 張為一組（一則），每組以 fps 循環播放 holdSec 秒
// split：true 時每組各輸出一支 <name>-1.mp4、<name>-2.mp4…（給 loop 影片節點逐則點擊播放）
const SEQUENCES = [
  // 第七幕新聞快訊：4 則新聞各一支影片，劇情中循環播放、點擊換下一則（台標閃爍）
  { name: 'm-1', dir: 'm-1新聞', group: 5, fps: 3, holdSec: 5, split: true },
]

// 多段動畫接成一支連續影片（中間不停頓），parts 為 docs/素材/動畫 的檔名（不含副檔名）
const JOINS = [
  { name: 'a-1_a-2', parts: ['a-1', 'a-2'] }, // 第一幕開場：煙囪 → 蒸氣，一路播完
  { name: 'b-1', parts: ['b-1(1)', 'b-1(2)'] }, // 第一幕路人發病：咬炸雞 → 雜訊 → 吐黑油 → 手臂裂紋
]

const forceAll = process.argv.includes('--all')
const kb = (n) => `${Math.round(n / 1024)}KB`

const SCALE = `scale='min(${MAX_WIDTH},iw)':-2`

// complex：args 已用 -filter_complex 自帶縮放時傳 true，不再加 -vf（兩者不能並用）
async function encode(args, out, complex = false) {
  const r = spawnSync(ffmpeg, ['-hide_banner', '-y', ...args, '-an',
    ...(complex ? [] : ['-vf', SCALE]),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', String(CRF), '-pix_fmt', 'yuv420p',
    '-profile:v', 'high', '-movflags', '+faststart', out], { encoding: 'utf8' })
  return { ok: r.status === 0, log: r.stderr ?? '' }
}

// 連續圖：寫一份 ffmpeg concat 清單（每格停 1/fps 秒），組成影片
async function encodeFrames(seq, dir, groups, out) {
  const per = Math.round(seq.fps * seq.holdSec) // 每則新聞播幾格
  const lines = []
  for (const frames of groups) {
    for (let i = 0; i < per; i++) {
      lines.push(`file '${path.join(dir, frames[i % frames.length]).replace(/\\/g, '/')}'`, `duration ${1 / seq.fps}`)
    }
  }
  lines.push(lines.at(-2)) // concat 清單最後一格要再寫一次，最後的 duration 才會生效
  const list = path.join(OUT_DIR, `${path.basename(out, '.mp4')}.txt`)
  await writeFile(list, lines.join('\n'), 'utf8')
  const r = await encode(['-f', 'concat', '-safe', '0', '-i', list, '-r', String(seq.fps)], out)
  await rm(list)
  if (!r.ok) {
    console.error(`✗ ${seq.dir} → ${path.basename(out)} 轉檔失敗：\n${r.log.split('\n').slice(-5).join('\n')}`)
    return false
  }
  console.log(`✓ ${seq.dir}（${groups.flat().length} 張）→ ${path.basename(out)}  ${kb((await stat(out)).size)}`)
  return true
}

async function buildSequence(seq) {
  const dir = path.join(ROOT, 'docs', '素材', seq.dir)
  if (!existsSync(dir)) return 'skip'
  const files = (await readdir(dir)).filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
    .sort((a, b) => parseInt(a) - parseInt(b))
  const groups = []
  for (let g = 0; g < files.length; g += seq.group) groups.push(files.slice(g, g + seq.group))
  const jobs = seq.split
    ? groups.map((frames, i) => ({ groups: [frames], out: path.join(OUT_DIR, `${seq.name}-${i + 1}.mp4`) }))
    : [{ groups, out: path.join(OUT_DIR, `${seq.name}.mp4`) }]
  if (!forceAll && jobs.every((j) => existsSync(j.out))) {
    const outTime = Math.min(...await Promise.all(jobs.map(async (j) => (await stat(j.out)).mtimeMs)))
    const times = await Promise.all(files.map(async (f) => (await stat(path.join(dir, f))).mtimeMs))
    if (times.every((t) => t <= outTime)) return 'skip'
  }
  let ok = true
  for (const j of jobs) ok = (await encodeFrames(seq, dir, j.groups, j.out)) && ok
  return ok ? 'made' : 'fail'
}

async function buildJoin(join, files) {
  const srcs = join.parts.map((p) => files.find((f) => path.basename(f, path.extname(f)).trim() === p))
  if (srcs.some((f) => !f)) return 'skip'
  const paths = srcs.map((f) => path.join(SRC_DIR, f))
  const out = path.join(OUT_DIR, `${join.name}.mp4`)
  if (!forceAll && existsSync(out)) {
    const outTime = (await stat(out)).mtimeMs
    const times = await Promise.all(paths.map(async (p) => (await stat(p)).mtimeMs))
    if (times.every((t) => t <= outTime)) return 'skip'
  }
  const inputs = paths.flatMap((p) => ['-i', p])
  const streams = paths.map((_, i) => `[${i}:v]`).join('')
  const r = await encode([...inputs, '-filter_complex', `${streams}concat=n=${paths.length}:v=1:a=0,${SCALE}`], out, true)
  if (!r.ok) {
    console.error(`✗ ${join.name} 串接失敗：\n${r.log.split('\n').slice(-5).join('\n')}`)
    return 'fail'
  }
  console.log(`✓ ${join.parts.join(' + ')} → ${join.name}.mp4  ${kb((await stat(out)).size)}`)
  return 'made'
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true })
  let made = 0
  let skipped = 0
  for (const seq of SEQUENCES) {
    const r = await buildSequence(seq)
    if (r === 'made') made++
    else if (r === 'skip') skipped++
  }
  if (!existsSync(SRC_DIR)) return console.log('找不到 docs/素材/動畫，略過')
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
    const r = await encode(['-i', src], out)
    if (!r.ok) {
      console.error(`✗ ${file} 轉檔失敗：\n${r.log.split('\n').slice(-5).join('\n')}`)
      continue
    }
    const [s, o] = await Promise.all([stat(src), stat(out)])
    console.log(`✓ 動畫/${file}  ${kb(s.size)} → ${kb(o.size)}`)
    made++
  }
  const files = await readdir(SRC_DIR)
  for (const join of JOINS) {
    const r = await buildJoin(join, files)
    if (r === 'made') made++
    else if (r === 'skip') skipped++
  }
  console.log(`\n完成：新產生 ${made} 個、略過（未變更）${skipped} 個 → public/assets/video/`)
}

main()
