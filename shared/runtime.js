import { bestScore, challenges, challengeSeconds, challengeTrack, earnedCount, saveBest, TimedRun } from './challenges.js';

const boot = document.getElementById('loading');
const id = Number(location.pathname.match(/\/Game(\d+)\/complete\//)?.[1]);
const mission = challenges[id];
let best = bestScore(id);
const timed = mission && parent !== window && new URLSearchParams(location.search).get('mode') === 'timed'
  ? new TimedRun(challengeSeconds[id]) : null;
let lastSecond;
function stopClock() { if (timed) timed.last = null; }
document.addEventListener('visibilitychange', stopClock);
let previousMuted;
let medalSound;

function send(type, extra = {}) {
  if (parent !== window) parent.postMessage({ type, ...extra }, location.origin);
}
function fail(message) {
  boot.replaceChildren();
  boot.hidden = false;
  boot.style.display = 'grid';
  const label = document.createElement('p');
  label.textContent = '遊戲未能載入：' + message;
  const retry = document.createElement('button');
  retry.textContent = '重新載入';
  retry.onclick = () => location.reload();
  boot.append(label, retry);
  send('collection:error', { message });
}
function state(g) {
  return { paused: Boolean(g.paused), muted: Boolean(g.sound.muted) };
}
function syncMute(muted) {
  if (muted === previousMuted) return;
  previousMuted = muted;
  if (medalSound) medalSound.muted = muted;
  try { localStorage.setItem('moe-muted', muted ? '1' : '0'); } catch {}
  const button = document.querySelector('#moe-touch .bar button:last-child');
  if (button) button.textContent = muted ? '開聲音' : '靜音';
}
addEventListener('message', ({ source, origin, data }) => {
  const g = window.game;
  if (source !== parent || origin !== location.origin || !g?.sound) return;
  switch (data?.type) {
    case 'collection:pause': stopClock(); g.pause(); break;
    case 'collection:resume': g.resume(); break;
    case 'collection:mute':
      if (Boolean(g.sound.muted) !== data.muted) g.sound.toggleMute();
      break;
    case 'collection:key':
      window.dispatchEvent(new KeyboardEvent(data.down ? 'keydown' : 'keyup', { key: data.key, code: data.code, bubbles: true }));
      break;
    default: return;
  }
  const current = state(g);
  syncMute(current.muted);
  send('collection:state', current);
});
addEventListener('error', e => send('collection:error', { message: e.message }));
addEventListener('unhandledrejection', e => send('collection:error', { message: String(e.reason) }));
try {
  await import(new URL('./bundle.js', location.href).href);
  const g = window.game;
  // Phaser can finish the module import before its async entry point creates the engine.
  const gameReady = async () => {
    for (let attempt = 0; attempt < 600; attempt++) {
      if (window.game?.scene && window.game.sound) return window.game;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw Error('等候引擎啟動逾時，請重新載入。');
  };
  const game = g?.scene && g.sound ? g : await gameReady();
  if (document.getElementById('moe-touch') && mission) {
    const root = document.documentElement;
    root.classList.add('arcade-touch');
    root.classList.toggle('arcade-embedded', parent !== window);
    root.style.setProperty('--arena-art', 'url("../../shared/arcade/scene-' + id + '.webp")');
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '../../shared/touch-room.css';
    document.head.append(css);
  }
  let storedMute;
  try { storedMute = localStorage.getItem('moe-muted'); } catch {}
  if (storedMute !== null && storedMute !== undefined && (storedMute === '1') !== Boolean(game.sound.muted)) game.sound.toggleMute();
  if (document.hidden) game.pause();
  boot.style.display = 'none';
  let previous = state(game);
  syncMute(previous.muted);
  send('collection:ready', previous);
  setInterval(() => {
    const current = state(game);
    if (current.paused !== previous.paused || current.muted !== previous.muted) {
      previous = current;
      syncMute(current.muted);
      send('collection:state', current);
    }
  }, 150);
  function observeScene(now) {
    if (mission && game.scene) {
      const value = mission.read(game.scene);
      if (Number.isFinite(value) && value > best) {
        const level = earnedCount(id, value);
        if (level > earnedCount(id, best) && !game.sound.muted) {
          medalSound?.pause();
          const name = ['bronze', 'silver', 'gold'][level - 1];
          medalSound = new Audio('../../shared/arcade/medal-' + name + '.mp3');
          medalSound.volume = 0.45;
          medalSound.play().catch(() => {});
        }
        best = value;
        saveBest(id, value);
        send('collection:record', { value });
      }
      if (timed && !timed.finished) {
        if (!timed.started && Number.isFinite(value) && !game.paused && !document.hidden) {
          game.sound.music('../../shared/arcade/' + challengeTrack(id) + '.mp3', { loop: true, volume: 0.25 });
        }
        timed.tick(now, value, document.hidden || game.paused || game.scene.paused === true);
        const seconds = Math.ceil(timed.remaining);
        if (timed.started && seconds !== lastSecond) {
          lastSecond = seconds;
          send('collection:clock', { seconds });
        }
        if (timed.finished) {
          game.sound.stopMusic({ fadeOut: 0.25 });
          game.pause();
          const recordKey = 'timed-' + id;
          saveBest(recordKey, timed.peak);
          send('collection:finished', { score: timed.peak, best: bestScore(recordKey) });
        }
      }
    }
    requestAnimationFrame(observeScene);
  }
  requestAnimationFrame(observeScene);
} catch (error) { fail(error.message); }
