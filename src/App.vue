<script setup>
import { computed } from 'vue'
import GameStage from './components/GameStage.vue'
import SceneView from './components/SceneView.vue'
import DialogueBox from './components/DialogueBox.vue'
import DebugNodeView from './components/DebugNodeView.vue'
import { useGameStore } from './stores/game.js'

const game = useGameStore()
game.start()

const isDev = import.meta.env.DEV
const isTalk = computed(
  () => !game.error && ['dialogue', 'narration'].includes(game.node?.type),
)
</script>

<template>
  <GameStage>
    <SceneView :bg="game.bg" :char="game.char">
      <DialogueBox
        v-if="isTalk"
        :type="game.node.type"
        :name="game.speaker?.name ?? ''"
        :text="game.node.text ?? ''"
        :node-key="`${game.actId}:${game.nodeId}`"
        @advance="game.advance()"
      />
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
