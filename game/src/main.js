// Bootstrap: build the toolbar and controls from config, run the fixed-step
// loop, wire challenges and presets, and keep the HUD honest. In screenshot
// mode (`?shot=<name>&seed=<n>`) the scene is staged synchronously and the
// simulation freezes, so the captured frame is exactly the staged one.
import { CHALLENGES, PRESETS, TOOLS, WORLD } from './config.js';
import { World } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { stageShot } from './shots.js';
import { PRESET_BUILDERS } from './presets.js';
import { challengeStatus, startChallenge, updateChallenge } from './challenges.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? 7) || 7;

const canvas = document.getElementById('game');
const world = new World(seed);
const renderer = new Renderer(canvas);
const sound = new Sound();
const statusEl = document.getElementById('status');
const bannerEl = document.getElementById('banner');

let tool = 'grab';
let slowMo = false;
let fps = 60;
let lastHud = 0;

world.physics.onImpact = (strength, x, y) => sound.knock(strength);

// ---- toolbar -------------------------------------------------------------
const toolbar = document.getElementById('toolbar');
for (const t of TOOLS) {
  const btn = document.createElement('button');
  btn.className = 'tool';
  btn.textContent = t.label;
  btn.title = t.hint;
  btn.dataset.tool = t.id;
  btn.addEventListener('click', () => selectTool(t.id));
  toolbar.appendChild(btn);
}

function selectTool(id) {
  tool = id;
  for (const btn of toolbar.querySelectorAll('.tool')) {
    btn.classList.toggle('active', btn.dataset.tool === id);
  }
  const found = TOOLS.find((t) => t.id === id);
  setStatus(found ? found.hint : '');
}
selectTool('grab');

// ---- top bar ---------------------------------------------------------------
const hudBodies = document.getElementById('hud-bodies');
const hudSand = document.getElementById('hud-sand');
const hudFps = document.getElementById('hud-fps');
const hudGravity = document.getElementById('hud-gravity');
const gravitySlider = document.getElementById('gravity');
const windSlider = document.getElementById('wind');
const challengeSelect = document.getElementById('challenge');

for (const [id, def] of Object.entries(CHALLENGES)) {
  const opt = document.createElement('option');
  opt.value = id;
  opt.textContent = def.label;
  challengeSelect.appendChild(opt);
}
challengeSelect.addEventListener('change', () => {
  startChallenge(world, challengeSelect.value);
  setStatus(CHALLENGES[challengeSelect.value].hint);
  hideBanner();
});

const presetRow = document.getElementById('presets');
for (const [id, def] of Object.entries(PRESETS)) {
  const btn = document.createElement('button');
  btn.textContent = def.label;
  btn.title = def.hint;
  btn.addEventListener('click', () => {
    world.pushUndo();
    world.physics.clear();
    world.sand.clear();
    PRESET_BUILDERS[id](world, Math.floor(Math.random() * 100000));
    challengeSelect.value = 'none';
    world.challenge = 'none';
    world.challengeState = null;
    setStatus(`${def.label} loaded — go play with it!`);
  });
  presetRow.appendChild(btn);
}

function bindButton(id, fn) {
  document.getElementById(id).addEventListener('click', fn);
}
bindButton('btn-save', () => setStatus(world.save() ? 'Scene saved in this browser.' : 'Could not save the scene.'));
bindButton('btn-load', () => setStatus(world.load() ? 'Saved scene loaded.' : 'No saved scene found.'));
bindButton('btn-clear', () => {
  world.clearAll();
  challengeSelect.value = 'none';
  setStatus('Cleared. Pick a tool and build something!');
});
bindButton('btn-undo', () => setStatus(world.undo() ? 'Undone.' : 'Nothing to undo yet.'));
bindButton('btn-pause', () => {
  world.physics.paused = !world.physics.paused;
  document.getElementById('btn-pause').textContent = world.physics.paused ? 'Resume' : 'Pause';
  setStatus(world.physics.paused ? 'Paused — press Step to advance one frame.' : 'Playing.');
});
bindButton('btn-step', () => {
  if (!world.physics.paused) return;
  stepOnce(WORLD.step);
});
bindButton('btn-slow', () => {
  slowMo = !slowMo;
  document.getElementById('btn-slow').classList.toggle('active', slowMo);
  setStatus(slowMo ? 'Slow motion on — watch every bounce.' : 'Slow motion off.');
});
bindButton('btn-sound', () => {
  sound.enabled = !sound.enabled;
  document.getElementById('btn-sound').textContent = sound.enabled ? 'Sound: On' : 'Sound: Off';
});

gravitySlider.addEventListener('input', () => {
  world.physics.gravityScale = Number(gravitySlider.value);
  world.physics.wakeAll();
  hudGravity.textContent = `${Number(gravitySlider.value).toFixed(2)}×`;
});
windSlider.addEventListener('input', () => {
  world.physics.wind = Number(windSlider.value);
  world.physics.wakeAll();
});

// ---- input -----------------------------------------------------------------
const input = new Input(canvas, world, {
  tool: () => tool,
  isPaused: () => world.physics.paused,
  onSpawn: () => sound.ensure(),
  onGrab: () => sound.ensure(),
  onErase: () => sound.ensure(),
  onPour: () => sound.ensure(),
});

// ---- helpers ---------------------------------------------------------------
function setStatus(text) {
  statusEl.textContent = text;
}

function showBanner(text) {
  bannerEl.textContent = text;
  bannerEl.classList.add('show');
  window.setTimeout(hideBanner, 4000);
}

function hideBanner() {
  bannerEl.classList.remove('show');
}

function stepOnce(dt) {
  input.applyGrab(dt);
  world.step(dt);
  const done = updateChallenge(world, dt);
  if (done) {
    renderer.celebrate();
    sound.chime();
    showBanner(done.text);
  }
}

function ghostFor() {
  const p = input.pointer;
  if (!input.moved) return null;
  if (!input.pointer.down && (tool === 'ball' || tool === 'crate' || tool === 'plank' || tool === 'tire' || tool === 'iron' || tool === 'ice' || tool === 'balloon')) {
    const shape = tool === 'crate' || tool === 'plank' || tool === 'ice' ? 'box' : 'circle';
    const size = tool === 'plank' ? { hw: 70, hh: 9 } : tool === 'crate' || tool === 'ice' ? { hw: 20, hh: 20 } : { r: 26 };
    return { x: p.x, y: p.y, shape, fill: '#94a3b8', ...size };
  }
  return null;
}

// ---- keyboard ---------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
  const index = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].indexOf(e.key);
  if (index >= 0 && TOOLS[index]) selectTool(TOOLS[index].id);
  if (e.key === ' ') { e.preventDefault(); document.getElementById('btn-pause').click(); }
  if (e.key === 'u' || e.key === 'U') document.getElementById('btn-undo').click();
  if (e.key === 'c' || e.key === 'C') document.getElementById('btn-clear').click();
});

// ---- screenshot mode --------------------------------------------------------
if (shotName) {
  const caption = stageShot(shotName, world);
  world.physics.paused = true; // freeze the staged frame
  setStatus(caption);
  // One HUD fill with the staged counts (fps stays at its 60 default, so
  // the frame is byte-deterministic across runs).
  hudBodies.textContent = String(world.dynamicBodies.length);
  hudSand.textContent = String(world.sand.count);
  renderer.draw(world, { dt: 0, grabbed: null, pointer: input.pointer, ghost: null });
} else {
  setStatus('Pick a tool on the left, then click the canvas. Drag to throw!');
}

// ---- main loop ---------------------------------------------------------------
let lastTime = performance.now();
let acc = 0;

function frame(now) {
  const dtMs = Math.min(now - lastTime, 100);
  lastTime = now;
  fps = fps * 0.95 + (1000 / Math.max(dtMs, 1)) * 0.05;
  if (!shotName && !world.physics.paused) {
    acc += (dtMs / 1000) * (slowMo ? 0.25 : 1);
    let steps = 0;
    while (acc >= WORLD.step && steps < 8) {
      stepOnce(WORLD.step);
      acc -= WORLD.step;
      steps += 1;
    }
    if (steps === 8) acc = 0; // drop backlog rather than spiral
  }
  renderer.draw(world, {
    dt: dtMs / 1000,
    grabbed: input.grabbed,
    pointer: input.pointer,
    ghost: shotName ? null : ghostFor(),
  });
  if (!shotName && now - lastHud > 250) {
    lastHud = now;
    hudBodies.textContent = String(world.dynamicBodies.length);
    hudSand.textContent = String(world.sand.count);
    hudFps.textContent = String(Math.round(fps));
    const challenge = challengeStatus(world);
    document.getElementById('hud-challenge').textContent = challenge;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for automated play-testing (never used by the game itself).
window.SANDBOX = { world, input, selectTool, stageShot, renderer, sound };
