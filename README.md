# 奧利亞密案

《奧利亞密案》第一章〈金色之下〉是一款蒸氣龐克風格的 2D 視覺小說網頁遊戲，結合推理與小遊戲，主題是食品安全、企業利益，以及真相與謊言。

- **線上遊玩**：https://bob821229.github.io/web-game/
- **QR Code**：`docs/qrcode.png`（印刷或投影用）、`docs/qrcode.svg`（向量檔，可任意放大）
- **建議裝置**：手機橫向。在 Android 和 iPad 上按 Start 後，遊戲會自動進入全螢幕並鎖定橫向。

## 技術

- [Vue 3](https://vuejs.org/) 加 [Pinia](https://pinia.vuejs.org/)，用 [Vite](https://vite.dev/) 建置
- 劇情內容全部寫在 JSON 檔裡，調整劇情不用改程式
- 用 `sharp` 處理圖片，用 `ffmpeg-static` 處理聲音和影片
- 推送到 `main` 分支後，GitHub Actions 會自動部署到 GitHub Pages

## 快速開始

需要 Node.js 22 以上的版本。

```bash
npm install
npm run dev
```

開啟 http://localhost:5173/web-game/ 就能預覽。

## 指令

| 指令 | 用途 |
|---|---|
| `npm run dev` | 啟動開發伺服器 |
| `npm run build` | 建置正式版，輸出到 `dist/` |
| `npm run preview` | 預覽建置好的正式版 |
| `npm run assets` | 壓縮圖片素材：把 `docs/素材` 的圖轉成 webp，輸出到 `public/assets/img/` |
| `npm run audio` | 轉檔聲音：把背景音樂和音效轉成 mp3，並修掉頭尾的空白 |
| `npm run video` | 轉檔動畫：把影片縮小並壓縮成 H.264 mp4，也負責串接分段影片、把連續圖組成影片 |
| `npm run qrcode` | 產生遊戲網址的 QR Code |

`assets`、`audio`、`video` 三個轉檔指令預設只處理有更新的檔案；在指令後面加上 `-- --all`，就會全部重新產生，例如 `npm run assets -- --all`。

## 專案結構

```
docs/
  素材/                 原始素材（畫面圖、角色、動畫、背景音樂、音效…）
  劇情對話詳細.pdf      劇本
  驗收清單.md           每一步的驗收項目與結果
scripts/                素材轉檔腳本（assets、audio、video、qrcode）
public/assets/          轉檔後的素材（img、audio、video），遊戲直接讀取
src/
  data/story/           劇情 JSON（act1～act7）
  data/*.generated.json 轉檔腳本自動產生的素材清單（請勿手動修改）
  data/characters.json  角色資料
  data/clues.json       線索／道具資料
  components/           畫面元件（對話框、字幕、動畫、標題、結尾、角色簡介…）
  minigames/            小遊戲
  engine/               劇情推進、音效、素材讀取等核心邏輯
  stores/game.js        遊戲狀態（Pinia）
```

## 劇情 JSON

每一幕是一個 JSON 檔，`nodes` 陣列裡的節點會依序播放。常用的節點類型如下：

| 類型 | 說明 |
|---|---|
| `dialogue` | 角色對話（`speaker`、`text`） |
| `narration` | 旁白 |
| `caption` | 黑底字幕或標題（`heading`、`lines`） |
| `video` | 播放動畫（`video`），可以用 `cues` 在指定秒數播音效或切換音樂 |
| `minigame` | 小遊戲（`game`） |
| `closeup` | 道具或文件特寫 |
| `end` | 結尾畫面 |
| `jump` | 跳到其他幕或節點（`next`） |

共用欄位：

- `screen`：整張畫面圖的檔名（例如 `"1-1"`）。設定後會顯示這張圖，台詞和字幕已經畫在圖上，玩家點擊就會前進。
- `bgm`：切換背景音樂，`""` 代表停止。沒有設定時，會延續上一首。
- `sfx`：播放音效。

範例：

```json
{ "id": "a1_014", "type": "caption", "screen": "1-1",
  "lines": ["諾克圖婭：「最近的醫院，好像都快被塞爆了。」"] }
```

## 新增素材的流程

1. 把原始檔放進 `docs/素材/` 對應的資料夾。
   - 畫面圖用劇本編號命名，例如 `1-1.jpg`、`64-1.jpg`。
   - 動畫放在 `動畫/`，背景音樂放在 `背景音樂/`，音效放在 `音效/`。
2. 依素材種類執行 `npm run assets`、`npm run audio` 或 `npm run video`。
3. 在劇情 JSON 裡用檔名引用新素材，例如 `"screen": "1-1"`、`"video": "e-1"`、`"bgm": "工廠"`。
4. 音量要調整的話，改 `src/engine/audio.js` 的 `BGM_VOLUME`、`SFX_VOLUME`。

轉檔後的素材要一起 commit，GitHub Actions 只負責建置網站，不會重新轉檔。

## 測試技巧

- **直接跳到指定節點**：在網址後面加上 `?start=幕:節點id`，例如 http://localhost:5173/web-game/?start=act3:a3_intro 。這樣可以略過標題畫面，直接從那個節點開始。
- **查看目前節點**：開發模式下，畫面上會顯示目前的幕、節點、畫面圖和已取得的線索，正式網站不會出現。

## 部署

推送到 `main` 分支後，`.github/workflows/deploy.yml` 會自動執行 `npm ci` 和 `npm run build`，再部署到 GitHub Pages。

第一次使用前要先設定 GitHub 儲存庫：Settings → Pages → Build and deployment → Source 選「GitHub Actions」。
