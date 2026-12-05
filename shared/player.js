import { bestScore, challenges, challengeSeconds, challengeTips, earnedCount, medals, saveBest } from './challenges.js';
import { mountIcons } from './arcade-icons.js';

const el = id => document.getElementById(id);
let frame = el('game-frame');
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
let runScore = 0;
let gameUrl;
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
function nextMedal(score) {
  const level = earnedCount(id, score);
  return level === medals.length ? '已達金章' :
    '距' + medals[level] + '還差 ' + (mission.targets[level] - score) + ' ' + mission.unit;
}
function showMission() {
  el('mission-bar').hidden = false;
  el('mission-title').textContent = mission.title;
  if (timed) {
    el('run-current').hidden = el('run-progress').hidden = false;
    el('run-current').textContent = '本次最高 ' + runScore + ' ' + mission.unit;
    const level = earnedCount(id, runScore);
    const progress = el('run-progress');
    progress.max = mission.targets[Math.min(level, medals.length - 1)];
    progress.value = Math.min(runScore, progress.max);
    el('mission-target').textContent = nextMedal(runScore);
    progress.setAttribute('aria-valuetext', el('run-current').textContent + '，' + el('mission-target').textContent);
    el('mission-best').textContent = '限時最佳 ' + bestScore('timed-' + id) + ' ' + mission.unit;
    return;
  }
  const level = earnedCount(id, best);
  el('mission-target').textContent = level === 3 ? '銅、銀、金章全數達成' :
    medals[level] + '目標 · ' + mission.goal + ' ' + mission.targets[level] + ' ' + mission.unit;
  el('mission-best').textContent = '最佳 ' + best + ' ' + mission.unit;
}
function updateScore(value) {
  if (!mission || !Number.isFinite(value) || value <= best) return;
  const priorLevel = earnedCount(id, best);
  best = value;
  saveBest(id, value);
  if (!timed) showMission();
  const level = earnedCount(id, best);
  if (level > priorLevel) {
    el('award').hidden = false;
    el('award').textContent = '★ ' + mission.title + ' · ' + medals[level - 1] + '解鎖！';
    el('run-announcement').textContent = el('award').textContent;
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
  launchGame();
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
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    resumeAfterDialog = false;
    setPaused(true);
  }
});
window.addEventListener('message', ({ source, origin, data }) => {
  if (source !== frame.contentWindow || origin !== location.origin) return;
  if (data?.type === 'collection:ready') {
    ready = true;
    paused = data.paused;
    muted = data.muted;
    status.hidden = true;
    el('pause').disabled = el('mute').disabled = false;
    updateButtons();
    if (help.open || restart.open || document.hidden) {
      resumeAfterDialog = !paused && !document.hidden;
      setPaused(true);
    }
    else frame.contentWindow.focus();
  } else if (data?.type === 'collection:error') {
    clearTimeout(noticeTimer);
    status.hidden = false;
    status.textContent = '遊戲發生錯誤，可按「重新開始」重試。' + data.message;
  } else if (ready && data?.type === 'collection:state') {
    paused = data.paused;
    muted = data.muted;
    updateButtons();
  } else if (timed && ready && data?.type === 'collection:clock' && !result.open) {
    const clock = el('run-clock');
    const low = data.seconds > 0 && data.seconds <= 10;
    if (low && !clock.classList.contains('low-time')) {
      el('run-announcement').textContent = '挑戰剩餘 ' + data.seconds + ' 秒';
    }
    clock.classList.toggle('low-time', low);
    clock.textContent = (low ? '最後 ' : '剩餘 ') + data.seconds + ' 秒';
    if (runScore !== data.score) {
      runScore = data.score;
      showMission();
    }
  } else if (timed && ready && data?.type === 'collection:finished' && !result.open) {
    const key = 'timed-' + id;
    const priorBest = bestScore(key);
    saveBest(key, data.score);
    runScore = data.score;
    showMission();
    const level = earnedCount(id, data.score);
    const pin = el('result-pin');
    pin.src = 'shared/arcade/pin-' + id + '.webp';
    pin.dataset.level = level;
    el('run-clock').classList.remove('low-time');
    el('run-clock').textContent = data.expired ? '時間到' : '對局結束';
    el('result-title').textContent = data.expired ? '時間到！挑戰結算' : '對局結束・挑戰結算';
    el('result-summary').textContent = mission.title + ' · 本次 ' + data.score + ' ' + mission.unit + (level ? ' · ' + medals[level - 1] : '');
    const comparison = data.score > priorBest ? '刷新紀錄' : (data.score > 0 && data.score === priorBest ? '追平紀錄' : '');
    el('result-record').textContent = (comparison ? comparison + ' · ' : '') + '限時最佳 ' + bestScore(key) + ' ' + mission.unit;
    el('result-next').textContent = nextMedal(runScore);
    if (help.open) help.close();
    if (restart.open) restart.close();
    resumeAfterDialog = false;
    setPaused(true);
    result.showModal();
  } else if (data?.type === 'collection:record') {
    updateScore(data.value);
  }
});
function resetRunHud() {
  runScore = 0;
  const clock = el('run-clock');
  clock.hidden = false;
  clock.classList.remove('low-time');
  clock.textContent = '限時 ' + challengeSeconds[id] + ' 秒 · 等待開局';
}
function launchGame() {
  ready = false;
  paused = false;
  resumeAfterDialog = false;
  clearTimeout(awardTimer);
  clearTimeout(noticeTimer);
  el('run-announcement').textContent = '';
  el('award').hidden = true;
  el('pause').disabled = el('mute').disabled = true;
  el('restart').disabled = false;
  updateButtons();
  if (result.open) result.close();
  if (timed) resetRunHud();
  showMission();
  el('brief').hidden = true;
  status.hidden = false;
  status.textContent = '正在載入遊戲…';
  // A fresh WindowProxy prevents late messages from the previous run updating this one.
  if (frame.hasAttribute('src')) {
    const nextFrame = frame.cloneNode(false);
    nextFrame.removeAttribute('src');
    frame.replaceWith(nextFrame);
    frame = nextFrame;
  }
  frame.hidden = false;
  frame.src = gameUrl;
}
result.addEventListener('cancel', event => event.preventDefault());
el('retry-run').onclick = launchGame;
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
    resetRunHud();
  }
  gameUrl = 'Game' + id + '/complete/index.html' + (options.size ? '?' + options : '');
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
    el('begin-run').onclick = launchGame;
  } else launchGame();
} catch (e) { status.textContent = e.message; }
