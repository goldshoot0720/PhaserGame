import { bestScore, challenges, challengeSeconds, challengeTips, earnedCount, medals } from './challenges.js';
import { mountIcons } from './arcade-icons.js';

const el = id => document.getElementById(id);
const frame = el('game-frame');
const status = el('player-status');
const help = el('help-dialog');
const restart = el('restart-dialog');
const params = new URLSearchParams(location.search);
const id = Number(params.get('game'));
const mission = challenges[id];
const timed = params.get('mode') === 'timed';
const result = el('result-dialog');
let ready = false;
let paused = false;
let muted = false;
let resumeAfterDialog = false;
let best = bestScore(id);
let awardTimer;
let noticeTimer;

function post(type, extra = {}) {
  frame.contentWindow?.postMessage({ type: 'collection:' + type, ...extra }, location.origin);
}
function updateButtons() {
  el('pause').textContent = paused ? '繼續' : '暫停';
  el('mute').textContent = muted ? '聲音：關' : '聲音：開';
  el('mute').setAttribute('aria-pressed', String(muted));
}
function setPaused(value) {
  if (!ready) return;
  paused = value;
  post(value ? 'pause' : 'resume');
  updateButtons();
  if (!value) frame.contentWindow.focus();
}
function openDialog(dialog) {
  resumeAfterDialog = ready && !paused;
  setPaused(true);
  dialog.showModal();
}
function closeDialog() {
  if (resumeAfterDialog && !document.hidden && !result.open) setPaused(false);
  resumeAfterDialog = false;
}
function showMission() {
  const level = earnedCount(id, best);
  el('mission-bar').hidden = false;
  el('mission-title').textContent = mission.title;
  el('mission-target').textContent = level === 3 ? '銅、銀、金章全數達成' :
    medals[level] + '目標 · ' + mission.goal + ' ' + mission.targets[level] + ' ' + mission.unit;
  el('mission-best').textContent = '最佳 ' + best + ' ' + mission.unit;
}
function updateScore(value) {
  if (!mission || !Number.isFinite(value) || value <= best) return;
  const priorLevel = earnedCount(id, best);
  best = value;
  showMission();
  const level = earnedCount(id, best);
  if (level > priorLevel) {
    el('award').hidden = false;
    el('award').textContent = '★ ' + mission.title + ' · ' + medals[level - 1] + '解鎖！';
    clearTimeout(awardTimer);
    awardTimer = setTimeout(() => { el('award').hidden = true; }, 3200);
  }
}
el('pause').onclick = () => setPaused(!paused);
el('mute').onclick = () => {
  muted = !muted;
  post('mute', { muted });
  updateButtons();
  frame.contentWindow.focus();
};
el('help').onclick = () => {
  if (!el('guide-frame').hasAttribute('src')) el('guide-frame').src = 'guides/Game' + id + '.html?embedded';
  openDialog(help);
};
el('close-help').onclick = () => help.close();
help.addEventListener('close', closeDialog);
restart.addEventListener('close', closeDialog);
el('restart').onclick = () => openDialog(restart);
el('cancel-restart').onclick = () => restart.close();
el('confirm-restart').onclick = () => {
  resumeAfterDialog = false;
  restart.close();
  ready = paused = false;
  el('pause').disabled = el('mute').disabled = true;
  updateButtons();
  el('award').hidden = true;
  status.hidden = false;
  status.textContent = '正在重新載入…';
  frame.contentWindow.location.reload();
};
el('fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    if (!ready) return;
    status.hidden = false;
    status.textContent = '此裝置無法切換全螢幕。';
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { if (ready) status.hidden = true; }, 2400);
  }
};
document.addEventListener('fullscreenchange', () => { el('fullscreen').textContent = document.fullscreenElement ? '退出全螢幕' : '全螢幕'; });
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });
window.addEventListener('message', ({ source, origin, data }) => {
  if (source !== frame.contentWindow || origin !== location.origin) return;
  if (data?.type === 'collection:ready') {
    ready = true;
    paused = data.paused;
    muted = data.muted;
    status.hidden = true;
    el('pause').disabled = el('mute').disabled = false;
    updateButtons();
    if (help.open || restart.open || document.hidden) setPaused(true);
    else frame.contentWindow.focus();
  } else if (data?.type === 'collection:error') {
    clearTimeout(noticeTimer);
    status.hidden = false;
    status.textContent = '遊戲發生錯誤，可按「重新開始」重試。' + data.message;
  } else if (ready && data?.type === 'collection:state') {
    paused = data.paused;
    muted = data.muted;
    updateButtons();
  } else if (timed && data?.type === 'collection:clock') {
    el('run-clock').textContent = '限時 ' + data.seconds + ' 秒';
  } else if (timed && data?.type === 'collection:finished' && !result.open) {
    const level = earnedCount(id, data.score);
    const pin = el('result-pin');
    pin.src = 'shared/arcade/pin-' + id + '.webp';
    pin.dataset.level = level;
    el('run-clock').textContent = '挑戰結束';
    el('result-summary').textContent = mission.title + ' · 本次 ' + data.score + ' ' + mission.unit + (level ? ' · ' + medals[level - 1] : '');
    el('result-record').textContent = '限時最佳 ' + data.best + ' ' + mission.unit;
    if (help.open) help.close();
    if (restart.open) restart.close();
    resumeAfterDialog = false;
    setPaused(true);
    result.showModal();
  } else if (data?.type === 'collection:record') {
    updateScore(data.value);
  }
});
result.addEventListener('cancel', event => event.preventDefault());
el('retry-run').onclick = () => location.reload();
mountIcons();
try {
  const response = await fetch('shared/catalog.json');
  if (!response.ok) throw Error('無法讀取遊戲清單，請重新整理。');
  const game = (await response.json()).find(g => g.id === id);
  if (!game) throw Error('請先從遊戲館選擇遊戲。');
  document.title = game.title + '｜萌友遊戲館';
  el('game-title').textContent = frame.title = game.title;
  showMission();
  el('help').disabled = el('restart').disabled = false;
  const options = new URLSearchParams();
  if (params.has('webgl')) options.set('webgl', '');
  if (timed) {
    options.set('mode', 'timed');
    el('run-clock').hidden = false;
    el('run-clock').textContent = '限時 ' + challengeSeconds[id] + ' 秒 · 等待開局';
  }
  const gameUrl = 'Game' + id + '/complete/index.html' + (options.size ? '?' + options : '');
  if (timed) {
    const sceneArt = 'shared/arcade/scene-' + id + '.webp';
    el('brief-image').src = sceneArt;
    el('brief-title').textContent = mission.title;
    el('brief-goal').textContent = challengeSeconds[id] + ' 秒內，' + mission.goal + '。';
    el('brief-tip').textContent = challengeTips[id];
    el('brief-tiers').textContent = mission.targets.map((n, i) => medals[i] + ' ' + n + mission.unit).join('　·　');
    el('brief').hidden = false;
    status.hidden = true;
    frame.hidden = true;
    el('restart').disabled = true;
    el('begin-run').onclick = () => {
      el('brief').hidden = true;
      frame.hidden = false;
      status.hidden = false;
      el('restart').disabled = false;
      frame.src = gameUrl;
    };
  } else frame.src = gameUrl;
} catch (e) { status.textContent = e.message; }
