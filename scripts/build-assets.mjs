// 素材壓縮：把 docs/素材 的原始圖片縮小、轉成 webp，輸出到 public/assets/img/，
// 並產生 src/data/assets.generated.json（檔名 → 路徑），劇情 JSON 直接用檔名（例："01"）就能引用。
// 用法：npm run assets          （只處理有更新的檔案）
//       npm run assets -- --all （全部重新產生）
import { readdir, mkdir, stat, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const ROOT = path.resolve(import.meta.dirname, '..')
const SRC_DIR = path.join(ROOT, 'docs', '素材')
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'img')
const MANIFEST = path.join(ROOT, 'src', 'data', 'assets.generated.json')

const MAX_SIZE = 2000      // 靜態圖最長邊（px）
const MAX_SIZE_ANIM = 1280 // 動畫最長邊（px），動畫影格多，縮小一點
const QUALITY = 82
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp'])

// 走動小人等「角色小圖」：裁掉四周透明邊，讓腳底對齊，並縮小成適合地圖的尺寸（高度 px）
// 新增小人圖時，把檔名（不含副檔名）加到這裡
const SPRITES = {
  1: 480, 2: 480, 3: 480, 指紋: 300,
  // 道具圖（去背）：裁掉透明邊，圖示與特寫卡才會飽滿
  油脂小瓶: 600, 商會文件: 600, 帳本: 600, 圖紙: 800,
  // 線索圖示：原圖四周透明區域過大，裁掉後圖示才不會顯得太小
  '09-2': 600, '09-3': 600, '09-4': 600,
}

// 邊緣有大片淡淡羽化的圖：裁切時忽略不透明度低於此值（0～255）的像素，只保留看得見的部分
const TRIM_ALPHA = { '09-2': 20, '09-3': 20, '09-4': 20 }

// 只取原圖中的一塊（原圖大部分是空白時使用），座標為原圖像素
// rotate：裁切後旋轉角度（順時針，度）
// 保險箱輸入畫面：只裁出鍵盤面板，並轉成直立式（螢幕在上）；按鈕位置寫在 SafeCracker.vue，原圖若調整構圖需一起更新
const CROPS = { 保險箱輸入畫面: { left: 1118, top: 366, width: 399, height: 305, rotate: 270 } }

// 白底圖去背：從圖片四邊往內，把相連的近白色像素改為透明（被線條圍住的白色，例如書頁，會保留）
// 用在特寫卡等有底色的地方，避免出現白色方框
const WHITE_BG = new Set(['43-2（打開）', '44-1'])

// 動畫只播放一次、停在最後一格（不循環）；其他動畫預設無限循環
const ANIM_ONCE = new Set(['07-1'])

// 在整張畫面圖上補字（不修改 docs/素材 原檔，轉檔時才疊上）；座標為原圖 3508×2480 像素
// 名牌：黑框 x 230～630、文字底線約 y 1692，字型與其他名牌（例 72「艾力克斯」）對齊
// 美術若之後在原圖補上字，記得把這裡的設定刪掉，避免重複
const NAMEPLATE = { x: 430, y: 1694, size: 72 }
const TEXT_OVERLAYS = {
  73: [{ ...NAMEPLATE, text: '全場' }], // 原圖名牌空白，劇本說話者為「全場」
}
function overlaySvg(width, height, items) {
  const esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
  const texts = items.map((t) =>
    `<text x="${t.x}" y="${t.y}" text-anchor="middle" font-family="Noto Serif TC, PMingLiU, serif" font-weight="900" font-size="${t.size}" fill="#efefef">${esc(t.text)}</text>`)
  return Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${texts.join('')}</svg>`)
}

// 檔名含這些字的圖片是給開發參考用的（例：「彈窗樣式參考.jpg」），不打包進遊戲
const SKIP_WORDS = ['參考']

// 圖層資料夾：整張畫布（例 3508×2480，與遊戲畫面同比例）上只畫一小塊的分層素材（Boss 戰特效、按鍵…）
// 每張裁掉透明邊、縮小後輸出到 img/<out>/（保留子資料夾），並把「在原畫布上的位置（%）」
// 寫到 src/data/layers.generated.json，程式依這個位置疊回去，對位與美術稿一致
// 程式引用名稱：<out>/子資料夾/檔名（例："boss/招式/王招式1"）
// 縮成畫面寬 2560px（2 倍解析度）時的比例；quality 選填（整張背景圖檔案大，用低一點的品質）
const LAYER_DIRS = [
  { src: '大決戰', out: 'boss', scale: 2560 / 3508 },
  { src: '遊戲主畫面', out: 'title', scale: 2560 / 3508, quality: { 遊戲主畫面: QUALITY } }, // 標題畫面（TitleScreen.vue）
  // 油的遊戲（劇本 h 72-1，OilStir.vue）：廚房、鍋子特寫三階段、勺子、手、顯影劑
  { src: '油的遊戲', out: 'oil', scale: 2400 / 3508, quality: { 1: QUALITY, 2: QUALITY, 3: QUALITY } },
  // 吸塵器遊戲（劇本 f 58-1，ExploreMap 收集模式）：背景、油漬1～5、吸塵桶0～5、角色
  // fullCanvas：不裁透明邊，保留整張畫布（地圖背景要與格子座標對齊）；flop：水平翻轉（角色原圖面向左，遊戲裡預設面向右）
  // 遊戲結束畫面（EndScreen.vue）：結構同標題畫面；rename：原始檔名 → 程式引用名稱（美術給的檔名是亂碼）
  { src: '遊戲結束畫面', out: 'end', scale: 2560 / 3508, quality: { 背景: QUALITY },
    rename: { '000': '背景', 'Image_9FD6AA89-62DB-4B3D-B564-5DB89DB572D7': '按鍵', 'Image_5701FDD5-A6E3-4878-90F6-B103BB3399D0': '按鍵文字' } },
  // 角色簡介（主畫面左上角「?」按鈕開啟，CharacterProfiles.vue）：三張整張角色卡＋按鈕圖示
  { src: '角色簡介', out: 'profile', scale: 2560 / 3508,
    quality: { 艾力克斯: QUALITY, 布利爾: QUALITY, 諾克圖婭: QUALITY }, fullCanvas: ['艾力克斯', '布利爾', '諾克圖婭'],
    rename: { 艾: '艾力克斯', 布: '布利爾', 諾: '諾克圖婭', '未命名的作品 65': '按鈕' } },
  { src: '吸塵器遊戲58-1', out: 'vacuum', scale: 2560 / 3508, quality: { 背景: QUALITY }, fullCanvas: ['背景'], flop: ['角色'] },
]
const LAYERS_MANIFEST = path.join(ROOT, 'src', 'data', 'layers.generated.json')
const LAYER_SKIP = ['對位用'] // 對位參考圖，不打包

const forceAll = process.argv.includes('--all')

async function isUpToDate(src, out) {
  if (forceAll || !existsSync(out)) return false
  const [s, o] = await Promise.all([stat(src), stat(out)])
  return o.mtimeMs >= s.mtimeMs
}

// 依不透明度找出可見範圍（外圍留 2% 邊距，保留柔邊）
async function alphaBox(src, minAlpha) {
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width: w, height: h } = info
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > minAlpha) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  if (x1 < 0) return null
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.02)
  const left = Math.max(0, x0 - pad)
  const top = Math.max(0, y0 - pad)
  return { left, top, width: Math.min(w, x1 + pad + 1) - left, height: Math.min(h, y1 + pad + 1) - top }
}

async function convertSprite(src, out, height, name) {
  const box = name in TRIM_ALPHA ? await alphaBox(src, TRIM_ALPHA[name]) : null
  const trimmed = box
    ? await sharp(src).extract(box).png().toBuffer()
    : await sharp(src).trim({ threshold: 1 }).png().toBuffer()
  await sharp(trimmed).resize({ height, withoutEnlargement: true }).webp({ quality: 88 }).toFile(out)
  return false
}

async function convertCrop(src, out, { rotate = 0, ...area }) {
  const cropped = await sharp(src).extract(area).png().toBuffer()
  await sharp(cropped).rotate(rotate).webp({ quality: 92 }).toFile(out)
  return false
}

async function convertWhiteBg(src, out) {
  const { data, info } = await sharp(src)
    .resize({ width: MAX_SIZE, height: MAX_SIZE, fit: 'inside', withoutEnlargement: true })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width: w, height: h } = info
  const isWhite = (i) => data[i * 4 + 3] === 0 || (data[i * 4] >= 240 && data[i * 4 + 1] >= 240 && data[i * 4 + 2] >= 240)
  const seen = new Uint8Array(w * h)
  const stack = []
  const push = (i) => { if (!seen[i] && isWhite(i)) { seen[i] = 1; stack.push(i) } }
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1) }
  while (stack.length) {
    const i = stack.pop()
    data[i * 4 + 3] = 0
    const x = i % w
    if (x > 0) push(i - 1)
    if (x < w - 1) push(i + 1)
    if (i >= w) push(i - w)
    if (i < w * (h - 1)) push(i + w)
  }
  await sharp(data, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: QUALITY }).toFile(out)
  return false
}

async function convert(src, out, name) {
  const meta = await sharp(src, { animated: true }).metadata()
  const animated = (meta.pages ?? 1) > 1
  const size = animated ? MAX_SIZE_ANIM : MAX_SIZE
  if (!animated && TEXT_OVERLAYS[name]) {
    src = await sharp(src).composite([{ input: overlaySvg(meta.width, meta.height, TEXT_OVERLAYS[name]) }]).png().toBuffer()
  }
  await sharp(src, { animated })
    .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: animated ? 70 : QUALITY, effort: animated ? 2 : 4, ...(ANIM_ONCE.has(name) && { loop: 1 }) })
    .toFile(out)
  return animated
}

const kb = (n) => `${Math.round(n / 1024)}KB`

async function main() {
  if (!existsSync(SRC_DIR)) {
    console.error(`找不到素材資料夾：${SRC_DIR}`)
    process.exit(1)
  }
  await mkdir(OUT_DIR, { recursive: true })

  const files = (await readdir(SRC_DIR))
    .filter((f) => IMAGE_EXT.has(path.extname(f).toLowerCase()))
    .filter((f) => !SKIP_WORDS.some((w) => f.includes(w)))
    .sort((a, b) => a.localeCompare(b, 'zh-Hant', { numeric: true }))

  const manifest = {}
  let made = 0
  let skipped = 0

  for (const file of files) {
    const name = path.basename(file, path.extname(file))
    const src = path.join(SRC_DIR, file)
    const out = path.join(OUT_DIR, `${name}.webp`)
    manifest[name] = `img/${name}.webp`

    if (await isUpToDate(src, out)) {
      skipped++
      continue
    }
    try {
      const animated =
        name in SPRITES ? await convertSprite(src, out, SPRITES[name], name)
        : name in CROPS ? await convertCrop(src, out, CROPS[name])
        : WHITE_BG.has(name) ? await convertWhiteBg(src, out)
        : await convert(src, out, name)
      const [s, o] = await Promise.all([stat(src), stat(out)])
      console.log(`✓ ${file}${animated ? '（動畫）' : ''}  ${kb(s.size)} → ${kb(o.size)}`)
      made++
    } catch (e) {
      console.error(`✗ ${file} 轉檔失敗：${e.message}`)
      delete manifest[name]
    }
  }

  const layerStats = await buildLayers(manifest)
  made += layerStats.made
  skipped += layerStats.skipped

  await writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + '\n', 'utf8')
  console.log(`\n完成：新產生 ${made} 張、略過（未變更）${skipped} 張，共 ${Object.keys(manifest).length} 項 → src/data/assets.generated.json`)

  // 原檔已刪除或改名、但輸出資料夾還留著的舊檔：只列出，不自動刪除（請確認後手動刪除）
  // 圖層資料夾（img/boss/…）另外管理，這裡只檢查 img/ 第一層
  const expected = new Set(Object.values(manifest).filter((p) => p.split('/').length === 2).map((p) => path.basename(p)))
  const layerDirs = new Set(LAYER_DIRS.map((g) => g.out))
  const stale = (await readdir(OUT_DIR)).filter((f) => !expected.has(f) && !layerDirs.has(f))
  if (stale.length) {
    console.log(`\n⚠ public/assets/img/ 有 ${stale.length} 個舊檔已無對應原檔（確認後可手動刪除）：`)
    for (const f of stale) console.log(`  - ${f}`)
  }
}

// 遞迴列出資料夾內的圖片（回傳相對路徑，使用 / 分隔）
async function listImages(dir, rel = '') {
  const out = []
  for (const ent of await readdir(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${ent.name}` : ent.name
    if (ent.isDirectory()) out.push(...(await listImages(dir, r)))
    else if (IMAGE_EXT.has(path.extname(ent.name).toLowerCase())) out.push(r)
  }
  return out
}

// Boss 血條缺「HP/1000」：用 1250 那張為底，數字後三位換成 2000 那張的「000」，
// 綠色填充從一半處之後換成 750 那張的空槽（座標為原圖 3508×2480 像素）
async function makeHp1000(dir) {
  const f = (n) => path.join(dir, `大決戰血條${n}.PNG`)
  if (![1, 4, 5].every((n) => existsSync(f(n)))) return null
  const raw = (n) => sharp(f(n)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const [base, from2000, from750] = await Promise.all([raw(4), raw(1), raw(5)])
  const { width, height } = base.info
  // 把來源圖的某個矩形範圍「原封不動」複製過來（含透明），覆蓋原本的像素
  const copy = (src, { left, top, w, h }) => {
    for (let y = top; y < top + h; y++) {
      const i = (y * width + left) * 4
      src.data.copy(base.data, i, i, i + w * 4)
    }
  }
  copy(from2000, { left: 1510, top: 880, w: 230, h: 135 }) // 數字後三位「000」（到血條外框上緣為止）
  copy(from750, { left: 1787, top: 1000, w: 330, h: 300 }) // 一半之後的填充改為空槽
  return sharp(base.data, { raw: { width, height, channels: 4 } }).png().toBuffer()
}

// 共用血條底圖（左上角色、右上 Boss 都用，樣式完全一致）：由「大決戰血條1」（滿血）去掉圖上的「HP/2000」文字
//   血條滿：保留綠色填充；血條框：再把填充區清成透明（空槽）
// 數字改由程式疊文字，填充依血量比例裁切（位置見 src/components/HpBar.vue）
const HP_TEXT = { left: 1200, top: 880, w: 560, h: 134 } // 文字範圍（到外框上緣之前）
const HP_FILL = { left: 506, top: 1058, w: 2512, h: 195 } // 綠色填充範圍
async function makeHpBase(dir, withFill) {
  const src = path.join(dir, '大決戰血條1.PNG')
  if (!existsSync(src)) return null
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const clear = ({ left, top, w, h }) => {
    for (let y = top; y < top + h; y++) data.fill(0, (y * info.width + left) * 4, (y * info.width + left + w) * 4)
  }
  clear(HP_TEXT)
  if (!withFill) clear(HP_FILL)
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer()
}

async function buildLayers(manifest) {
  const layers = {}
  let made = 0
  let skipped = 0
  for (const g of LAYER_DIRS) {
    const dir = path.join(SRC_DIR, g.src)
    if (!existsSync(dir)) continue
    const items = (await listImages(dir))
      .filter((r) => !LAYER_SKIP.some((w) => path.basename(r).includes(w)))
      .map((r) => ({ rel: r.replace(/\.[^.]+$/, '').trim(), src: path.join(dir, r) }))
      .map((it) => ({ ...it, rel: g.rename?.[it.rel] ?? it.rel }))
    // 自動補的血條（以 1250 那張的更新時間判斷是否要重做）
    if (existsSync(path.join(dir, '大決戰血條4.PNG'))) {
      items.push({ rel: '大決戰血條1000', src: path.join(dir, '大決戰血條4.PNG'), make: () => makeHp1000(dir) })
    }
    // 主角群被打到的特效：原圖上方是爆炸、下方是「-100」，中間隔很遠，切成兩張分別擺放
    const heroHit = path.join(dir, '招式', '主角群被打到的特效.png')
    if (existsSync(heroHit)) {
      const cut = (area) => () => sharp(heroHit).extract(area).png().toBuffer()
      items.push({ rel: '招式/主角群被打到_爆炸', src: heroHit, make: cut({ left: 960, top: 30, width: 640, height: 940 }) })
      items.push({ rel: '招式/主角群被打到_數字', src: heroHit, make: cut({ left: 720, top: 3050, width: 840, height: 350 }) })
    }
    if (existsSync(path.join(dir, '大決戰血條1.PNG'))) {
      const src = path.join(dir, '大決戰血條1.PNG')
      items.push({ rel: '血條滿', src, make: () => makeHpBase(dir, true) })
      items.push({ rel: '血條框', src, make: () => makeHpBase(dir, false) })
    }
    for (const it of items) {
      const key = `${g.out}/${it.rel}`
      const out = path.join(OUT_DIR, g.out, `${it.rel}.webp`)
      await mkdir(path.dirname(out), { recursive: true })
      const input = it.make ? await it.make() : it.src
      if (!input) continue
      manifest[key] = `img/${g.out}/${it.rel}.webp`
      const meta = await sharp(input).metadata()
      const whole = { left: 0, top: 0, width: meta.width, height: meta.height }
      const box = g.fullCanvas?.includes(it.rel) ? whole : (await alphaBox(input, 8)) ?? whole
      const pct = (v, t) => +((v / t) * 100).toFixed(3)
      layers[key] = {
        x: pct(box.left, meta.width), y: pct(box.top, meta.height),
        w: pct(box.width, meta.width), h: pct(box.height, meta.height),
        canvas: [meta.width, meta.height],
      }
      if (await isUpToDate(it.src, out)) {
        skipped++
        continue
      }
      const width = Math.max(1, Math.round(box.width * g.scale))
      await sharp(await sharp(input).extract(box).png().toBuffer())
        .flop(!!g.flop?.includes(it.rel))
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: g.quality?.[it.rel] ?? 88 })
        .toFile(out)
      console.log(`✓ ${g.src}/${it.rel}  ${kb((await stat(out)).size)}`)
      made++
    }
  }
  await writeFile(LAYERS_MANIFEST, JSON.stringify(layers, null, 2) + '\n', 'utf8')
  return { made, skipped }
}

main()
