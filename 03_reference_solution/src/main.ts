import { SynthAudio } from './audio/SynthAudio';
import { DungeonRenderer } from './render/DungeonRenderer';
import { RoguelikeSim } from './sim/RoguelikeSim';
import type { GameSnapshot } from './sim/types';

declare global {
  interface Window {
    __GAME_STATE__?: GameSnapshot;
  }
}

function readSeedFromUrl(): number {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('seed');
  if (raw !== null) {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 42;
}

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const audio = new SynthAudio();
const sim = new RoguelikeSim(readSeedFromUrl(), (ev) => audio.play(ev));
const renderer = new DungeonRenderer(canvas);

function syncSnapshot(): void {
  window.__GAME_STATE__ = Object.freeze(sim.getSnapshot());
  const muteBtn = document.getElementById('btn-mute');
  if (muteBtn) {
    muteBtn.textContent = sim.muted ? '音效: 关 (M)' : '音效: 开 (M)';
  }
}

function handleAction(action: () => void): void {
  action();
  syncSnapshot();
  renderer.render(sim);
}

window.addEventListener('keydown', (e: KeyboardEvent) => {
  const key = e.key;
  if (
    ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'w', 'W', 'a', 'A', 's', 'S', 'd', 'D'].includes(key)
  ) {
    e.preventDefault();
  }

  if (key === 'Enter') {
    if (sim.mode === 'title' || sim.mode === 'gameover' || sim.mode === 'victory') {
      handleAction(() => sim.startGame());
    } else if (sim.mode === 'playing') {
      handleAction(() => {
        sim.descendIfOnStairs();
      });
    }
    return;
  }

  if (key === 'r' || key === 'R') {
    handleAction(() => sim.resetRun('playing'));
    return;
  }
  if (key === 'p' || key === 'P') {
    handleAction(() => sim.togglePause());
    return;
  }
  if (key === 'm' || key === 'M') {
    handleAction(() => sim.toggleMute());
    return;
  }

  if (sim.mode !== 'playing') return;

  switch (key) {
    case 'ArrowUp':
    case 'w':
    case 'W':
      handleAction(() => {
        sim.stepMove(0, -1);
      });
      break;
    case 'ArrowDown':
    case 's':
    case 'S':
      handleAction(() => {
        sim.stepMove(0, 1);
      });
      break;
    case 'ArrowLeft':
    case 'a':
    case 'A':
      handleAction(() => {
        sim.stepMove(-1, 0);
      });
      break;
    case 'ArrowRight':
    case 'd':
    case 'D':
      handleAction(() => {
        sim.stepMove(1, 0);
      });
      break;
    case ' ':
    case '.':
      handleAction(() => {
        sim.stepWait();
      });
      break;
    case '1':
      handleAction(() => {
        sim.usePotion();
      });
      break;
    case '2':
      handleAction(() => {
        sim.useBomb();
      });
      break;
    case '>':
      handleAction(() => {
        sim.descendIfOnStairs();
      });
      break;
  }
});

document.getElementById('btn-start')?.addEventListener('click', () => handleAction(() => sim.startGame()));
document.getElementById('btn-potion')?.addEventListener('click', () => handleAction(() => { sim.usePotion(); }));
document.getElementById('btn-bomb')?.addEventListener('click', () => handleAction(() => { sim.useBomb(); }));
document.getElementById('btn-pause')?.addEventListener('click', () => handleAction(() => sim.togglePause()));
document.getElementById('btn-restart')?.addEventListener('click', () => handleAction(() => sim.resetRun('playing')));
document.getElementById('btn-mute')?.addEventListener('click', () => handleAction(() => sim.toggleMute()));

syncSnapshot();
renderer.render(sim);

function loop(): void {
  sim.tickEffects();
  renderer.render(sim);
  window.requestAnimationFrame(loop);
}
window.requestAnimationFrame(loop);
