<script setup>
import GameStage from './components/GameStage.vue'
import SceneView from './components/SceneView.vue'
import DebugNodeView from './components/DebugNodeView.vue'
import { useGameStore } from './stores/game.js'

const game = useGameStore()
game.start()
</script>

<template>
  <GameStage>
    <SceneView :bg="game.bg" :char="game.char">
      <DebugNodeView />
    </SceneView>
  </GameStage>
</template>
