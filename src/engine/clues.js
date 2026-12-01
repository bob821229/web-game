// 線索／道具資料：讀取 src/data/clues.json
import data from '../data/clues.json'

export const KIND_LABEL = { item: '道具', clue: '線索' }

export function getClue(id) {
  const c = data[id]
  if (!c || id.startsWith('_')) {
    return { id, kind: 'clue', name: id, icon: '', desc: '（clues.json 尚未定義這個項目）' }
  }
  return { id, kind: 'clue', icon: '', desc: '', ...c }
}

// 開發時檢查劇情中的 clueId 是否都有定義
export function findUndefinedClues(ids) {
  return [...new Set(ids)].filter((id) => id && !(id in data))
}
