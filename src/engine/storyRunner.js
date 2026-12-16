// 劇情引擎：載入 src/data/story/*.json，建立節點索引，提供查詢與目標解析
import characters from '../data/characters.json'
import { findMissingAssets } from './assets.js'
import { findUndefinedClues } from './clues.js'

// 自動載入所有幕的 JSON（新增 actX.json 不需改程式）
const modules = import.meta.glob('../data/story/*.json', { eager: true })

// 會由引擎自動處理、不需玩家點擊的節點型別
export const AUTO_TYPES = new Set(['jump', 'clue', 'scene'])

export const NODE_TYPES = new Set([
  'dialogue', 'narration', 'caption', 'video', 'closeup', 'choice', 'minigame', 'clue', 'scene', 'jump', 'end',
])

// acts: { act1: { id, title, nodes: [...], index: Map(id -> 位置) } }
export const acts = {}

for (const [path, mod] of Object.entries(modules)) {
  const data = mod.default ?? mod
  const actId = data.act ?? path.split('/').pop().replace('.json', '')
  const nodes = Array.isArray(data.nodes) ? data.nodes : []
  const index = new Map()

  nodes.forEach((node, i) => {
    if (!node.id) node.id = `#${i}` // 未填 id 時自動補上
    if (index.has(node.id)) {
      console.error(`[劇情] ${actId}.json 有重複的節點 id：「${node.id}」`)
    }
    if (!NODE_TYPES.has(node.type)) {
      console.error(`[劇情] ${actId}.json 節點「${node.id}」的 type「${node.type}」無法辨識`)
    }
    index.set(node.id, i)
  })

  acts[actId] = { id: actId, title: data.title ?? actId, nodes, index }
}

// 開發模式：列出劇情／角色引用到、但還沒有檔案的素材，方便追蹤素材進度
if (import.meta.env.DEV) {
  const refs = Object.values(characters).map((c) => c.sprite)
  for (const act of Object.values(acts)) {
    for (const node of act.nodes) {
      refs.push(node.screen, node.bg, node.char, node.params?.bg)
    }
  }
  const missing = findMissingAssets(refs)
  if (missing.length) console.info(`[素材] 尚缺 ${missing.length} 項：`, missing.join('、'))

  const clueIds = Object.values(acts).flatMap((a) => a.nodes.map((n) => n.clueId))
  const undefinedClues = findUndefinedClues(clueIds)
  if (undefinedClues.length) console.warn('[線索] clues.json 尚未定義：', undefinedClues.join('、'))
}

export class StoryError extends Error {}

// 解析跳轉目標：'nodeId'（同一幕）或 'act2:nodeId'（跨幕）或 'act2'（該幕第一個節點）
export function resolveTarget(target, currentActId) {
  if (!target || typeof target !== 'string') {
    throw new StoryError(`跳轉目標空白（目前在 ${currentActId}）`)
  }
  let actId = currentActId
  let nodeId = target
  if (target.includes(':')) {
    ;[actId, nodeId] = target.split(':')
  } else if (acts[target] && !acts[currentActId]?.index.has(target)) {
    actId = target
    nodeId = ''
  }

  const act = acts[actId]
  if (!act) throw new StoryError(`找不到劇情檔「${actId}.json」（跳轉目標：「${target}」）`)
  if (!nodeId) {
    if (!act.nodes.length) throw new StoryError(`${actId}.json 沒有任何節點`)
    return { actId, nodeId: act.nodes[0].id }
  }
  if (!act.index.has(nodeId)) {
    throw new StoryError(`${actId}.json 找不到節點 id「${nodeId}」（跳轉目標：「${target}」）`)
  }
  return { actId, nodeId }
}

export function getNode(actId, nodeId) {
  const act = acts[actId]
  if (!act) return null
  const i = act.index.get(nodeId)
  return i === undefined ? null : act.nodes[i]
}

// 取得預設的下一個節點：優先用 next，否則接陣列中的下一個
export function defaultNext(actId, nodeId) {
  const node = getNode(actId, nodeId)
  if (node?.next) return node.next
  const act = acts[actId]
  const i = act.index.get(nodeId)
  const following = act.nodes[i + 1]
  if (!following) {
    throw new StoryError(`${actId}.json 的最後一個節點「${nodeId}」沒有設定 next，也不是 end`)
  }
  return following.id
}

// 說話者：可填角色 key（如 "alex"）或直接寫名字（如 "委託人"）
export function resolveSpeaker(speaker) {
  if (!speaker) return { name: '', sprite: null }
  const c = characters[speaker]
  if (c) return { name: c.name, sprite: c.sprite }
  const byName = Object.values(characters).find((x) => x.name === speaker)
  if (byName) return { name: byName.name, sprite: byName.sprite }
  return { name: speaker, sprite: null }
}

// 從指定節點往前找最近一次的背景音樂設定（同一幕往前找，找不到再往前一幕找）
// 用途：網址 ?start=幕:節點 直接跳到中間測試時，音樂和正常玩到這裡一樣
export function inheritedBgm(actId, nodeId) {
  const order = Object.keys(acts)
    .filter((id) => /^act\d+$/.test(id))
    .sort((a, b) => Number(a.slice(3)) - Number(b.slice(3)))
  let ai = order.indexOf(actId)
  if (ai < 0) return null
  let i = acts[actId].index.get(nodeId) ?? 0
  for (; ai >= 0; ai--) {
    const nodes = acts[order[ai]].nodes
    for (i = Math.min(i, nodes.length) - 1; i >= 0; i--) {
      const node = nodes[i]
      // 動畫節點的 cues 也可能切換音樂，以最後一個為準
      const cue = [...(node.cues ?? [])].reverse().find((c) => 'bgm' in c)
      if (cue) return cue.bgm ?? ''
      if ('bgm' in node) return node.bgm ?? ''
    }
    i = Infinity
  }
  return null
}
