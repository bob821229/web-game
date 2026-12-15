// 聲音轉檔：把 docs/素材/背景音樂、docs/素材/音效 裡的原始檔（可以是錄影 .mp4/.mov 或任何聲音檔）
// 只取出聲音、修掉頭尾空白，轉成 mp3，輸出到 public/assets/audio/bgm、public/assets/audio/sfx。
// 用法：npm run audio          （只處理有更新的檔案）
//       npm run audio -- --all （全部重新產生）
import { readdir, mkdir, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import ffmpeg from 'ffmpeg-static'

const ROOT = path.resolve(import.meta.dirname, '..')
const SRC_ROOT = path.join(ROOT, 'docs', '素材')
const OUT_ROOT = path.join(ROOT, 'public', 'assets', 'audio')

// 來源資料夾 → 輸出資料夾與位元率（背景音樂音質高一點，音效檔小、用較低位元率即可）
const GROUPS = [
  { src: '背景音樂', out: 'bgm', bitrate: '128k' },
  { src: '音效', out: 'sfx', bitrate: '96k' },
]
// 個別檔案的轉檔設定（覆蓋上面的位元率）：檔案長的音樂壓小一點，手機網路才不會等太久
// ac：聲道數（1＝單聲道，同樣位元率下音質較好、手機喇叭聽不出差別）
// af：修掉頭尾空白後再套用的 ffmpeg 音訊濾鏡（裁切、放大音量等）
const OVERRIDES = {
  主畫面: { bitrate: '48k', ac: 1 }, // 約 1 分 53 秒，128k 立體聲要 1.7MB → 約 0.65MB
  // 原檔 15 秒、錄得很小聲（最大 -26.5dB），裡面有好幾下碰杯：只取第一下（前 1.2 秒）、放大 20dB、結尾淡出
  酒杯碰撞聲: { af: 'atrim=0:1.2,volume=20dB,afade=t=out:st=0.8:d=0.4' },
}
// 不轉檔的來源檔（檔名不含副檔名）：與其他檔案內容重複的備份
const SKIP = new Set(['遊戲開始按鍵聲.']) // 與「遊戲開始按鍵.mp3」相同
const MEDIA_EXT =new Set(['.mp3', '.m4a', '.aac', '.wav', '.ogg', '.flac', '.mp4', '.mov', '.webm'])

// 修掉頭尾低於 -50dB 的空白（錄影開頭/結尾常有一小段無聲）
const TRIM = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse'

const forceAll = process.argv.includes('--all')

function run(args) {
  const r = spawnSync(ffmpeg, ['-hide_banner', ...args], { encoding: 'utf8' })
  return { ok: r.status === 0, log: r.stderr ?? '' }
}

// 取得長度與音量（平均／最大，dB）
function probe(file) {
  const { log } = run(['-i', file, '-af', 'volumedetect', '-f', 'null', '-'])
  const t = log.match(/time=(\d+):(\d+):([\d.]+)/g)?.pop()?.match(/(\d+):(\d+):([\d.]+)/)
  return {
    sec: t ? +t[1] * 3600 + +t[2] * 60 + +t[3] : NaN,
    mean: log.match(/mean_volume: (-?[\d.]+) dB/)?.[1],
    max: log.match(/max_volume: (-?[\d.]+) dB/)?.[1],
  }
}

const kb = (n) => `${Math.round(n / 1024)}KB`

async function main() {
  let made = 0
  let skipped = 0
  for (const g of GROUPS) {
    const srcDir = path.join(SRC_ROOT, g.src)
    if (!existsSync(srcDir)) continue
    const outDir = path.join(OUT_ROOT, g.out)
    await mkdir(outDir, { recursive: true })

    const files = (await readdir(srcDir)).filter((f) => MEDIA_EXT.has(path.extname(f).toLowerCase()))
    for (const file of files) {
      const name = path.basename(file, path.extname(file))
      if (SKIP.has(name)) continue
      const src = path.join(srcDir, file)
      const out = path.join(outDir, `${name}.mp3`)
      if (!forceAll && existsSync(out) && (await stat(out)).mtimeMs >= (await stat(src)).mtimeMs) {
        skipped++
        continue
      }
      // -vn 丟掉影像；44.1kHz 立體聲 mp3（OVERRIDES 可個別調整）
      const opt = OVERRIDES[name] ?? {}
      const r = run(['-y', '-i', src, '-vn', '-af', opt.af ? `${TRIM},${opt.af}` : TRIM, '-ar', '44100', '-ac', String(opt.ac ?? 2),
        '-c:a', 'libmp3lame', '-b:a', opt.bitrate ?? g.bitrate, out])
      if (!r.ok) {
        console.error(`✗ ${g.src}/${file} 轉檔失敗：\n${r.log.split('\n').slice(-5).join('\n')}`)
        continue
      }
      const before = probe(src)
      const after = probe(out)
      const [s, o] = await Promise.all([stat(src), stat(out)])
      console.log(
        `✓ ${g.src}/${file}  ${kb(s.size)} → ${kb(o.size)}  ` +
          `${before.sec.toFixed(2)}s → ${after.sec.toFixed(2)}s  音量 平均 ${after.mean}dB／最大 ${after.max}dB`,
      )
      made++
    }
  }
  console.log(`\n完成：新產生 ${made} 個、略過（未變更）${skipped} 個 → public/assets/audio/`)
}

main()
