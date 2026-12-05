import { bestScore, challenges, challengeSeconds, challengeTrack, earnedCount, saveBest, TimedRun } from './challenges.js';

const boot = document.getElementById('loading');
const id = Number(location.pathname.match(/\/Game(\d+)\/complete\//)?.[1]);
const mission = challenges[id];
let best = bestScore(id);
const timed = mission && parent !== window && new URLSearchParams(location.search).get('mode') === 'timed'
  ? new TimedRun(challengeSeconds[id]) : null;
let lastSecond;
let timerWarningPlayed = false;
function stopClock() { timed?.pause(performance.now()); }
document.addEventListener('visibilitychange', () => { if (document.hidden) stopClock(); });
let previousMuted;
let cueSound;

function playCue(name, volume) {
  cueSound?.pause();
  cueSound = new Audio('../../shared/arcade/' + name + '.mp3');
  cueSound.volume = volume;
  cueSound.play().catch(() => {});
}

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
  if (cueSound) cueSound.muted = muted;
  try { localStorage.setItem('moe-muted', muted ? '1' : '0'); } catch {}
  const button = document.querySelector('#moe-touch .bar button:last-child');
  if (button) button.textContent = muted ? '開聲音' : '靜音';
}
addEventListener('message', ({ source, origin, data }) => {
  const g = window.game;
  if (source !== parent || origin !== location.origin || !g?.sound) return;
  switch (data?.type) {
    case 'collection:pause': stopClock(); g.pause(); break;
    case 'collection:resume': if (!timed?.finished && !document.hidden) g.resume(); break;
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
    if (timed?.finished) return;
    if (mission && game.scene) {
      const value = mission.read(game.scene);
      if (timed) {
        const previousPeak = timed.peak;
        const hadStarted = timed.started;
        const paused = document.hidden || game.paused || game.scene.paused === true;
        timed.tick(now, value, paused);
        if (!hadStarted && timed.started) {
          game.sound.music('../../shared/arcade/' + challengeTrack(id) + '.mp3', { loop: true, volume: 0.25 });
        }
        const seconds = Math.ceil(timed.remaining);
        if (!timerWarningPlayed && timed.started && !timed.finished && !paused && seconds > 0 && seconds <= 10) {
          timerWarningPlayed = true;
          if (!game.sound.muted) playCue('timer-warning', 0.35);
        }
        if (timed.started && (seconds !== lastSecond || timed.peak !== previousPeak)) {
          lastSecond = seconds;
          send('collection:clock', { seconds, score: timed.peak });
        }
      }
      const score = timed ? timed.peak : value;
      if (Number.isFinite(score) && score > best) {
        const level = earnedCount(id, score);
        if (level > earnedCount(id, best) && !game.sound.muted) {
          const name = ['bronze', 'silver', 'gold'][level - 1];
          playCue('medal-' + name, 0.45);
        }
        best = score;
        saveBest(id, score);
        send('collection:record', { value: score });
      }
      if (timed?.finished) {
        game.sound.stopMusic({ fadeOut: 0.25 });
        game.pause();
        send('collection:finished', { score: timed.peak, expired: timed.remaining === 0 });
        return;
      }
    }
    requestAnimationFrame(observeScene);
  }
  requestAnimationFrame(observeScene);
} catch (error) { fail(error.message); }
