import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Effects, Input, localAsset } from '../shared/local-runtime.js';

test('hit particles are bounded and expire after their lifetime', () => {
  const fx = new Effects(); fx.emit({ x: 0, y: 0, count: 2000, life: 0.3 });
  assert.equal(fx.particles.length, 1600);
  fx.update(0.1); assert.ok(fx.particles.some(p => p.x !== 0));
  fx.update(0.3); assert.equal(fx.particles.length, 0);
});

test('CDN art and music map to local files without altering other URLs', () => {
  assert.equal(localAsset('https://gameblocks.nyc3.digitaloceanspaces.com/x/art/a.png'), '/shared/media/x/art/a.png');
  assert.equal(localAsset('/image.png'), '/image.png');
});

test('input coordinates include canvas scale and camera offset; blur releases held keys', () => {
  const saved = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  globalThis.window = new EventTarget(); globalThis.document = new EventTarget(); globalThis.HTMLElement = class {};
  const canvas = new EventTarget();
  Object.assign(canvas, { width: 1280, height: 720, getBoundingClientRect: () => ({ left: 100, top: 50, width: 640, height: 360 }) });
  const camera = { x: 700, y: 300 };
  const input = new Input(canvas, () => camera, () => {});
  try {
    input.locate({ clientX: 420, clientY: 230 });
    assert.deepEqual(input.pointer, { x: 1340, y: 660, isDown: false });
    camera.x = 800;
    assert.equal(input.pointer.x, 1440, 'stationary pointer follows camera movement');
    input.bind({ move: ['KeyD', 'ArrowRight'] });
    const key = new Event('keydown'); Object.defineProperty(key, 'code', { value: 'KeyD' });
    window.dispatchEvent(key); input.tick();
    assert.deepEqual(input.keys.move, { held: true, pressed: true, released: false });
    input.end(); input.tick(); assert.equal(input.keys.move.pressed, false);
    const release = new Event('keyup'); Object.defineProperty(release, 'code', { value: 'KeyD' });
    window.dispatchEvent(release); input.tick(); assert.equal(input.keys.move.released, true);
    input.end(); window.dispatchEvent(key); window.dispatchEvent(release); input.tick();
    assert.equal(input.keys.move.pressed, true, 'a quick tap between animation frames must not disappear');
    input.end(); input.tick(); assert.equal(input.keys.move.pressed, false);
    window.dispatchEvent(key); input.down = true;
    window.dispatchEvent(new Event('blur')); input.tick();
    assert.equal(input.keys.move.held, false); assert.equal(input.pointer.isDown, false);
    input.destroy(); window.dispatchEvent(key); assert.equal(input.codes.size, 0);
  } finally { input.destroy(); Object.assign(globalThis, saved); }
});

import { TimedRun, challenges, earnedCount } from '../shared/challenges.js';

test('timed challenges count gameplay, ignore menus and pauses, and settle once', () => {
  const run = new TimedRun(2);
  run.tick(0, undefined, false);
  run.tick(8000, 0, false);
  run.tick(8500, 1, false);
  run.tick(8600, 1, true);
  run.tick(30000, 1, false);
  assert.equal(run.remaining, 1.4);
  run.tick(31400, 2, false);
  assert.equal(run.finished, true);
  run.tick(32000, 5, false);
  assert.equal(run.peak, 2);
  const short = new TimedRun(90);
  short.tick(0, 3, false);
  short.tick(1000, undefined, false);
  assert.equal(short.finished, true);
  assert.equal(short.peak, 3);
});

test('a late frame or a late pause cannot promote a challenge score after the deadline', () => {
  for (const pauseAfterDeadline of [false, true]) {
    const run = new TimedRun(2);
    run.tick(1000, 1, false);
    if (pauseAfterDeadline) run.pause(3100);
    run.tick(3500, 3, false);
    assert.equal(run.remaining, 0);
    assert.equal(run.finished, true);
    assert.equal(run.peak, 1);
  }
});

test('pausing between frames charges active time only once and ignores scores while suspended', () => {
  const run = new TimedRun(2);
  run.tick(100, 1, false);
  run.pause(350);
  run.pause(500);
  run.tick(12000, 5, true);
  assert.equal(run.peak, 1);
  run.tick(15000, 1, false);
  assert.equal(run.remaining, 1.75);
  run.tick(15900, 2, false);
  run.tick(16000, 1, false);
  assert.equal(run.peak, 2);
  run.tick(16250, undefined, false);
  assert.equal(run.finished, true);
  assert.equal(run.remaining, 0.5);
});

test('all twelve challenges have three reachable tiers and ignore empty scenes', () => {
  assert.equal(Object.keys(challenges).length, 12);
  for (const [id, mission] of Object.entries(challenges)) {
    assert.equal(mission.read({}), undefined);
    assert.equal(earnedCount(id, 0), 0);
    mission.targets.forEach((value, i) => assert.equal(earnedCount(id, value), i + 1));
  }
  assert.equal(challenges[12].read({ balloons: [{ owner: 2 }, { owner: 0 }] }), 1);
  assert.equal(challenges[1].read({ gs: { hits: { away: 5, home: 1 } } }), 1);
});
