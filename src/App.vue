<script setup>
import { computed, watch } from 'vue'
import GameStage from './components/GameStage.vue'
import SceneView from './components/SceneView.vue'
import DialogueBox from './components/DialogueBox.vue'
import DebugNodeView from './components/DebugNodeView.vue'
import MinigameHost from './components/MinigameHost.vue'
import TapToAdvance from './components/TapToAdvance.vue'
import CaptionCard from './components/CaptionCard.vue'
import VideoScene from './components/VideoScene.vue'
import TitleScreen from './components/TitleScreen.vue'
import ClueToast from './components/ClueToast.vue'
import Inventory from './components/Inventory.vue'
import SkipButton from './components/SkipButton.vue'
import ChoiceList from './components/ChoiceList.vue'
import CloseupCard from './components/CloseupCard.vue'
import MuteButton from './components/MuteButton.vue'
import EndScreen from './components/EndScreen.vue'
import { useGameStore } from './stores/game.js'
import { enterFullscreen } from './engine/fullscreen.js'
import { playBgm, playSfx, unlockAudio } from './engine/audio.js'

const game = useGameStore()
// 背景音樂：標題畫面播「主畫面」；開始遊戲後跟著劇情節點的 bgm 切換
// （手機瀏覽器要等玩家第一次點擊才會出聲，在那之前音樂會先載入、等待解鎖）
const TITLE_BGM = '主畫面'
watch(
  () => (game.started ? game.bgm : TITLE_BGM),
  (name) => playBgm(name, { fade: game.started ? game.bgmFade : undefined }),
  { immediate: true },
)
// 開發測試：網址加 ?start=act1:t_005 可略過標題畫面，直接從指定節點開始
const startParam = new URLSearchParams(window.location.search).get('start')
if (startParam) game.start(startParam)

// 開始遊戲：手機（Android／iPad）同時進入全螢幕並鎖定橫向
function onStart() {
  unlockAudio()
  playSfx('遊戲開始按鍵')
  enterFullscreen()
  game.start()
}

const isDev = import.meta.env.DEV
const type = computed(() => (game.error ? '' : game.node?.type))
const nodeKey = computed(() => `${game.actId}:${game.nodeId}`)
const isTalk = computed(() => ['dialogue', 'narration'].includes(type.value))
// 台詞或字幕已畫在整張圖上：只需點擊推進
const isScreenOnly = computed(
  () => game.screenShown && ['dialogue', 'narration', 'caption'].includes(type.value),
)
</script>

<template>
  <GameStage>
    <TitleScreen v-if="!game.started" @start="onStart" />

    <SceneView
      v-else
      :bg="game.bg" :char="game.screenShown ? '' : game.char" :screen="game.screenShown ? game.screen : ''">
      <!-- 有整張畫面圖：台詞已畫在圖上，只需點擊推進 -->
      <TapToAdvance v-if="isScreenOnly" @advance="game.advance()" />
      <VideoScene v-else-if="type === 'video'" :key="nodeKey" :node="game.node" @advance="game.advance()" />
      <CaptionCard
        v-else-if="type === 'caption'"
        :node="game.node"
        :node-key="nodeKey"
        @advance="game.advance()"
      />
      <DialogueBox
        v-else-if="isTalk"
        :type="game.node.type"
        :name="game.speaker?.name ?? ''"
        :text="game.node.text ?? ''"
        :node-key="nodeKey"
        @advance="game.advance()"
      />
      <CloseupCard v-else-if="type === 'closeup'" :key="nodeKey" :node="game.node" @advance="game.advance()" />
      <ChoiceList v-else-if="type === 'choice'" :key="nodeKey" />
      <MinigameHost v-else-if="type === 'minigame'" />
      <EndScreen v-else-if="type === 'end'" :key="nodeKey" :node="game.node" />
      <DebugNodeView v-else />

      <ClueToast />
      <!-- 黑屏字幕、動畫段落不顯示道具欄按鈕，避免干擾畫面 -->
      <!-- 節點可設 hideInventory: true 隱藏道具按鈕（例：Boss 戰畫面） -->
      <Inventory v-if="type && !['caption', 'video', 'end'].includes(type) && !game.node?.hideInventory" />
      <SkipButton />

      <!-- 開發模式才顯示的節點資訊（正式網站不會出現） -->
      <div v-if="isDev" class="dev-info">
        {{ game.actId }}:{{ game.nodeId }}｜{{ game.node?.type }}｜畫面圖：{{ game.screenShown ? game.screen : '無' }}｜線索：{{ game.clues.join('、') || '無' }}
      </div>
    </SceneView>

    <!-- 靜音按鈕：標題畫面與遊戲中都顯示 -->
    <MuteButton />
  </GameStage>
</template>

<style scoped>
.dev-info {
  position: absolute;
  left: 104px; /* 避開左上角靜音按鈕 */
  top: 12px;
  padding: 4px 10px;
  background: rgba(0, 0, 0, 0.6);
  font-size: 16px;
  font-family: monospace;
  pointer-events: none;
}
</style>
