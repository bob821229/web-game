<script setup>
// 小遊戲容器：依節點的 game 名稱載入對應元件；
// 尚未製作的小遊戲顯示替代畫面（可直接選「成功／失敗」），讓劇情先串得起來
import { computed } from 'vue'
import { getMinigame } from '../engine/minigames.js'
import { useGameStore } from '../stores/game.js'

const game = useGameStore()
const node = computed(() => game.node)
const comp = computed(() => getMinigame(node.value?.game))

// 小遊戲結束：一般回傳 true／false（走 onSuccess／onFail）；
// 探索類小遊戲可回傳 { next: '節點 id' } 直接跳到指定劇情
function finish(result = true) {
  if (result && typeof result === 'object' && result.next) game.goTo(result.next)
  else game.finishMinigame(result)
}
</script>

<template>
  <div class="minigame">
    <component
      :is="comp"
      v-if="comp"
      :key="`${game.actId}:${game.nodeId}`"
      :params="node.params ?? {}"
      @finish="finish"
    />

    <div v-else class="stub">
      <p class="title">小遊戲「{{ node.game }}」製作中</p>
      <p class="sub">先以按鈕代替結果，讓劇情可以繼續</p>
      <div class="buttons">
        <button @click="finish(true)">成功</button>
        <button v-if="node.onFail" @click="finish(false)">失敗</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.minigame {
  position: absolute;
  inset: 0;
}
.stub {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: rgba(10, 5, 15, 0.8);
  text-align: center;
}
.title {
  margin: 0;
  font-size: 36px;
  color: #f3c9ff;
}
.sub {
  margin: 0;
  font-size: 22px;
  opacity: 0.7;
}
.buttons {
  display: flex;
  gap: 24px;
  margin-top: 16px;
}
button {
  min-width: 160px;
  padding: 14px 28px;
  font-size: 26px;
  cursor: pointer;
}
</style>
