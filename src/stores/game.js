// 遊戲狀態：目前幕／節點、背景、立繪、線索、旗標
import { defineStore } from 'pinia'
import {
  AUTO_TYPES, StoryError, defaultNext, getNode, inheritedBgm, resolveSpeaker, resolveTarget,
} from '../engine/storyRunner.js'
import { prefetchAsset, prefetchVideo, resolveAsset } from '../engine/assets.js'
import { playSfx } from '../engine/audio.js'

const START = 'act1'
const MAX_AUTO_STEPS = 100 // 防止 jump 互相指向造成無窮迴圈
// 「跳過」按鈕一次略過的段落類型：黑屏字幕卡與動畫影片
const SEGMENT_TYPES = new Set(['caption', 'video'])
const PREFETCH_AHEAD = 4   // 預先下載後面幾個節點的畫面圖（手機網路換頁不黑屏）

export const useGameStore = defineStore('game', {
  state: () => ({
    started: false,
    actId: null,
    nodeId: null,
    bg: '',
    char: '',
    screen: '',     // 整張畫面圖（背景＋角色＋台詞都畫好的圖），只在該節點顯示
    bgm: '',        // 目前的背景音樂名稱（延續到下一個帶 bgm 的節點為止）
    bgmFade: null,  // 本次切換的淡入淡出秒數（null＝預設）
    clues: [],      // 已取得線索／道具 id
    lastClue: null, // 最近取得的線索（ClueToast 提示用）
    clueSeq: 0,     // 每取得一次 +1，讓提示可重複觸發
    flags: {},
    scenes: {},     // 探索場景進度（角色位置、已調查物件），以 sceneId 區分
    error: '',
  }),

  getters: {
    node: (s) => (s.actId ? getNode(s.actId, s.nodeId) : null),
    // 有整張畫面圖且檔案存在時，改顯示圖片、隱藏程式對話框；沒有圖則退回程式對話框
    screenShown: (s) => !!s.screen && !resolveAsset(s.screen).missing,
    speaker() {
      return this.node?.type === 'dialogue' ? resolveSpeaker(this.node.speaker) : null
    },
  },

  actions: {
    start(target = START) {
      this.$reset()
      this.started = true
      // 從中間節點開始（?start=幕:節點）時，先接上前面延續下來的背景音樂
      if (target !== START) {
        try {
          const { actId, nodeId } = resolveTarget(target, START)
          this.bgm = inheritedBgm(actId, nodeId) ?? ''
        } catch { /* 目標錯誤交給 goTo 顯示 */ }
      }
      this.goTo(target)
    },

    // 回到標題畫面
    backToTitle() {
      this.$reset()
    },

    // 跳到指定目標，並自動處理 jump／clue 節點
    goTo(target) {
      try {
        let { actId, nodeId } = resolveTarget(target, this.actId ?? START)
        for (let step = 0; step < MAX_AUTO_STEPS; step++) {
          this.actId = actId
          this.nodeId = nodeId
          const node = getNode(actId, nodeId)
          this.applyVisuals(node)
          this.applyAudio(node)
          this.playNodeSfx(node)

          if (!AUTO_TYPES.has(node.type)) return this.prefetchAhead(actId, nodeId)
          if (node.type === 'clue') this.addClue(node.clueId)
          if (node.type === 'scene') this.applySceneNode(node)
          const next = node.type === 'jump' ? node.next : defaultNext(actId, nodeId)
          ;({ actId, nodeId } = resolveTarget(next, actId))
        }
        throw new StoryError(`連續自動跳轉超過 ${MAX_AUTO_STEPS} 次，可能有 jump 互相指向`)
      } catch (e) {
        this.fail(e)
      }
    },

    // 沿著劇情往後看幾個節點，預先下載整張畫面圖；遇到選項或結尾就停（只是優化，出錯不影響遊戲）
    prefetchAhead(actId, nodeId) {
      try {
        for (let i = 0; i < PREFETCH_AHEAD; i++) {
          const node = getNode(actId, nodeId)
          if (node.type === 'choice' || node.type === 'end') return
          const next = node.next ?? node.onSuccess ?? node.params?.next ?? defaultNext(actId, nodeId)
          ;({ actId, nodeId } = resolveTarget(next, actId))
          const target = getNode(actId, nodeId)
          if (target.screen) prefetchAsset(target.screen)
          if (target.bg) prefetchAsset(target.bg)
          if (target.video) prefetchVideo(target.video)
        }
      } catch {
        // 預載失敗不處理
      }
    },

    // 玩家點擊推進
    advance() {
      const node = this.node
      if (!node || this.error) return
      if (node.type === 'choice' || node.type === 'minigame' || node.type === 'end') return
      try {
        this.goTo(defaultNext(this.actId, this.nodeId))
      } catch (e) {
        this.fail(e)
      }
    },

    // 跳過整段動畫／字幕：從目前節點往後找，直到第一個不是字幕卡／動畫影片的節點
    // 節點可用 skipTo 直接指定落點；途中經過的線索／道具仍會取得，不會因跳過而遺漏
    skipSegment() {
      const node = this.node
      if (!node || !SEGMENT_TYPES.has(node.type)) return
      try {
        if (node.skipTo) return this.goTo(node.skipTo)
        let actId = this.actId
        let nodeId = this.nodeId
        for (let step = 0; step < MAX_AUTO_STEPS; step++) {
          const cur = getNode(actId, nodeId)
          this.applyAudio(cur) // 跳過的字幕若有切換音樂，仍要套用
          for (const cue of cur.cues ?? []) this.applyAudio(cue) // 影片 cues 裡的音樂切換也一樣
          if (cur.skipTo) return this.goTo(cur.skipTo)
          if (cur.type === 'clue') this.addClue(cur.clueId)
          else if (cur.type === 'scene') this.applySceneNode(cur)
          else if (!SEGMENT_TYPES.has(cur.type) && cur.type !== 'jump') {
            return this.goTo(`${actId}:${nodeId}`)
          }
          const next = cur.type === 'jump' ? cur.next : defaultNext(actId, nodeId)
          ;({ actId, nodeId } = resolveTarget(next, actId))
        }
        throw new StoryError(`跳過時連續經過超過 ${MAX_AUTO_STEPS} 個節點，請確認劇情是否有迴圈`)
      } catch (e) {
        this.fail(e)
      }
    },

    choose(option) {
      if (option?.flag) this.flags[option.flag] = true
      this.goTo(option.next)
    },

    // 小遊戲結束時呼叫
    finishMinigame(success = true) {
      const node = this.node
      const target = success ? node.onSuccess : node.onFail
      this.goTo(target ?? defaultNext(this.actId, this.nodeId))
    },

    // 節點可帶 screen 顯示整張畫面圖（不延續到下一個節點）；
    // 節點可帶 bg／char 改變畫面；
    // dialogue 未指定 char 時顯示說話者的立繪（說話者沒有立繪，例如路人，則隱藏）；narration 維持原畫面
    applyVisuals(node) {
      this.screen = node.screen ?? ''
      if ('bg' in node) this.bg = node.bg ?? ''
      if ('char' in node) {
        this.char = node.char ?? ''
      } else if (node.type === 'dialogue') {
        this.char = resolveSpeaker(node.speaker).sprite ?? ''
      }
    },

    // 節點可帶 bgm 切換背景音樂（名稱為 public/assets/audio/bgm 的檔名），延續到下一個帶 bgm 的節點；
    // "bgm": "" 表示淡出停止；可加 "bgmFade": 秒數 指定淡出速度（例：0.15＝音樂突然停止）
    applyAudio(node) {
      if ('bgm' in node) {
        this.bgmFade = node.bgmFade ?? null
        this.bgm = node.bgm ?? ''
      }
    },
    // 節點音效："sfx": "名稱" 或 { "name": "名稱", "maxSec": 秒數 }；跳過整段字幕時不播
    playNodeSfx(node) {
      if (!node.sfx) return
      const { name, maxSec } = typeof node.sfx === 'string' ? { name: node.sfx } : node.sfx
      playSfx(name, { maxSec })
    },

    addClue(id) {
      if (!id) return
      if (!this.clues.includes(id)) this.clues.push(id)
      this.lastClue = id
      this.clueSeq++
    },

    // scene 節點：調整探索場景進度
    //   { "type": "scene", "sceneId": "office", "reset": true }   角色回到入口（已調查的物件保留）
    //   { "type": "scene", "sceneId": "office", "done": "safe" }  將物件標記為已完成
    applySceneNode(node) {
      const cur = this.scenes[node.sceneId] ?? {}
      const next = { ...cur }
      if (node.reset) {
        delete next.x
        delete next.y
        delete next.trail
        delete next.memberFacing
      }
      if (node.done && !(cur.done ?? []).includes(node.done)) next.done = [...(cur.done ?? []), node.done]
      this.scenes[node.sceneId] = next
    },

    getScene(id) {
      return id ? this.scenes[id] ?? null : null
    },
    saveScene(id, data) {
      if (id) this.scenes[id] = { ...(this.scenes[id] ?? {}), ...data }
    },

    setFlag(key, value = true) {
      this.flags[key] = value
    },

    fail(e) {
      const msg = e instanceof StoryError ? e.message : `未預期的錯誤：${e?.message ?? e}`
      console.error(`[劇情] ${msg}`, e instanceof StoryError ? '' : e)
      this.error = msg
    },
  },
})
