// Each measurement reads the player's side of the shipped game's live scene.
// An absent value means the player is in a menu or between scenes.
export const challenges = {
  1: { title: '安打製造機', goal: '單場打出安打', unit: '支', targets: [1, 3, 5], read: s => s.gs?.hits.home },
  2: { title: '街頭得分手', goal: '單場為我方得分', unit: '分', targets: [2, 6, 12], read: s => s.m?.score[0] },
  3: { title: '賽道長跑者', goal: '單場完成圈數', unit: '圈', targets: [1, 2, 3], read: s => s.me?.lap },
  4: { title: '一路突破', goal: '一條命內擊倒關卡敵人', unit: '名', targets: [2, 5, 8], read: s => s.killed?.size },
  5: { title: '連擊高手', goal: '用 1P 一次連續命中對手', unit: '擊', targets: [1, 2, 3], read: s => s.fight?.p[1]?.combo },
  6: { title: '戰棋指揮官', goal: '單場擊倒敵方單位', unit: '名', targets: [1, 2, 4], read: s => s.b?.units?.filter(u => u.team === 'E' && u.hp <= 0).length },
  7: { title: '競技場新星', goal: '單場親手擊倒對手', unit: '次', targets: [1, 3, 6], read: s => s.ps?.find(p => p.you)?.kills },
  8: { title: '萌友集結', goal: '讓我方隨從同時在場', unit: '名', targets: [1, 3, 5], read: s => s.b?.players[0]?.board.length },
  9: { title: '城市收藏家', goal: '同時持有土地', unit: '塊', targets: [1, 3, 5], read: s => s.board?.filter(t => t.owner === 0).length },
  10: { title: '彈道專家', goal: '單場對敵方造成傷害', unit: '點', targets: [10, 50, 100], read: s => s.tanks?.find(t => t.you)?.dmg },
  11: { title: '星際王牌', goal: '單次出擊累積分數', unit: '分', targets: [300, 1500, 5000], read: s => s.pilot ? s.score : undefined },
  12: { title: '水球連陣', goal: '同時布置自己的水球', unit: '顆', targets: [1, 2, 3], read: s => s.balloons?.filter(b => b.owner === 0).length },
};

export const medals = ['銅章', '銀章', '金章'];
export function earnedCount(id, value) {
  return challenges[id].targets.filter(target => value >= target).length;
}

const sessionRecords = new Map();
export function bestScore(id) {
  let saved = 0;
  try { saved = Number(localStorage.getItem('moe-best-' + id)); } catch {}
  return Math.max(sessionRecords.get(id) || 0, Number.isFinite(saved) ? saved : 0);
}
export function saveBest(id, value) {
  if (!Number.isFinite(value) || value <= bestScore(id)) return;
  sessionRecords.set(id, value);
  try { localStorage.setItem('moe-best-' + id, String(value)); } catch {}
}

// Turn-based games and baseball allow more thinking time than action games.
export const challengeSeconds = { 1: 300, 2: 120, 3: 180, 4: 120, 5: 90, 6: 300, 7: 90, 8: 180, 9: 240, 10: 240, 11: 90, 12: 90 };

export const challengeTips = {
  1: '你是主隊，先投後打。輪到打擊時移動準星，抓住來球時機揮棒。',
  2: '靠近籃框再出手。按住投籃鍵蓄力，放開完成投籃。',
  3: '按住油門起跑。彎中甩尾，出彎後利用加速拉開距離。',
  4: '維持安全距離射擊，先清出落腳處，再跳向下一個平台。',
  5: '以 1P 操作。貼近對手，趁對方仍在受擊時接下一招。',
  6: '選四名隊員出戰。先查看敵軍射程，集中攻擊同一個目標。',
  7: '邊移動邊瞄準，利用補給維持火力，最後一擊才計入擊倒數。',
  8: '留意每張卡的法力費用。讓多名隨從一同留在場上。',
  9: '停在空地時可購地。留些現金付租，保住已購入的土地。',
  10: '觀察風向，調整仰角。按住發射鍵蓄力，放開出手。',
  11: '戰機會自動射擊，移動對準敵機。慢速移動可穿過較窄的空隙。',
  12: '用水球打開木箱取得容量道具，再移動到空格放下一顆。記得留退路。',
};
export const challengeTrack = id => {
  if ([1, 2, 3].includes(id)) return 'sports-sprint';
  if ([4, 5, 12].includes(id)) return 'action-rush';
  if ([6, 8, 9].includes(id)) return 'strategy-clock';
  return 'arcade-flight';
};

export class TimedRun {
  constructor(seconds) {
    this.remainingMs = seconds * 1000;
    this.deadline = null;
    this.peak = 0;
    this.started = false;
    this.finished = false;
  }

  get remaining() { return this.remainingMs / 1000; }

  pause(now) {
    if (this.deadline !== null) this.remainingMs = Math.max(0, this.deadline - now);
    this.deadline = null;
  }

  tick(now, value, paused) {
    if (this.finished) return;
    if (paused) {
      this.pause(now);
      this.finished = this.started && this.remainingMs === 0;
      return;
    }
    if (this.deadline !== null) this.remainingMs = Math.max(0, this.deadline - now);
    if (!Number.isFinite(value)) {
      this.finished = this.started;
      return;
    }
    this.started = true;
    // Score an observation on the deadline, but never a later frame or an expired pause.
    if (this.remainingMs > 0 || this.deadline === now) this.peak = Math.max(this.peak, value);
    this.deadline ??= now + this.remainingMs;
    this.finished = this.remainingMs === 0;
  }
}
