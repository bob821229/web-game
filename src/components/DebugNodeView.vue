<script setup>
// 暫時的除錯畫面：顯示尚未有正式元件的節點（choice／end）與劇情錯誤，S8、S16 會陸續替換
import { useGameStore } from '../stores/game.js'

const game = useGameStore()
</script>

<template>
  <div class="debug" @click="game.advance()">
    <div v-if="game.error" class="error" @click.stop>
      <strong>劇情錯誤</strong>
      <p>{{ game.error }}</p>
      <button @click="game.start()">從頭開始</button>
    </div>

    <div v-else-if="game.node" class="box">
      <template v-if="game.node.type === 'choice'">
        <p>{{ game.node.text }}</p>
        <button v-for="opt in game.node.options" :key="opt.text" @click.stop="game.choose(opt)">
          {{ opt.text }}
        </button>
      </template>
      <template v-else-if="game.node.type === 'end'">
        <p>{{ game.node.text || '【END】' }}</p>
        <button @click.stop="game.backToTitle()">回到標題</button>
      </template>
      <template v-else>
        <p v-if="game.speaker" class="name">{{ game.speaker.name }}</p>
        <p>{{ game.node.text ?? (game.node.lines || []).join(' / ') }}</p>
      </template>
    </div>
  </div>
</template>

<style scoped>
.debug {
  position: absolute;
  inset: 0;
  cursor: pointer;
}
.info {
  position: absolute;
  left: 16px;
  top: 16px;
  padding: 6px 12px;
  background: rgba(0, 0, 0, 0.7);
  font-size: 20px;
  font-family: monospace;
}
.box,
.error {
  position: absolute;
  left: 60px;
  right: 60px;
  bottom: 40px;
  padding: 24px 32px;
  background: rgba(40, 20, 50, 0.85);
  font-size: 28px;
}
.error {
  background: rgba(120, 0, 0, 0.9);
  cursor: default;
}
.name {
  color: #f3c9ff;
  font-weight: bold;
}
p {
  margin: 0 0 12px;
}
button {
  display: block;
  margin: 8px 0;
  padding: 10px 20px;
  font-size: 24px;
  cursor: pointer;
}
</style>
