// 產生遊戲正式網址的 QR Code（S22）
// 用法：npm run qrcode
// 產出：docs/qrcode.png（高解析，適合印刷／投影）、docs/qrcode.svg（向量，可任意放大）
import QRCode from 'qrcode'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const URL = 'https://bob821229.github.io/web-game/'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const options = {
  errorCorrectionLevel: 'H', // 最高容錯（約 30%），印刷髒污或投影模糊仍可掃描
  margin: 4, // 四周保留標準的 4 格白邊
  color: { dark: '#000000', light: '#ffffff' },
}

await QRCode.toFile(path.join(root, 'docs/qrcode.png'), URL, { ...options, width: 1200 })
await QRCode.toFile(path.join(root, 'docs/qrcode.svg'), URL, { ...options, type: 'svg' })

console.log(`QR Code 已產生：docs/qrcode.png、docs/qrcode.svg → ${URL}`)
