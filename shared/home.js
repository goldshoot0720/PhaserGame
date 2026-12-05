import { challenges, challengeSeconds, medals, earnedCount, bestScore } from './challenges.js';
import { icon, mountIcons } from './arcade-icons.js';

const byId = id => document.getElementById(id);
const grid = byId('games');
const search = byId('search');
const families = [
  ['全部', []],
  ['運動競速', [1, 2, 3]],
  ['動作格鬥', [4, 5, 12]],
  ['策略桌遊', [6, 8, 9]],
  ['街機射擊', [7, 10, 11]],
];
const views = {
  lobby: ['遊戲卡匣庫', 'GAME LIBRARY', 'grid'],
  missions: ['挑戰手冊', 'MISSION LOG', 'trophy'],
  favorites: ['我的收藏', 'FAVORITES', 'heart'],
};
let games = [];
let view = '';
let family = 0;
const favorites = new Set();
function readFavorites() {
  for (const game of games) {
    try {
      if (localStorage.getItem('moe-favorite-' + game.id) === '1') favorites.add(game.id);
      else favorites.delete(game.id);
    } catch {}
  }
}
const element = (tag, name, text) => {
  const node = document.createElement(tag);
  if (name) node.className = name;
  if (text !== undefined) node.textContent = text;
  return node;
};
function link(name, text, url) {
  const a = element('a', name, text);
  a.href = url;
  return a;
}
function updateFavorite(button, game) {
  const saved = favorites.has(game.id);
  button.setAttribute('aria-pressed', String(saved));
  button.setAttribute('aria-label', '收藏' + game.title);
  button.title = saved ? '移出收藏' : '加入收藏';
}
function makeCard(game) {
  const card = element('article', 'game-card');
  const media = element('div', 'card-media');
  const cover = element('img', 'cover');
  cover.src = 'shared/arcade/' + (view === 'missions' ? 'scene-' : 'game-') + game.id + '.webp';
  cover.alt = '';
  cover.loading = 'lazy';
  cover.width = 640;
  cover.height = 320;
  const genre = element('span', 'genre', game.genre);
  const favorite = element('button', 'favorite');
  favorite.append(icon('heart'));
  updateFavorite(favorite, game);
  favorite.onclick = () => {
    const saved = !favorites.has(game.id);
    if (saved) favorites.add(game.id);
    else favorites.delete(game.id);
    try {
      if (saved) localStorage.setItem('moe-favorite-' + game.id, '1');
      else localStorage.removeItem('moe-favorite-' + game.id);
    } catch {}
    byId('favorite-count').textContent = favorites.size;
    updateFavorite(favorite, game);
    if (view === 'favorites') {
      const index = [...grid.children].indexOf(card);
      render();
      (grid.children[Math.min(index, grid.children.length - 1)]?.querySelector('.favorite') || byId('reset-filter')).focus();
    }
  };
  media.append(cover, genre, favorite);
  const title = element('h3');
  const play = link('play-link', game.title, 'play.html?game=' + game.id + (view === 'missions' ? '&mode=timed' : ''));
  title.append(play);
  card.append(media, title);
  if (view === 'missions') {
    const mission = challenges[game.id];
    const best = bestScore(game.id);
    const detail = element('div', 'mission-detail');
    const record = element('div', 'mission-record');
    const pin = element('img', 'mission-pin');
    const level = earnedCount(game.id, best);
    pin.src = 'shared/arcade/pin-' + game.id + '.webp';
    pin.loading = 'lazy';
    pin.alt = '';
    pin.dataset.level = level;
    const caption = element('div');
    caption.append(element('strong', '', mission.title), element('p', '', mission.goal + '，個人最佳 ' + best + ' ' + mission.unit + '。'));
    record.append(pin, caption);
    detail.append(record);
    const tiers = element('ul', 'tiers');
    mission.targets.forEach((n, i) => {
      const li = element('li', best >= n ? 'earned' : '');
      li.append(icon('trophy'), document.createTextNode(medals[i] + ' ' + n + mission.unit));
      li.setAttribute('aria-label', li.textContent + (best >= n ? ' 已取得' : ' 未取得'));
      tiers.append(li);
    });
    const timedBest = bestScore('timed-' + game.id);
    detail.append(tiers, element('p', 'time-limit', '限時 ' + challengeSeconds[game.id] + ' 秒' + (timedBest ? ' · 限時最佳 ' + timedBest + ' ' + mission.unit : ' · 進入對局後計時')));
    card.append(detail);
  } else {
    card.append(element('p', 'summary', game.summary));
  }
  const footer = element('footer', 'card-footer');
  const guide = link('guide-link', '操作指南', 'guides/Game' + game.id + '.html');
  guide.prepend(icon('book'));
  guide.setAttribute('aria-label', game.title + '操作指南');
  const start = element('span', 'start', view === 'missions' ? '限時挑戰' : '開始遊戲');
  start.append(icon('arrow'));
  footer.append(guide, start);
  card.append(footer);
  return card;
}
function render() {
  const query = search.value.trim().toLocaleLowerCase();
  const list = games.filter(game => (view !== 'favorites' || favorites.has(game.id)) &&
    (!family || families[family][1].includes(game.id)) &&
    (game.title + ' ' + game.genre + ' Game' + game.id + ' ' + game.summary).toLocaleLowerCase().includes(query));
  const title = views[view];
  byId('library-title').textContent = title[0];
  byId('section-code').textContent = title[1];
  byId('section-icon').replaceChildren(icon(title[2]));
  byId('lobby').hidden = view !== 'lobby';
  byId('mission-intro').hidden = view !== 'missions';
  for (const a of document.querySelectorAll('[data-view]')) {
    if (a.dataset.view === view) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  [...byId('filters').children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === family)));
  grid.replaceChildren(...list.map(makeCard));
  byId('favorite-count').textContent = favorites.size;
  byId('medal-count').textContent = games.reduce((total, g) => total + earnedCount(g.id, bestScore(g.id)), 0) + ' / 36';
  byId('result-count').textContent = '共 ' + list.length + ' 款';
  byId('empty').hidden = list.length > 0;
  const noFavorites = view === 'favorites' && !favorites.size;
  byId('empty-title').textContent = noFavorites ? '點選卡匣上的愛心，就能在這裡找到它。' : '找不到符合條件的遊戲';
  byId('reset-filter').textContent = noFavorites ? '前往遊戲卡匣庫' : '清除篩選';
}
function route() {
  const name = location.hash.slice(1);
  const next = Object.hasOwn(views, name) ? name : 'lobby';
  if (next !== view) {
    view = next;
    if (view !== 'lobby') lobbyMusic.pause();
    family = 0;
    search.value = '';
    render();
  }
  if (name === 'library') byId('library').scrollIntoView();
  else window.scrollTo(0, 0);
}
const lobbyMusic = new Audio();
lobbyMusic.loop = true;
lobbyMusic.volume = 0.35;
const musicButton = byId('lobby-music');
musicButton.onclick = async () => {
  if (!lobbyMusic.paused) { lobbyMusic.pause(); return; }
  if (!lobbyMusic.src) lobbyMusic.src = 'shared/arcade/lobby-theme.mp3';
  try { await lobbyMusic.play(); }
  catch { musicButton.title = '無法播放，點按可重試'; }
};
function updateMusicButton() {
  musicButton.setAttribute('aria-pressed', String(!lobbyMusic.paused));
  musicButton.title = lobbyMusic.paused ? '播放大廳音樂' : '暫停大廳音樂';
}
lobbyMusic.addEventListener('play', updateMusicButton);
lobbyMusic.addEventListener('pause', updateMusicButton);
window.addEventListener('pagehide', () => lobbyMusic.pause());
document.addEventListener('visibilitychange', () => { if (document.hidden) lobbyMusic.pause(); });
mountIcons();
try {
  const response = await fetch('shared/catalog.json');
  if (!response.ok) throw Error();
  games = await response.json();
  readFavorites();
  families.forEach(([label], i) => {
    const button = element('button', '', label);
    button.onclick = () => { family = i; render(); };
    byId('filters').append(button);
  });
  search.addEventListener('input', render);
  byId('reset-filter').onclick = () => {
    if (view === 'favorites' && !favorites.size) location.hash = 'library';
    else { search.value = ''; family = 0; render(); search.focus(); }
  };
  byId('random').disabled = false;
  byId('random').onclick = () => {
    location.href = 'play.html?game=' + games[Math.floor(Math.random() * games.length)].id;
  };
  window.addEventListener('hashchange', route);
  window.addEventListener('pageshow', () => { readFavorites(); render(); });
  window.addEventListener('storage', () => { readFavorites(); render(); });
  route();
} catch {
  grid.textContent = '無法讀取遊戲清單。請從本機伺服器開啟遊戲館，再重新整理。';
}
