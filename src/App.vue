<script setup>
import { computed } from 'vue'
import GameStage from './components/GameStage.vue'
import SceneView from './components/SceneView.vue'
import DialogueBox from './components/DialogueBox.vue'
import DebugNodeView from './components/DebugNodeView.vue'
import MinigameHost from './components/MinigameHost.vue'
import TapToAdvance from './components/TapToAdvance.vue'
import { useGameStore } from './stores/game.js'

const game = useGameStore()
// 開發測試：網址加 ?start=act1:t_005 可直接從指定節點開始
game.start(new URLSearchParams(window.location.search).get('start') || undefined)

const isDev = import.meta.env.DEV
const isTalk = computed(
  () => !game.error && ['dialogue', 'narration'].includes(game.node?.type),
)
</script>

<template>
  <GameStage>
    <SceneView :bg="game.bg" :char="game.screenShown ? '' : game.char" :screen="game.screen">
      <!-- 有整張畫面圖：台詞已畫在圖上，只需點擊推進 -->
      <TapToAdvance
        v-if="isTalk && game.screenShown"
        @advance="game.advance()"
      />
      <DialogueBox
        v-else-if="isTalk"
        :type="game.node.type"
        :name="game.speaker?.name ?? ''"
        :text="game.node.text ?? ''"
        :node-key="`${game.actId}:${game.nodeId}`"
        @advance="game.advance()"
      />
      <MinigameHost v-else-if="!game.error && game.node?.type === 'minigame'" />
      <DebugNodeView v-else />

      <!-- 開發模式才顯示的節點資訊（正式網站不會出現） -->
      <div v-if="isDev" class="dev-info">
        {{ game.actId }}:{{ game.nodeId }}｜{{ game.node?.type }}｜線索：{{ game.clues.join('、') || '無' }}
      </div>
    </SceneView>
  </GameStage>
</template>

<style scoped>
.dev-info {
  position: absolute;
  left: 12px;
  top: 12px;
  padding: 4px 10px;
  background: rgba(0, 0, 0, 0.6);
  font-size: 16px;
  font-family: monospace;
  pointer-events: none;
}
</style>
