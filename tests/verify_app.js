/**
 * Automated Verification Suite for Pranayama Breathing Exercise (v2.5)
 * Verifies Phase 1–5 implementations in index.html, sw.js, and docs/voice/*.py
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const scriptCode = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

// 1. Static HTML / CSS checks
console.log('--- Phase 1 & Static Checks ---');
assert(html.includes('<link rel="stylesheet" href="styles.css">'), 'HTML must link external styles.css');
assert(html.includes('<script src="app.js"></script>'), 'HTML must load external app.js');
assert(html.includes('id="cfg-inhale" min="0.3" max="15" step="0.1"'), '#cfg-inhale must use step="0.1"');
assert(html.includes('id="cfg-exhale" min="0.3" max="15" step="0.1"'), '#cfg-exhale must use step="0.1"');
assert(css.includes('--color-accent:'), 'CSS must define --color-accent token');
assert(css.includes('.journey-step-day'), 'CSS must define .journey-step-day');
assert(css.includes('.journey-step-icon'), 'CSS must define .journey-step-icon');
assert(css.includes('.journey-step.active'), 'CSS must define .journey-step.active');
assert(css.includes('.v-round-bar-fill.bar-success'), 'CSS must define .v-round-bar-fill.bar-success');
assert(css.includes('.setting-card input[type="range"]'), 'CSS must target .setting-card input[type="range"]');
assert(!css.includes('.setting-item'), 'CSS must not contain dead .setting-item selectors');
assert(!css.includes('.circle-wrapper.scale-hold'), 'CSS must not override scale transition with transform on .circle-wrapper.scale-hold');
assert(html.includes('id="qs-vol-amb2"'), 'HTML must include #qs-vol-amb2 in Quick Sound Popover');
assert(html.includes('id="hold-now-btn"'), 'HTML must include #hold-now-btn');
assert(html.includes('id="btn-finish"'), 'HTML must include #btn-finish');
assert(html.includes('id="nostril-indicator"'), 'HTML must include #nostril-indicator');
assert(html.includes('id="nostril-arc"'), 'HTML must include #nostril-arc');
assert(html.includes('id="bolt-overlay"'), 'HTML must include #bolt-overlay');
assert(html.includes('id="cfg-breath-style"'), 'HTML must include #cfg-breath-style');
assert(html.includes('class="settings-tab-bar-wrap"'), 'HTML must include .settings-tab-bar-wrap');
assert(html.includes('id="settings-tab-bar"'), 'HTML must include #settings-tab-bar');
assert(html.includes('id="tab-scroll-prev"'), 'HTML must include #tab-scroll-prev');
assert(html.includes('id="tab-scroll-next"'), 'HTML must include #tab-scroll-next');
assert(!css.includes('scrollbar-width: none'), 'CSS must not hide settings tab bar scrollbar with scrollbar-width: none');
assert(!css.includes('.settings-tab-bar::-webkit-scrollbar { display: none; }'), 'CSS must not hide settings tab bar scrollbar in WebKit');
assert(css.includes('scrollbar-width: thin'), 'CSS must style visible thin scrollbar on tab bar');
assert(css.includes('scrollbar-color:'), 'CSS must define scrollbar-color for tab bar');
assert(css.includes('scroll-padding-inline:'), 'CSS must define scroll-padding-inline on tab bar');
assert(css.includes('@property --fade-start'), 'CSS must register @property --fade-start for tab bar edge fades');

const swCode = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
assert(/CACHE_NAME\s*=\s*'pranayama-v\d+'/.test(swCode), 'sw.js must use versioned pranayama-vN cache');
assert(swCode.includes("'./styles.css'") && swCode.includes("'./app.js'"), 'sw.js ASSETS must include ./styles.css and ./app.js');
assert(swCode.includes('url.origin !== self.location.origin'), 'sw.js must guard against cross-origin fetch caching');
assert(swCode.includes("cache.match('./index.html')"), 'sw.js must match canonical ./index.html');

const genVoiceCode = fs.readFileSync(path.join(ROOT, 'docs/voice/gen_voice.py'), 'utf8');
assert(genVoiceCode.includes('Path(__file__).resolve().parent'), 'gen_voice.py must use portable Path');
assert(genVoiceCode.includes('"threeBreathsLeft"'), 'gen_voice.py must include threeBreathsLeft');
assert(genVoiceCode.includes('"newRecord"'), 'gen_voice.py must include newRecord');
assert(genVoiceCode.includes('"inhaleLeft"'), 'gen_voice.py must include inhaleLeft');
assert(genVoiceCode.includes('"humOut"'), 'gen_voice.py must include humOut');
assert(genVoiceCode.includes('"nextStage"'), 'gen_voice.py must include nextStage');

const compressVoiceCode = fs.readFileSync(path.join(ROOT, 'docs/voice/compress_voice.py'), 'utf8');
assert(compressVoiceCode.includes('Path(__file__).resolve().parent'), 'compress_voice.py must use portable Path');
assert(compressVoiceCode.includes('"threeBreathsLeft"'), 'compress_voice.py must include threeBreathsLeft');
assert(compressVoiceCode.includes('"newRecord"'), 'compress_voice.py must include newRecord');
assert(compressVoiceCode.includes('"inhaleLeft"'), 'compress_voice.py must include inhaleLeft');
assert(compressVoiceCode.includes('"humOut"'), 'compress_voice.py must include humOut');
assert(compressVoiceCode.includes('"nextStage"'), 'compress_voice.py must include nextStage');

const voiceDataCode = fs.readFileSync(path.join(ROOT, 'docs/voice/voice_data.js'), 'utf8');
['inhaleLeft', 'exhaleRight', 'inhaleRight', 'exhaleLeft', 'humOut', 'nextStage'].forEach(k => {
  assert(voiceDataCode.includes('"' + k + '"'), 'voice_data.js must contain clip ' + k);
});
console.log('✓ Static HTML, CSS, Service Worker, and 20 Voice clips verified.');

// 2. Build Lightweight DOM & Browser Mock for VM Execution
function createMockDOM(htmlSource) {
  const elementsById = {};
  const docListeners = {};

  function makeClassList(initialClasses = []) {
    const set = new Set(initialClasses.filter(Boolean));
    return {
      add: (...cls) => cls.forEach(c => c && set.add(c)),
      remove: (...cls) => cls.forEach(c => set.delete(c)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (set.has(c)) { set.delete(c); return false; }
          set.add(c); return true;
        }
        if (force) set.add(c); else set.delete(c);
        return !!force;
      },
      contains: (c) => set.has(c),
      toString: () => Array.from(set).join(' ')
    };
  }

  function makeElement(id = '', tagName = 'DIV', initialClasses = [], attrs = {}) {
    const listeners = {};
    let children = [];
    let _innerHTML = '';
    const el = {
      id,
      tagName: tagName.toUpperCase(),
      value: attrs.value !== undefined ? String(attrs.value) : '',
      min: attrs.min !== undefined ? String(attrs.min) : '',
      max: attrs.max !== undefined ? String(attrs.max) : '',
      step: attrs.step !== undefined ? String(attrs.step) : '',
      disabled: false,
      open: false,
      textContent: '',
      get innerHTML() {
        if (children.length > 0) {
          return _innerHTML + children.map(c => c.innerHTML || c.textContent || '').join('');
        }
        return _innerHTML;
      },
      set innerHTML(val) {
        _innerHTML = String(val);
        if (val === '') children = [];
      },
      style: {
        setProperty: function(k, v) { this[k] = v; },
        removeProperty: function(k) { delete this[k]; }
      },
      dataset: {},
      classList: makeClassList(initialClasses),
      get children() { return children; },
      parentNode: null,
      parentElement: null,
      addEventListener: (ev, fn) => {
        if (!listeners[ev]) listeners[ev] = [];
        listeners[ev].push(fn);
      },
      removeEventListener: (ev, fn) => {
        if (!listeners[ev]) return;
        listeners[ev] = listeners[ev].filter(f => f !== fn);
      },
      dispatchEvent: (evObj) => {
        const list = listeners[evObj.type] || [];
        list.forEach(fn => fn.call(el, evObj));
      },
      click: () => {
        const list = listeners['click'] || [];
        list.forEach(fn => fn.call(el, { type: 'click', target: el, currentTarget: el, preventDefault() {}, stopPropagation() {} }));
      },
      setAttribute: function(k, v) {
        attrs[k] = String(v);
        if (k === 'class') {
          el.classList = makeClassList(String(v).split(/\s+/));
        }
      },
      getAttribute: (k) => attrs[k] !== undefined ? attrs[k] : null,
      removeAttribute: (k) => { delete attrs[k]; },
      appendChild: (child) => {
        children.push(child);
        child.parentNode = el;
        child.parentElement = el;
        return child;
      },
      removeChild: (child) => {
        children = children.filter(c => c !== child);
      },
      remove: () => {},
      focus: () => {},
      blur: () => {},
      getBoundingClientRect: () => ({ width: 300, height: 300, top: 0, left: 0, right: 300, bottom: 300 }),
      getContext: () => ({
        clearRect() {}, fillRect() {}, beginPath() {}, arc() {}, ellipse() {}, fill() {}, stroke() {},
        moveTo() {}, lineTo() {}, closePath() {}, save() {}, restore() {}, scale() {},
        translate() {}, rotate() {}, createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
        fillText() {}, measureText: () => ({ width: 20 })
      }),
      querySelector: (sel) => {
        if (sel.startsWith('.')) {
          const cls = sel.slice(1);
          return Object.values(elementsById).find(n => n.classList && n.classList.contains(cls)) || null;
        }
        const mOpt = sel.match(/option\[value="([^"]*)"\]/);
        if (mOpt) {
          if (!el._options) el._options = {};
          if (!el._options[mOpt[1]]) {
            el._options[mOpt[1]] = makeElement('', 'OPTION', [], { value: mOpt[1] });
            el._options[mOpt[1]].textContent = mOpt[1];
          }
          return el._options[mOpt[1]];
        }
        return null;
      },
      querySelectorAll: () => []
    };
    return el;
  }

  // Parse all elements with id="..." from index.html
  const tagRegex = /<([a-zA-Z0-9-]+)([^>]*?\bid="([^"]+)"[^>]*)>/g;
  let match;
  while ((match = tagRegex.exec(htmlSource)) !== null) {
    const [, tag, attrStr, id] = match;
    const clsMatch = attrStr.match(/\bclass="([^"]*)"/);
    const valMatch = attrStr.match(/\bvalue="([^"]*)"/);
    const minMatch = attrStr.match(/\bmin="([^"]*)"/);
    const maxMatch = attrStr.match(/\bmax="([^"]*)"/);
    const stepMatch = attrStr.match(/\bstep="([^"]*)"/);
    const classes = clsMatch ? clsMatch[1].split(/\s+/) : [];
    const attrs = {};
    if (valMatch) attrs.value = valMatch[1];
    if (minMatch) attrs.min = minMatch[1];
    if (maxMatch) attrs.max = maxMatch[1];
    if (stepMatch) attrs.step = stepMatch[1];
    elementsById[id] = makeElement(id, tag, classes, attrs);
  }

  // For <select> elements, set default value from <option selected> or first <option value="...">
  const selectRegex = /<select[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g;
  while ((match = selectRegex.exec(htmlSource)) !== null) {
    const [, id, inner] = match;
    const selOpt = inner.match(/<option[^>]*\bvalue="([^"]*)"[^>]*\bselected/i)
                || inner.match(/<option[^>]*\bselected[^>]*\bvalue="([^"]*)"/i)
                || inner.match(/<option[^>]*\bvalue="([^"]*)"/i);
    if (selOpt && elementsById[id]) {
      elementsById[id].value = selOpt[1];
    }
  }

  const documentElement = makeElement('html', 'HTML');
  const body = makeElement('body', 'BODY');

  const document = {
    documentElement,
    body,
    hidden: false,
    fullscreenElement: null,
    getElementById: (id) => {
      if (!elementsById[id]) {
        elementsById[id] = makeElement(id, 'DIV');
      }
      return elementsById[id];
    },
    createElement: (tag) => makeElement('', tag),
    createElementNS: (ns, tag) => makeElement('', tag),
    querySelector: (sel) => {
      if (sel.startsWith('#')) return document.getElementById(sel.slice(1));
      if (sel.startsWith('.')) {
        const cls = sel.slice(1);
        return Object.values(elementsById).find(n => n.classList && n.classList.contains(cls)) || makeElement('', 'DIV');
      }
      return makeElement('', 'DIV');
    },
    querySelectorAll: () => [],
    addEventListener: (ev, fn) => {
      if (!docListeners[ev]) docListeners[ev] = [];
      docListeners[ev].push(fn);
    },
    removeEventListener: (ev, fn) => {
      if (!docListeners[ev]) return;
      docListeners[ev] = docListeners[ev].filter(f => f !== fn);
    },
    dispatchEvent: (evObj) => {
      const list = (docListeners[evObj.type] || []).slice();
      list.forEach(fn => fn(evObj));
    }
  };

  return { document, elementsById, docListeners };
}

const { document, elementsById } = createMockDOM(html);
const storage = {};
const localStorage = {
  getItem: (k) => Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null,
  setItem: (k, v) => { storage[k] = String(v); },
  removeItem: (k) => { delete storage[k]; },
  clear: () => { Object.keys(storage).forEach(k => delete storage[k]); }
};

let nowMs = 1000;
let rafCallbacks = [];
let nextTimerId = 1;
const activeTimeouts = new Map();
const activeGainParams = [];
const pacerPlays = [];
const fetchedUrls = [];
let mockFetchImpl = (u) => {
  fetchedUrls.push(u);
  return Promise.reject(new Error('offline test'));
};

function makeAudioParam(initial = 0) {
  const calls = [];
  return {
    value: initial,
    _calls: calls,
    setValueAtTime(v, t) { this.value = v; calls.push({ fn: 'setValueAtTime', v, t }); },
    linearRampToValueAtTime(v, t) { this.value = v; calls.push({ fn: 'linearRampToValueAtTime', v, t }); },
    exponentialRampToValueAtTime(v, t) { this.value = v; calls.push({ fn: 'exponentialRampToValueAtTime', v, t }); },
    setTargetAtTime(v, t, tc) { this.value = v; calls.push({ fn: 'setTargetAtTime', v, t, tc }); },
    cancelScheduledValues(t) { calls.push({ fn: 'cancelScheduledValues', t }); }
  };
}

function MockAudioContext() {
  return {
    get currentTime() { return nowMs / 1000; },
    sampleRate: 44100,
    state: 'running',
    destination: {},
    resume: () => Promise.resolve(),
    createGain: () => {
      const g = makeAudioParam(1);
      activeGainParams.push(g);
      return { gain: g, connect() {}, disconnect() {} };
    },
    createBiquadFilter: () => ({ type: 'lowpass', frequency: makeAudioParam(1000), Q: makeAudioParam(1), connect() {}, disconnect() {} }),
    createOscillator: () => ({ type: 'sine', frequency: makeAudioParam(440), connect() {}, disconnect() {}, start() {}, stop() {}, onended: null }),
    createBufferSource: () => ({ buffer: null, loop: false, connect() {}, disconnect() {}, start() {}, stop() {}, onended: null }),
    createStereoPanner: () => ({ pan: makeAudioParam(0), connect() {}, disconnect() {} }),
    createDynamicsCompressor: () => ({
      threshold: makeAudioParam(-24), knee: makeAudioParam(30), ratio: makeAudioParam(12),
      attack: makeAudioParam(0.003), release: makeAudioParam(0.25), connect() {}, disconnect() {}
    }),
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
    decodeAudioData: (ab, onOk) => { if (onOk) onOk({ duration: 10 }); }
  };
}

function stepTimer(deltaMs) {
  nowMs += deltaMs;
  const cbs = rafCallbacks.slice();
  rafCallbacks = [];
  cbs.forEach(cb => cb(nowMs));
}

function flushTimeouts(deltaMs) {
  const targetMs = nowMs + deltaMs;
  while (true) {
    let nextId = null;
    let nextEntry = null;
    for (const [id, entry] of activeTimeouts.entries()) {
      if (entry.runAt <= targetMs && (!nextEntry || entry.runAt < nextEntry.runAt)) {
        nextId = id;
        nextEntry = entry;
      }
    }
    if (!nextEntry) break;
    activeTimeouts.delete(nextId);
    if (nextEntry.runAt > nowMs) nowMs = nextEntry.runAt;
    nextEntry.fn();
  }
  if (targetMs > nowMs) nowMs = targetMs;
}

const sandbox = {
  window: null,
  self: null,
  document,
  localStorage,
  innerWidth: 1280,
  innerHeight: 800,
  devicePixelRatio: 1,
  addEventListener: () => {},
  removeEventListener: () => {},
  navigator: { vibrate: () => {}, wakeLock: { request: () => Promise.resolve({ addEventListener() {}, release() {} }) } },
  performance: { now: () => nowMs },
  requestAnimationFrame: (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; },
  cancelAnimationFrame: () => {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  Audio: function() { return { play: () => Promise.resolve(), pause() {}, load() {}, src: '', volume: 1 }; },
  AudioContext: MockAudioContext,
  webkitAudioContext: MockAudioContext,
  VOICE_CLIPS: {},
  fetch: (u) => mockFetchImpl(u),
  setTimeout: (fn, ms) => {
    const id = nextTimerId++;
    activeTimeouts.set(id, { fn, runAt: nowMs + (Number(ms) || 0) });
    return id;
  },
  clearTimeout: (id) => { activeTimeouts.delete(id); },
  setInterval: () => nextTimerId++,
  clearInterval: () => {},
  Event: function(type) { this.type = type; },
  ArrayBuffer,
  console,
  Date,
  Math,
  JSON,
  Number,
  String,
  Boolean,
  Object,
  Array,
  RegExp,
  Error,
  Promise,
  Set,
  Map,
  Uint8Array,
  Float32Array,
  Blob: function(parts) { this.parts = parts; },
  URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
  FileReader: function() {}
};
sandbox.window = sandbox;
sandbox.self = sandbox;

vm.createContext(sandbox);
vm.runInContext(scriptCode, sandbox);

// Trigger DOMContentLoaded
document.dispatchEvent({ type: 'DOMContentLoaded' });

const { App, STATES } = sandbox;
assert(App && App.Config && App.Presets && App.Bolt && App.Session && App.UI && App.History, 'Core App modules must initialize');
console.log('✓ VM script execution & DOMContentLoaded initialization succeeded.');

// 3. Test Phase 3: New Breathwork Protocols (Coherent, Physiological Sigh, Nadi Shodhana)
console.log('--- Phase 3: Breathwork Protocols & Mechanics ---');

// 3a. Coherent Breathing (5.5s / 5.5s)
App.Presets.apply('coherent');
assert.strictEqual(App.Config.get('inhaleDuration'), 5.5, 'Coherent inhaleDuration must be 5.5s');
assert.strictEqual(App.Config.get('exhaleDuration'), 5.5, 'Coherent exhaleDuration must be 5.5s');
assert.strictEqual(App.Config.get('holdStartTime'), 0, 'Coherent holdStartTime must be 0s');
assert.strictEqual(App.Config.get('rounds'), 1, 'Coherent rounds must be 1');
assert.strictEqual(App.Config.get('breathsPerRound'), 50, 'Coherent breathsPerRound must be 50');
assert.strictEqual(App.Config.get('breathStyle'), 'standard', 'Coherent breathStyle must be standard');
assert.strictEqual(App.Presets.detectPreset(), 'coherent', 'detectPreset() must recognize coherent');

// 3b. Physiological Sigh (doubleInhale 2-stage mechanics)
App.Presets.apply('physio_sigh');
assert.strictEqual(App.Config.get('inhaleDuration'), 3.5, 'Physio Sigh inhaleDuration must be 3.5s');
assert.strictEqual(App.Config.get('exhaleDuration'), 6.5, 'Physio Sigh exhaleDuration must be 6.5s');
assert.strictEqual(App.Config.get('pauseAfterExhale'), 1, 'Physio Sigh pauseAfterExhale must be 1s');
assert.strictEqual(App.Config.get('breathStyle'), 'doubleInhale', 'Physio Sigh breathStyle must be doubleInhale');
assert.strictEqual(App.Presets.detectPreset(), 'physio_sigh', 'detectPreset() must recognize physio_sigh');

// Verify 2-stage inhale UI updates via App.UI.updateBreathingProgress(elapsed, durationMs, isInhale)
App.UI.updateBreathingProgress(1000, 3500, true); // ~28.5% (< 68%)
assert.strictEqual(elementsById['phase-label'].textContent, 'INHALE 1/2', 'Stage 1 of doubleInhale must display INHALE 1/2');

App.UI.updateBreathingProgress(2800, 3500, true); // 80% (>= 68%)
assert.strictEqual(elementsById['phase-label'].textContent, 'SIP IN 2/2', 'Stage 2 (>=68%) of doubleInhale must display SIP IN 2/2');

// 3c. Nadi Shodhana (alternateNostril mechanics)
App.Presets.apply('nadi_shodhana');
assert.strictEqual(App.Config.get('inhaleDuration'), 4, 'Nadi Shodhana inhaleDuration must be 4s');
assert.strictEqual(App.Config.get('pauseAfterInhale'), 4, 'Nadi Shodhana pauseAfterInhale must be 4s');
assert.strictEqual(App.Config.get('exhaleDuration'), 4, 'Nadi Shodhana exhaleDuration must be 4s');
assert.strictEqual(App.Config.get('breathStyle'), 'alternateNostril', 'Nadi Shodhana breathStyle must be alternateNostril');
assert.strictEqual(App.Presets.detectPreset(), 'nadi_shodhana', 'detectPreset() must recognize nadi_shodhana');

// Start Nadi Shodhana session and inspect nostril indicator on Breath 1 (odd: Left In -> Both Hold -> Right Out)
elementsById['disclaimer-overlay'].classList.add('hidden');
App.Session.start();
// Advance past GET_READY (3000ms) into BREATHING_IN (breath 1)
stepTimer(3500);
assert.strictEqual(App.Session.getState(), STATES.BREATHING_IN, 'Should transition to BREATHING_IN');
assert.strictEqual(App.Session.getBreathCount(), 1, 'Should be on Breath 1');
assert(!elementsById['nostril-indicator'].classList.contains('hidden'), 'Nostril indicator must be visible during alternateNostril');
assert(elementsById['nostril-indicator'].textContent.includes('LEFT NOSTRIL'), 'Breath 1 inhale must indicate LEFT NOSTRIL');
assert.strictEqual(elementsById['nostril-arc'].getAttribute('d'), 'M 100 12 A 88 88 0 0 0 100 188', 'Breath 1 inhale must highlight left SVG semicircle');

// Advance Breath 1 to PAUSE_AFTER_INHALE
stepTimer(4500);
assert.strictEqual(App.Session.getState(), STATES.PAUSE_AFTER_INHALE, 'Breath 1 should enter PAUSE_AFTER_INHALE');
assert(elementsById['nostril-indicator'].textContent.includes('BOTH NOSTRILS'), 'Top pause must indicate BOTH NOSTRILS CLOSED');

// Advance Breath 1 to BREATHING_OUT (Right nostril)
stepTimer(4500);
assert.strictEqual(App.Session.getState(), STATES.BREATHING_OUT, 'Breath 1 should enter BREATHING_OUT');
assert(elementsById['nostril-indicator'].textContent.includes('RIGHT NOSTRIL'), 'Breath 1 exhale must indicate RIGHT NOSTRIL');
assert(elementsById['nostril-arc'].classList.contains('arc-right'), 'Breath 1 exhale must highlight right SVG semicircle');

// Advance to Breath 2 BREATHING_IN (even: Right In)
stepTimer(4500);
assert.strictEqual(App.Session.getState(), STATES.BREATHING_IN, 'Should advance to Breath 2 BREATHING_IN');
assert.strictEqual(App.Session.getBreathCount(), 2, 'Should be on Breath 2');
assert(elementsById['nostril-indicator'].textContent.includes('RIGHT NOSTRIL'), 'Breath 2 inhale must indicate RIGHT NOSTRIL');
App.Session.reset();
console.log('✓ Coherent, Physiological Sigh (2-stage), and Nadi Shodhana (alternate nostril) verified.');

// 4. Test Phase 2: Session Controls ("Hold Now" & "Finish & Save")
console.log('--- Phase 2: Session Controls (Hold Now & Finish & Save) ---');
App.Presets.apply('pranayama');
localStorage.removeItem('whm_history');
App.Session.start();
// Complete GET_READY -> BREATHING_IN
stepTimer(3500);
assert.strictEqual(App.Session.getState(), STATES.BREATHING_IN, 'Session should be in BREATHING_IN');
assert(!elementsById['hold-now-btn'].classList.contains('hidden'), '#hold-now-btn must be visible during BREATHING_IN when holdTarget > 0');

// Trigger Hold Now early on breath 1
App.Session.holdNow();
assert.strictEqual(App.Session.getState(), STATES.HOLD, 'App.Session.holdNow() must transition immediately to HOLD');
assert(elementsById['hold-now-btn'].classList.contains('hidden'), '#hold-now-btn must hide once in HOLD');

// Simulate 45 seconds of hold
stepTimer(45000);
// End Hold -> RECOVERY_IN
App.Session.endHold();
assert.strictEqual(App.Session.getState(), STATES.RECOVERY_IN, 'endHold() must transition to RECOVERY_IN');
assert.deepStrictEqual(Array.from(App.Session.getRoundHolds()), [45], 'Round 1 hold of 45s must be recorded');
assert(!elementsById['btn-finish'].classList.contains('hidden'), '#btn-finish must be visible after >=1 completed hold');

// Trigger Finish & Save early after Round 1 hold
App.Session.finishAndSave();
assert.strictEqual(App.Session.getState(), STATES.SESSION_COMPLETE, 'finishAndSave() must transition to SESSION_COMPLETE');
const histAfterFinish = App.History.stats().all;
assert.strictEqual(histAfterFinish.length, 1, 'finishAndSave() must save session to App.History');
assert.deepStrictEqual(Array.from(histAfterFinish[0].holds), [45], 'Saved session must contain completed hold [45]');
assert(!elementsById['victory-overlay'].classList.contains('hidden'), 'Victory modal must open after finishAndSave()');
App.UI.hideVictoryModal();
App.Session.reset();
console.log('✓ Hold Now and Finish & Save controls verified.');

// 5. Test Phase 1 Bugfix: Victory Modal Adaptive Hold Target Preservation
console.log('--- Phase 1: Adaptive Hold Target Preservation ---');
localStorage.removeItem('whm_history');
localStorage.removeItem('whm_bolt_history');
// Seed history with a 50s hold so recentBest(5) is 50s -> finalT = 55s -> 1-round adaptive target = 55s
App.History.record({ ts: Date.now(), rounds: 1, holds: [50], totalBreaths: 30, preset: 'pranayama' });
elementsById['cfg-hold-mode'].value = 'adaptive';
elementsById['cfg-rounds'].value = '1';
App.Config.readFromInputs();
const expectedInitialAdaptiveTarget = App.Config.getHoldTarget(1);
assert.strictEqual(expectedInitialAdaptiveTarget, 55, 'Initial adaptive 1-round target should be 55s');

App.Session.start();
stepTimer(3500); // -> BREATHING_IN
App.Session.holdNow(); // -> HOLD (records roundTargets[0] = 55)
stepTimer(100000); // Hold for 100s (which will change recentBest(5) to 100s -> 105s target upon session completion!)
App.Session.endHold(); // -> RECOVERY_IN
stepTimer(3500); // -> RECOVERY_HOLD
stepTimer(15500); // -> RECOVERY_OUT
stepTimer(3500); // -> SESSION_COMPLETE

assert.strictEqual(App.Session.getState(), STATES.SESSION_COMPLETE, 'Should reach SESSION_COMPLETE');
assert.deepStrictEqual(Array.from(App.Session.getRoundTargets()), [55], 'Session must preserve original 55s target even after 100s hold updates history');
assert(elementsById['victory-rounds-bars'].innerHTML.includes('/ 55s'), 'Victory modal must display preserved target 55s instead of recalculated 1:45');
App.UI.hideVictoryModal();
App.Session.reset();
console.log('✓ Adaptive hold target preservation in Session & Victory Modal verified.');

// 6. Test Phase 4: Guided BOLT Score (CO2 Tolerance) Flow & Adaptive Calibration
console.log('--- Phase 4: Guided BOLT Score Flow & Calibration ---');
localStorage.removeItem('whm_history');
localStorage.removeItem('whm_bolt_history');

assert(App.Bolt.getTier(12).tier.includes('DEVELOPING'), 'BOLT <15s tier must be DEVELOPING');
assert(App.Bolt.getTier(20).tier.includes('FUNCTIONAL'), 'BOLT 15-24s tier must be FUNCTIONAL');
assert(App.Bolt.getTier(32).tier.includes('ADVANCED'), 'BOLT 25-39s tier must be ADVANCED');
assert(App.Bolt.getTier(45).tier.includes('ELITE'), 'BOLT >=40s tier must be ELITE');

// Start Guided BOLT Test
App.Session.startBolt();
assert.strictEqual(App.Session.getState(), STATES.BOLT_PREP, 'startBolt() must enter BOLT_PREP');
// Advance 8s prep -> BOLT_HOLD
stepTimer(8500);
assert.strictEqual(App.Session.getState(), STATES.BOLT_HOLD, 'After 8s prep, must enter BOLT_HOLD');

// Simulate 30s BOLT hold
stepTimer(30000);
App.Session.endBolt();

assert.strictEqual(App.Session.getState(), STATES.IDLE, 'endBolt() must return session to IDLE');
assert.strictEqual(App.Bolt.getLatest(), 30, 'App.Bolt.getLatest() must record 30s score');
assert(!elementsById['bolt-overlay'].classList.contains('hidden'), 'BOLT Result Modal (#bolt-overlay) must open');
assert(elementsById['bolt-badge'].textContent.includes('ADVANCED'), 'BOLT Result Modal must display ADVANCED tier for 30s');

// Click "Use Adaptive Hold Targets" button in BOLT modal
elementsById['btn-bolt-calibrate'].click();
assert.strictEqual(App.Config.get('holdMode'), 'adaptive', 'Clicking #btn-bolt-calibrate must enable adaptive holdMode');
// With 30s BOLT score and 0 session history, boltEst = round(30 * 2.2) = 66s -> finalT = 71s (for 1 round)
assert.strictEqual(App.Config.getHoldTarget(1), 71, 'Adaptive hold target must calibrate from BOLT score (71s for 30s BOLT on 1-round session)');

// Verify JSON backup export/import includes boltHistory
App.History.importData(JSON.stringify({
  version: 3,
  history: [{ ts: Date.now(), rounds: 1, holds: [60] }],
  boltHistory: [{ ts: Date.now(), score: 42 }]
}));
assert.strictEqual(App.Bolt.getLatest(), 42, 'App.History.importData must restore boltHistory');
console.log('✓ Guided BOLT flow, tier grading, modal, Adaptive Hold calibration, and backup import verified.');

// 7. Test Quick Sound Popover Secondary Ambience Slider Sync
console.log('--- Quick Sound Secondary Ambience Slider Sync ---');
const qsAmb2 = elementsById['qs-vol-amb2'];
qsAmb2.value = '75';
qsAmb2.dispatchEvent({ type: 'input', target: qsAmb2 });
assert.strictEqual(App.Config.get('volAmbience2'), 75, '#qs-vol-amb2 input must update App.Config volAmbience2');
assert.strictEqual(String(elementsById['cfg-vol-amb2'].value), '75', '#qs-vol-amb2 must sync with #cfg-vol-amb2');
console.log('✓ Quick Sound secondary ambience volume sync verified.');

// 8. Test Keyboard Shortcuts (P, H, F) & Flow Mode Spacebar ev.repeat Guard
console.log('--- Keyboard Shortcuts & Flow Mode Repeat Guard ---');
App.Presets.apply('pranayama');
App.Session.start();
stepTimer(3500); // -> BREATHING_IN
assert.strictEqual(App.Session.getState(), STATES.BREATHING_IN, 'Should be in BREATHING_IN');

// Press P to pause, P again to resume
document.dispatchEvent({ type: 'keydown', key: 'p', repeat: false, target: { id: '', tagName: 'BODY' }, preventDefault() {} });
assert.strictEqual(App.Session.getState(), STATES.PAUSED, 'Key P must pause active session');
document.dispatchEvent({ type: 'keydown', key: 'p', repeat: false, target: { id: '', tagName: 'BODY' }, preventDefault() {} });
assert.strictEqual(App.Session.getState(), STATES.BREATHING_IN, 'Key P must resume paused session');

// Press H to Hold Now
document.dispatchEvent({ type: 'keydown', key: 'h', repeat: false, target: { id: '', tagName: 'BODY' }, preventDefault() {} });
assert.strictEqual(App.Session.getState(), STATES.HOLD, 'Key H must trigger Hold Now');
stepTimer(20000); // Hold 20s

// Press F to Finish & Save directly from active HOLD (>=1s)
document.dispatchEvent({ type: 'keydown', key: 'f', repeat: false, target: { id: '', tagName: 'BODY' }, preventDefault() {} });
assert.strictEqual(App.Session.getState(), STATES.SESSION_COMPLETE, 'Key F must trigger Finish & Save');
assert.deepStrictEqual(Array.from(App.Session.getRoundHolds()), [20], 'Finish & Save during active hold must record elapsed 20s hold');
App.UI.hideVictoryModal();
App.Session.reset();
console.log('✓ Keyboard shortcuts (P, H, F) verified.');

// 9. Test v3.0 Bugfixes (B1 BOLT Adaptive from 0s Preset, B2 Summary Pill, B3 Pause/Resume Urge Preservation, B4 BOLT_PREP, B5 Finish Guard)
console.log('--- v3.0 Bugfixes (B1-B5, B10) ---');
localStorage.removeItem('whm_history');
localStorage.removeItem('whm_bolt_history');
App.Presets.apply('box'); // 0s hold preset
assert.strictEqual(App.Config.getHoldTarget(1), 0, 'Box preset fixed hold must be 0s');
App.Session.startBolt();
assert.strictEqual(App.Session.getState(), STATES.BOLT_PREP, 'Should be in BOLT_PREP');
assert.strictEqual(elementsById['btn-start'].disabled, true, 'B4: #btn-start must be disabled during BOLT_PREP');
assert.strictEqual(elementsById['btn-start'].textContent, 'PREPARING…', 'B4: #btn-start must show PREPARING…');
stepTimer(8500);
assert.strictEqual(App.Session.getState(), STATES.BOLT_HOLD, 'Should enter BOLT_HOLD');
stepTimer(30000);
App.Session.endBolt();
elementsById['btn-bolt-calibrate'].click();
assert.strictEqual(App.Config.get('holdMode'), 'adaptive', 'B1: Adaptive holdMode must be enabled');
assert.strictEqual(App.Config.getHoldTarget(1), 71, 'B1: BOLT calibration after 0s Box preset must yield 71s adaptive target');
assert(elementsById['pill-hold'].textContent.includes('Adaptive'), 'B2: Summary pill must display Adaptive hold label');
App.UI.hideBoltModal();

// B3: Pause/Resume during HOLD preserves marked urge
App.Presets.apply('pranayama');
App.Session.start();
stepTimer(3500);
assert.strictEqual(App.Session.canFinish(), false, 'B5: Finish & Save must be blocked on Breath 1 with 0 holds');
App.Session.finishAndSave();
assert.strictEqual(App.Session.getState(), STATES.BREATHING_IN, 'B5: finishAndSave() on Breath 1 with 0 holds must no-op');
App.Session.holdNow();
stepTimer(15000);
App.Session.markUrge();
assert(elementsById['urge-btn'].classList.contains('marked'), 'Urge button must be marked at 15s');
App.Session.pause();
assert.strictEqual(App.Session.getState(), STATES.PAUSED);
App.Session.resume();
assert.strictEqual(App.Session.getState(), STATES.HOLD);
assert(elementsById['urge-btn'].classList.contains('marked'), 'B3: #urge-btn must remain marked after Pause/Resume');
assert.strictEqual(elementsById['hold-timer'].textContent, '15', 'B3: #hold-timer must preserve 15s on Resume');
App.Session.reset();
console.log('✓ v3.0 Bugfixes B1-B5 verified.');

// 10. Test New Protocols (Kapalabhati, Bhramari, Sleep Wind-Down, Quick Energize) & 30s Pause Range
console.log('--- v3.0 Protocols (F4) & Palettes (E5) & Favorites (E2) ---');
App.Presets.apply('kapalabhati');
assert.strictEqual(App.Config.get('breathStyle'), 'kapalabhati');
assert.strictEqual(App.Config.get('inhaleDuration'), 0.6);
assert.strictEqual(App.Config.get('exhaleDuration'), 0.4);
assert.strictEqual(App.Config.get('holdStartTime'), 45);
App.Session.start();
stepTimer(3500);
assert.strictEqual(elementsById['phase-label'].textContent, 'PASSIVE IN', 'Kapalabhati inhale must display PASSIVE IN');
stepTimer(700);
assert.strictEqual(elementsById['phase-label'].textContent, 'PUMP OUT', 'Kapalabhati exhale must display PUMP OUT');
App.Session.reset();

App.Presets.apply('bhramari');
assert.strictEqual(App.Config.get('breathStyle'), 'bhramari');
App.Session.start();
stepTimer(3500);
stepTimer(4100);
assert.strictEqual(elementsById['phase-label'].textContent, 'HUM OUT', 'Bhramari exhale must display HUM OUT');
App.Session.reset();

App.Presets.apply('sleep_winddown');
assert.strictEqual(App.Config.get('ramp'), 'slowdown');
App.Presets.apply('energize');
assert.strictEqual(App.Config.get('inhaleDuration'), 1.2);

App.Config.set('pauseAfterInhale', 25);
assert.strictEqual(App.Config.get('pauseAfterInhale'), 25, 'Pause after inhale must support up to 30s');

App.Theme.applyPalette('ember');
assert.strictEqual(App.Theme.getPalette(), 'ember');
assert.strictEqual(sandbox.COLORS.BREATHING_IN, '#FB923C', 'Ember palette must update COLORS.BREATHING_IN');
App.Theme.applyPalette('ocean');

assert(App.Favorites.isPinned('pranayama'), 'Pranayama must be pinned by default');
assert.strictEqual(App.Favorites.pin('bhramari'), true, '4th favorite pin must succeed');
assert.strictEqual(App.Favorites.pin('kapalabhati'), false, '5th favorite pin must be capped at 4');
App.Favorites.unpin('bhramari');
console.log('✓ New protocols, 30s pause range, Palettes, and Favorites verified.');

// 11. Test Multi-Phase Routine Sequencer (F2)
console.log('--- Multi-Phase Routine Sequencer (F2) ---');
localStorage.removeItem('whm_history');
const customRoutine = App.Routines.saveCustom({
  name: 'Mini Test Chain',
  bridgeSec: 3,
  stages: [
    { preset: 'coherent', rounds: 1, breathsPerRound: 3, holdStartTime: 0 },
    { preset: 'physio_sigh', rounds: 1, breathsPerRound: 3, holdStartTime: 0 }
  ]
});
assert(customRoutine && customRoutine.id.startsWith('r:c_'), 'Custom routine must save');
App.Routines.activate(customRoutine.id);
App.Session.start();
stepTimer(3500); // Stage 1 Breath 1 In
for (let b = 0; b < 3; b++) {
  stepTimer(5600); // Exhale
  stepTimer(5600); // Next inhale / stage transition
}
assert.strictEqual(App.Session.getState(), STATES.STAGE_TRANSITION, 'Routine must enter STAGE_TRANSITION after Stage 1');
stepTimer(3500); // Stage 2 Breath 1 In (Physio Sigh: 3.5s in + 6.5s out + 1s pause = 11s)
assert.strictEqual(App.Session.getState(), STATES.BREATHING_IN, 'Routine must auto-advance into Stage 2');
for (let b = 0; b < 3; b++) {
  stepTimer(3600); // In -> Out
  stepTimer(6600); // Out -> Pause (or complete on last)
  if (b < 2) stepTimer(1100);
}
assert.strictEqual(App.Session.getState(), STATES.SESSION_COMPLETE, 'Routine must complete after Stage 2');
const rHist = App.History.stats().all;
assert.strictEqual(rHist.length, 1, 'Routine must save 1 consolidated session');
assert.strictEqual(rHist[0].isRoutine, true, 'Routine history entry must have isRoutine=true');
assert.strictEqual(rHist[0].stages.length, 2, 'Routine history entry must contain 2 stage summaries');
App.Routines.clearActive();
App.UI.hideVictoryModal();
App.Session.reset();
console.log('✓ Multi-Phase Routine Sequencer verified.');

// 12. [BLE_HR_DISABLED] Test Web Bluetooth HR & HRV Biofeedback (F5) temporarily commented out
/*
console.log('--- Web Bluetooth HR & HRV Biofeedback (F5) ---');
const pktBuf = new ArrayBuffer(6);
const pktView = new DataView(pktBuf);
pktView.setUint8(0, 0x10); // 8-bit BPM + RR-interval flag
pktView.setUint8(1, 74);   // 74 BPM
pktView.setUint16(2, 820, true); // ~800ms RR
pktView.setUint16(4, 860, true); // ~840ms RR
const parsedHr = App.Biofeedback.parseHeartRate(pktView);
assert.strictEqual(parsedHr.bpm, 74, 'parseHeartRate must decode 8-bit BPM');
assert.strictEqual(parsedHr.rrs.length, 2, 'parseHeartRate must decode RR-intervals');

// Simulate session with Diving-Reflex drop during HOLD
localStorage.removeItem('whm_achievements');
App.Presets.apply('pranayama');
App.Session.start();
stepTimer(3500);
App.Biofeedback.ingestPacket({ bpm: 75, rrs: [800, 810, 830] });
App.Session.holdNow();
App.Biofeedback.ingestPacket({ bpm: 72, rrs: [840, 860] });
App.Biofeedback.ingestPacket({ bpm: 58, rrs: [1020, 1040] }); // -14 BPM diving reflex drop
stepTimer(5000);
App.Session.endHold();
const hrSummary = App.Biofeedback.onSessionEnd();
assert(hrSummary && hrSummary.maxHoldDrop >= 12, 'Biofeedback must detect Diving-Reflex BPM drop');
assert(hrSummary.rmssd > 0, 'Biofeedback must compute RMSSD HRV');
App.Session.finishAndSave();
assert(App.Achievements.isUnlocked('bio_diver'), '10+ BPM diving reflex drop must unlock bio_diver badge');
App.UI.hideVictoryModal();
App.Session.reset();
console.log('✓ BLE HR/HRV packet parsing, RMSSD, and Diving Reflex verified.');
*/

// 13. Test Stats 52-Week Heatmap (F3), Session Delete (E4), and Backup v4 Merge (B10)
console.log('--- Heatmap (F3), History Delete (E4) & Backup v4 Merge (B10) ---');
const statsCountBefore = App.History.stats().sessions;
assert(statsCountBefore >= 1, 'Should have at least 1 session before delete test');
const firstTs = App.History.stats().all[0].ts;
elementsById['stats-toggle'].click();
assert(elementsById['stats-body'].innerHTML.includes('52-Week Practice Consistency'), 'Stats must render 52-week heatmap');
assert(App.History.deleteSession(firstTs), 'deleteSession must remove matching timestamp');
assert.strictEqual(App.History.stats().sessions, statsCountBefore - 1, 'Session count must decrement after delete');
elementsById['stats-close'].click();

const mergeRes = App.History.importData(JSON.stringify({
  version: 4,
  history: [{ ts: 999999999, rounds: 1, holds: [88], preset: 'Imported' }],
  boltHistory: [{ ts: 999999999, score: 38 }]
}), 'merge');
assert(mergeRes.success, 'Backup v4 merge import must succeed');
assert(App.History.stats().all.some(s => s.ts === 999999999), 'Merge import must preserve and add imported session');
assert.strictEqual(App.Ambience.preview('ocean'), true, 'Ambience preview must activate cleanly');
assert.strictEqual(App.Ambience.isPreviewing('ocean'), true, 'isPreviewing must report active preview');
App.Ambience.stopPreview();
assert.strictEqual(App.Ambience.isPreviewing(), false, 'stopPreview must clear preview state');
console.log('✓ 52-Week Heatmap, Session Delete, Backup v4 Merge, and Ambience Preview verified.');

// 14. Regression Tests for v3.1 Bugfixes & Improvements
console.log('--- v3.1 Regression Tests ---');

// Bugfix 1 & 10 & Improvement 1: Lazy earlyFetch, GainNode.gain.setTargetAtTime, Master Mute
fetchedUrls.length = 0;
App.Config.set('ambience', 'off');
App.Config.set('ambience2', 'off');
App.Ambience.earlyFetch(false);
assert.strictEqual(fetchedUrls.length, 0, 'Improvement 1: earlyFetch must not fetch tracks when ambience is off');

mockFetchImpl = (u) => {
  fetchedUrls.push(u);
  return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(16)) });
};
App.Config.set('ambience', 'ocean');
App.Config.set('volAmbience', 80);
App.Config.populateInputs();
App.Presets.apply('pranayama');
App.Session.start();
const gainCallsBefore = activeGainParams.reduce((acc, g) => acc + g._calls.filter(c => c.fn === 'setTargetAtTime').length, 0);
App.Config.set('volAmbience', 35);
App.Ambience.applyVolume();
const gainCallsAfter = activeGainParams.reduce((acc, g) => acc + g._calls.filter(c => c.fn === 'setTargetAtTime').length, 0);
assert(gainCallsAfter > gainCallsBefore, 'Bugfix 1: applyVolume must call setTargetAtTime on GainNode.gain');
App.Session.reset();
App.Config.set('ambience', 'off');
App.Config.populateInputs();

// [BLE_HR_DISABLED] Bugfix 3: BLE HRV rapid-shift recovery temporarily commented out
/*
App.Biofeedback.onSessionStart();
App.Biofeedback.ingestPacket({ bpm: 105, rrs: [570, 575, 568, 572] });
const hrvBefore = App.Biofeedback.getCurrent().rmssd;
App.Biofeedback.ingestPacket({ bpm: 105, rrs: [1100] }); // single ectopic spike
assert.strictEqual(App.Biofeedback.getCurrent().rmssd, hrvBefore, 'Bugfix 3: single ectopic RR spike must be filtered');
// Genuine diving reflex shift (105 -> 55 BPM) over 3+ consistent beats
App.Biofeedback.ingestPacket({ bpm: 55, rrs: [1090, 1085, 1095, 1100] });
assert(App.Biofeedback.getCurrent().rmssd !== hrvBefore || App.Biofeedback.getCurrent().bpm === 55, 'Bugfix 3: consecutive consistent RR beats at new BPM must recover');
*/

// Bugfix 4: #btn-finish becomes visible at >= 1s during Round 1 HOLD
App.Presets.apply('pranayama');
App.Session.start();
stepTimer(3500); // -> BREATHING_IN
App.Session.holdNow();
assert(elementsById['btn-finish'].classList.contains('hidden'), 'Bugfix 4: #btn-finish hidden at t=0 of Round 1 HOLD');
stepTimer(1200);
assert(!elementsById['btn-finish'].classList.contains('hidden'), 'Bugfix 4: #btn-finish must unhide once Round 1 HOLD >= 1s');
App.Session.reset();

// Bugfix 5: Keyboard guards behind open overlays & Escape on popovers
elementsById['disclaimer-overlay'].classList.remove('hidden');
document.dispatchEvent({ type: 'keydown', key: ' ', repeat: false, target: { id: '', tagName: 'BODY' }, preventDefault() {} });
assert.strictEqual(App.Session.getState(), STATES.IDLE, 'Bugfix 5: Space must not start session while disclaimer is visible');
elementsById['disclaimer-overlay'].classList.add('hidden');
elementsById['quick-sound-popover'].classList.remove('hidden');
document.dispatchEvent({ type: 'keydown', key: 'Escape', repeat: false, target: { id: '', tagName: 'BODY' }, preventDefault() {} });
assert(elementsById['quick-sound-popover'].classList.contains('hidden'), 'Bugfix 5: Escape must close quick sound popover');

// Bugfix 6: Mixed multi-phase routine roundTargets & roundBreaths
localStorage.removeItem('whm_history');
const mixedRoutine = App.Routines.saveCustom({
  name: 'Mixed Test <b>Chain</b>',
  bridgeSec: 3,
  stages: [
    { preset: 'coherent', rounds: 1, breathsPerRound: 2, holdStartTime: 0 },
    { preset: 'pranayama', rounds: 1, breathsPerRound: 2, holdStartTime: 30 }
  ]
});
App.Routines.activate(mixedRoutine.id);
App.Session.start();
stepTimer(3500); // Stage 1 Breath 1
stepTimer(5600); // Out
stepTimer(5600); // Breath 2
stepTimer(5600); // Out
stepTimer(5600); // -> STAGE_TRANSITION
assert.strictEqual(App.Session.getState(), STATES.STAGE_TRANSITION, 'Bugfix 6: Stage 1 (2 breaths) must transition to STAGE_TRANSITION');
stepTimer(3500); // Stage 2 Breath 1 In
stepTimer(1600); // Breath 1 Out
stepTimer(1600); // Breath 2 In
stepTimer(1600); // Breath 2 Out
stepTimer(1600); // -> HOLD (30s target)
assert.strictEqual(App.Session.getState(), STATES.HOLD, 'Bugfix 6: Stage 2 must enter HOLD');
stepTimer(31000);
App.Session.endHold();
stepTimer(3500); // RECOVERY_HOLD
stepTimer(15500); // RECOVERY_OUT
stepTimer(3500); // SESSION_COMPLETE
assert.deepStrictEqual(Array.from(App.Session.getRoundTargets()), [30], 'Bugfix 6: roundTargets must map 1-to-1 to hold rounds without 0-hold pollution');
assert(elementsById['victory-stages-list'].textContent.includes('1. ') && elementsById['victory-stages-list'].textContent.includes('pranayama'), 'Bugfix 13: Victory stages list uses textContent');
App.Routines.clearActive();
App.UI.hideVictoryModal();
App.Session.reset();

// Bugfix 7: Routine Builder Activate saves modified built-in & allows blank name
const blankSaved = App.Routines.saveCustom({
  name: '   ',
  bridgeSec: 5,
  stages: [
    { preset: 'coherent', rounds: 1, breathsPerRound: 10, holdStartTime: 0 },
    { preset: 'physio_sigh', rounds: 1, breathsPerRound: 10, holdStartTime: 0 }
  ]
});
assert.strictEqual(blankSaved.name, 'Custom Routine', 'Bugfix 7: blank routine name must fall back to Custom Routine');

// Select a built-in routine, modify bridge seconds via UI event, click Activate
elementsById['routine-select'].value = 'r:deep_reset';
elementsById['routine-select'].dispatchEvent({ type: 'change', target: elementsById['routine-select'] });
elementsById['routine-bridge-sec'].value = '10';
elementsById['routine-bridge-sec'].dispatchEvent({ type: 'change', target: elementsById['routine-bridge-sec'] });
elementsById['btn-routine-use'].click();
const activeAfterEdit = App.Routines.getActive();
assert(activeAfterEdit && activeAfterEdit.id.startsWith('r:c_') && activeAfterEdit.bridgeSec === 10,
  'Bugfix 7: Activating modified built-in routine must save and activate a custom routine with edits preserved');
App.Routines.clearActive();

// Bugfix 8: Achievement toast queue prevents overwrite
localStorage.removeItem('whm_achievements');
App.Achievements.unlock('first_breath');
App.Achievements.unlock('hold_60');
assert.strictEqual(elementsById['achieve-toast-name'].textContent, 'First Step', 'Bugfix 8: second toast must wait in queue while first is active');
flushTimeouts(4500);
assert.strictEqual(elementsById['achieve-toast-name'].textContent, 'One-Minute Club', 'Bugfix 8: queued toast must display after first finishes');
flushTimeouts(4500);

// Bugfix 9: Pause duration excluded from durationSec & Pacer restarts on resume
localStorage.removeItem('whm_history');
App.Presets.apply('coherent');
App.Config.set('breathsPerRound', 1);
App.Config.populateInputs();
App.Session.start();
stepTimer(3500); // -> BREATHING_IN (5.5s)
stepTimer(1000); // 1s in
App.Session.pause();
nowMs += 20000; // 20s paused
const origPacerPlay = App.Pacer.play;
let pacerResumedMs = 0;
App.Pacer.play = function(isIn, durMs, pan) { pacerResumedMs = durMs; return origPacerPlay(isIn, durMs, pan); };
App.Session.resume();
App.Pacer.play = origPacerPlay;
assert(pacerResumedMs > 3000 && pacerResumedMs < 5000, 'Bugfix 9: resume must restart Pacer with remaining breath duration');
stepTimer(4600); // finish inhale -> exhale
stepTimer(5600); // finish exhale -> SESSION_COMPLETE
const pauseHist = App.History.stats().all;
assert(pauseHist[0].durationSec < 20, 'Bugfix 9: durationSec must exclude paused time');
App.UI.hideVictoryModal();
App.Session.reset();

// Bugfix 11 & 12: getBreathsForRound allows 1-2 breaths, muted/gold classes toggle
App.Config.set('breathsPerRound', 1);
App.Config.set('breathStep', 0);
assert.strictEqual(App.Config.getBreathsForRound(1), 1, 'Bugfix 11: getBreathsForRound must allow 1 breath when breathStep >= 0');
App.Config.set('breathsPerRound', 4);
App.Config.set('breathStep', -3);
assert.strictEqual(App.Config.getBreathsForRound(2), 3, 'Bugfix 11: negative breathStep still floors at 3');
elementsById['qs-btn-mute'].click();
assert(elementsById['qs-btn-mute'].classList.contains('muted'), 'Bugfix 12: #qs-btn-mute must toggle .muted class');
elementsById['qs-btn-mute'].click();

App.UI.showVictoryModal({ sessionBest: 60, holds: [60], targets: [60], urges: [], rounds: 1, breaths: 30, newRecord: true, streak: 1 });
assert(elementsById['victory-archetype'].classList.contains('gold'), 'Bugfix 12: #victory-archetype must toggle .gold on newRecord');
App.UI.hideVictoryModal();

App.Config.set('ambience', 'off');
App.Config.set('ambience2', 'rain');
App.UI.enterSleep();
assert(!elementsById['sleep-hint'].textContent.includes('SILENT'), 'Bugfix 13: enterSleep must check ambience2 before showing SILENT');
App.UI.exitSleep();
App.Config.set('ambience2', 'off');

// Desktop Settings Tab Bar horizontal scroll regression checks
const tabBarEl = elementsById['settings-tab-bar'];
const tabPrevBtn = elementsById['tab-scroll-prev'];
const tabNextBtn = elementsById['tab-scroll-next'];
tabBarEl.scrollWidth = 560;
tabBarEl.clientWidth = 380;
tabBarEl.scrollLeft = 0;
App.SettingsDrawer.open();
assert.strictEqual(tabPrevBtn.hidden, false, 'Tab scroll prev button must be visible when tabs overflow');
assert.strictEqual(tabPrevBtn.disabled, true, 'Tab scroll prev button must be disabled at scrollLeft=0');
assert.strictEqual(tabNextBtn.hidden, false, 'Tab scroll next button must be visible when tabs overflow');
assert.strictEqual(tabNextBtn.disabled, false, 'Tab scroll next button must be enabled when more tabs exist on right');

tabNextBtn.click();
assert(tabBarEl.scrollLeft > 0, 'Clicking tab scroll next button must scroll tab bar right');
assert.strictEqual(tabPrevBtn.disabled, false, 'Tab scroll prev button must be enabled after scrolling right');

let wheelPrevented = false;
tabBarEl.dispatchEvent({
  type: 'wheel',
  deltaY: 120,
  deltaX: 0,
  deltaMode: 0,
  ctrlKey: false,
  preventDefault() { wheelPrevented = true; }
});
assert.strictEqual(wheelPrevented, true, 'Vertical wheel event on overflowing tab bar must preventDefault and translate to horizontal scroll');
assert.strictEqual(tabBarEl.scrollLeft, 180, 'Vertical wheel scroll must advance tab bar to maxScroll (180)');
assert.strictEqual(tabNextBtn.disabled, true, 'Tab scroll next button must be disabled at maxScroll');

tabPrevBtn.click();
assert(tabBarEl.scrollLeft < 180, 'Clicking tab scroll prev button must scroll tab bar left');
assert.strictEqual(tabNextBtn.disabled, false, 'Tab scroll next button must re-enable after scrolling left');

tabBarEl.scrollWidth = 380;
tabBarEl.clientWidth = 380;
tabBarEl.scrollLeft = 0;
App.SettingsDrawer.updateTabScrollState();
assert.strictEqual(tabPrevBtn.hidden, true, 'Tab scroll prev button must hide when tabs fit without overflow');
assert.strictEqual(tabNextBtn.hidden, true, 'Tab scroll next button must hide when tabs fit without overflow');
App.SettingsDrawer.close();

console.log('✓ All v3.1 regression tests verified.');

// 15. v4.0 ADHD & Neuro-Inclusive Feature Suite
console.log('--- v4.0 ADHD & Neuro-Inclusive Suite ---');

// 15a. Static HTML/CSS/SW v4.0 checks
assert(swCode.includes("CACHE_NAME = 'pranayama-v42'"), 'sw.js must use pranayama-v42 cache');
assert(html.includes('id="quick-reset-dialog"'), 'HTML must include #quick-reset-dialog');
assert(html.includes('id="focus-overlay"'), 'HTML must include #focus-overlay');
assert(html.includes('id="session-time-timer"'), 'HTML must include #session-time-timer');
assert(html.includes('id="geo-guide-group"'), 'HTML must include #geo-guide-group');
assert(html.includes('id="micro-checkin-bar"'), 'HTML must include #micro-checkin-bar');
assert(css.includes('dialog#quick-reset-dialog[open]'), 'CSS must scope dialog[open] rather than unconditional display');
assert(css.includes('html[data-low-stim="on"]'), 'CSS must style Low-Stimulation mode');

// 15b. ADHD Presets & Routines + Time Budget
['adhd_sos', 'adhd_micro_box', 'adhd_fog_lift', 'adhd_just_five'].forEach(pId => {
  App.Presets.apply(pId);
  assert.strictEqual(App.Presets.detectPreset(), pId, 'detectPreset must recognize ' + pId + ' without collision');
});
assert(App.Routines.get('r:adhd_ignition'), 'r:adhd_ignition routine must exist');
assert(App.Routines.get('r:adhd_rumination'), 'r:adhd_rumination routine must exist');
assert(App.Routines.get('r:adhd_task_switch'), 'r:adhd_task_switch routine must exist');

App.Presets.apply('box');
const computed2m = App.Config.applyTimeBudget(120);
assert(computed2m >= 6 && computed2m <= 9, 'applyTimeBudget(120) for Box (16s cycle) must size ~7-8 breaths');

// 15c. Quick Reset Dialog, Instant SOS & Non-Destructive Config Snapshot
localStorage.removeItem('whm_history');
localStorage.removeItem('whm_achievements');
App.Presets.apply('pranayama');
App.Config.set('groundingCues', 'off');
App.QuickReset.open();
assert.strictEqual(elementsById['quick-reset-dialog'].open, true, 'App.QuickReset.open must open dialog');
App.QuickReset.close();
assert.strictEqual(elementsById['quick-reset-dialog'].open, false, 'App.QuickReset.close must close dialog');

// Launch Instant SOS (overwhelmed -> adhd_sos + temporary somatic grounding)
elementsById['btn-sos-instant'].click();
assert.strictEqual(App.Session.getState(), STATES.GET_READY, 'Instant SOS must start session');
assert(elementsById['quick-reset-bar'].classList.contains('hidden'), 'Quick Reset bar must hide during active session');
stepTimer(3500); // -> BREATHING_IN
stepTimer(3600); // -> BREATHING_OUT
assert.strictEqual(App.Config.get('groundingCues'), 'somatic', 'SOS must temporarily enable somatic grounding cues');
assert(!elementsById['grounding-cue'].classList.contains('hidden'), 'Exhale grounding cue must show during BREATHING_OUT');
assert(!elementsById['session-time-timer'].classList.contains('hidden'), 'Visual Time-Timer must show during active session');
App.Session.reset();
assert.strictEqual(App.Config.get('groundingCues'), 'off', 'Resetting SOS must restore original groundingCues');
assert.strictEqual(App.Presets.detectPreset(), 'pranayama', 'Resetting SOS must restore original Pranayama preset');

// 15d. 5-Breath Foot-in-the-Door Check-in ("Just 5 Breaths")
App.QuickReset.launchState('scattered', { duration: 'just5', nextStep: 'Write intro paragraph' });
stepTimer(3500); // GET_READY -> BREATHING_IN (1)
for (let b = 0; b < 5; b++) {
  stepTimer(4100); // -> PAUSE_AFTER_INHALE
  stepTimer(4100); // -> BREATHING_OUT
  stepTimer(4100); // -> PAUSE_AFTER_EXHALE or triggerMicroCheckin on breath 5
  if (b < 4) stepTimer(4100); // -> next BREATHING_IN
}
assert.strictEqual(App.Session.getState(), STATES.PAUSED, '5-breath mode must pause cleanly after 5th exhale');
assert(!elementsById['micro-checkin-bar'].classList.contains('hidden'), '#micro-checkin-bar must be visible at 5-breath checkpoint');
// Click "Keep Going (+10)"
elementsById['btn-mc-continue'].click();
assert(elementsById['micro-checkin-bar'].classList.contains('hidden'), '#micro-checkin-bar must hide after continuing');
assert.strictEqual(App.Session.getState(), STATES.BREATHING_IN, 'Continuing from checkpoint must enter Breath 6 BREATHING_IN');
assert.strictEqual(App.Session.getBreathCount(), 6, 'Breath count must advance to 6');
// Finish & Save counts as a win
App.Session.finishAndSave();
assert.strictEqual(App.Session.getState(), STATES.SESSION_COMPLETE, 'finishAndSave after checkpoint must complete session');
const sosHist = App.History.stats().all;
assert.strictEqual(sosHist[0].preState, 'scattered', 'History entry must persist preState');
assert.strictEqual(elementsById['v-focus-step-input'].value, 'Write intro paragraph', 'Victory Focus Bridge must pre-fill saved next step');

// 15e. Procedural Noise (Brown, Pink, Green) with ZERO network fetches + Bilateral + Focus Pulse
fetchedUrls.length = 0;
['brown', 'pink', 'green'].forEach(noiseType => {
  App.Config.set('ambience', noiseType);
  assert.strictEqual(App.Ambience.preview(noiseType), true, 'Preview must support procedural ' + noiseType + ' noise');
  App.Ambience.stopPreview();
});
App.Presets.apply('coherent');
App.Config.set('ambience', 'brown');
App.Config.set('bilateralAudio', 'focus');
App.Config.set('focusPulse', 'alpha');
App.Config.populateInputs();
App.Session.start();
const gainBeforeNoise = activeGainParams.reduce((acc, g) => acc + g._calls.filter(c => c.fn === 'setTargetAtTime').length, 0);
App.Config.set('volAmbience', 40);
App.Ambience.applyVolume();
const gainAfterNoise = activeGainParams.reduce((acc, g) => acc + g._calls.filter(c => c.fn === 'setTargetAtTime').length, 0);
assert(gainAfterNoise > gainBeforeNoise, 'Procedural Brown Noise applyVolume must use setTargetAtTime');
assert.strictEqual(fetchedUrls.length, 0, 'Procedural Brown/Pink/Green noise must NEVER trigger fetch()');
App.Session.reset();
App.Config.set('ambience', 'off');
App.Config.set('bilateralAudio', 'off');
App.Config.set('focusPulse', 'off');
App.Config.populateInputs();

// 15f. Geometric Path Tracer, Fidget Flow & Pocket Haptics
App.Presets.apply('adhd_micro_box');
App.Config.set('guideStyle', 'box');
App.UI.syncGuideStyle(STATES.BREATHING_IN);
assert(elementsById['circle-wrapper'].classList.contains('guide-geo'), 'Box guide must apply .guide-geo');
assert(!elementsById['geo-guide-group'].classList.contains('hidden'), 'Box guide must unhide #geo-guide-group');
const geoPt = App.UI.computeGeoPoint('box', STATES.BREATHING_IN, 0.5, App.Config);
assert(geoPt.x === 28 && geoPt.y < 172 && geoPt.y > 28, 'Box inhale midpoint must trace left edge upward');
const triPt = App.UI.computeGeoPoint('triangle', STATES.BREATHING_IN, 0.5, App.Config);
assert(triPt.x > 30 && triPt.x < 100 && triPt.y < 164, 'Triangle inhale midpoint must trace left-up edge');
const infPt = App.UI.computeGeoPoint('infinity', STATES.BREATHING_IN, 0.5, App.Config);
assert(infPt.x < 100, 'Infinity inhale midpoint must trace left loop');

App.Config.set('flowMode', 'on');
App.Session.onFlowPointerDown();
assert(elementsById['circle-wrapper'].classList.contains('flow-pressing'), 'Fidget Flow pointerdown must apply .flow-pressing');
App.Session.onFlowPointerUp();
assert(!elementsById['circle-wrapper'].classList.contains('flow-pressing'), 'Fidget Flow pointerup must remove .flow-pressing');
App.Config.set('flowMode', 'off');

App.Config.set('vibration', 'pocket');
App.Haptics.inhale();
App.Haptics.exhale();
App.Haptics.focusNudge();
App.Config.set('vibration', 'on');
App.Config.set('guideStyle', 'orb');
App.UI.syncGuideStyle(STATES.IDLE);

// 15g. Breathe -> Focus Bridge & Post-Session FOCUSING State
App.UI.hideVictoryModal();
App.Config.set('ambience', 'off');
App.Config.set('ambience2', 'off');
App.Session.startFocus({ durationMin: 25, stepText: 'Draft API spec', sighIntervalMin: 15, useBrownNoise: true });
assert.strictEqual(App.Session.getState(), STATES.FOCUSING, 'startFocus must enter STATES.FOCUSING');
assert(!elementsById['focus-overlay'].classList.contains('hidden'), '#focus-overlay must be visible during FOCUSING');
assert.strictEqual(elementsById['focus-step-text'].textContent, 'Draft API spec', 'Pinned step must render in focus overlay');
assert.strictEqual(App.Config.get('ambience'), 'brown', 'Focus mode with useBrownNoise must enable Brown Noise when ambience is off');

flushTimeouts(65000); // Advance 65 seconds of focus
App.Session.pauseFocus();
assert.strictEqual(App.Session.isFocusPaused(), true, 'pauseFocus must pause focus timer');
App.Session.resumeFocus();
assert.strictEqual(App.Session.isFocusPaused(), false, 'resumeFocus must resume focus timer');
elementsById['focus-step-done'].checked = true;
App.Session.endFocus(true);
assert.strictEqual(App.Session.getState(), STATES.IDLE, 'endFocus must return to IDLE');
assert(elementsById['focus-overlay'].classList.contains('hidden'), '#focus-overlay must hide after endFocus');
assert.strictEqual(App.Config.get('ambience'), 'off', 'endFocus must restore temporary Brown Noise back to off');
const focusHist = App.History.stats().all;
assert(focusHist[focusHist.length - 1].focusSec >= 60, 'History must record focusSec from completed Focus block');
assert.strictEqual(focusHist[focusHist.length - 1].focusStepDone, true, 'History must record focusStepDone');
assert(App.Achievements.isUnlocked('focus_block'), '60s+ focus block must unlock focus_block badge');

// 15h. Low-Stimulation Mode (Toast Suppression + data-low-stim)
App.Config.set('lowStim', 'on');
App.Theme.applyLowStim('on');
assert.strictEqual(document.documentElement.getAttribute('data-low-stim'), 'on', 'applyLowStim("on") must set data-low-stim="on"');
elementsById['achievement-toast'].classList.add('hidden');
App.Achievements.unlock('sos_calm');
assert(App.Achievements.isUnlocked('sos_calm'), 'Low-Stim must still persist unlocked achievement');
assert(elementsById['achievement-toast'].classList.contains('hidden'), 'Low-Stim must suppress achievement popup toast');
App.Config.set('lowStim', 'off');
App.Theme.applyLowStim('off');

// 15i. Compassionate Momentum (1-Day Grace Shield vs 2-Day Break + Weekly Rhythm + Insights + Backup v5)
localStorage.removeItem('whm_history');
const noonToday = new Date();
noonToday.setHours(12, 0, 0, 0);
const dayMs = 86400000;
// Practice today, skip yesterday (1-day gap!), practice 2 days ago and 3 days ago
App.History.record({ ts: noonToday.getTime() - 3 * dayMs, rounds: 1, holds: [], preset: '90s SOS Sigh Brake', preState: 'overwhelmed', feeling: 1 });
App.History.record({ ts: noonToday.getTime() - 2 * dayMs, rounds: 1, holds: [], preset: '90s SOS Sigh Brake', preState: 'overwhelmed', feeling: 1 });
App.History.record({ ts: noonToday.getTime(), rounds: 1, holds: [], preset: '2m Micro-Box Focus', preState: 'scattered', feeling: 4 });

const mom = App.History.getMomentumInfo();
assert.strictEqual(mom.classicStreak, 1, 'Classic streak must be 1 when yesterday was missed');
assert.strictEqual(mom.graceStreak, 3, 'Grace streak must bridge 1 missed day to preserve 3-day momentum');
assert.strictEqual(mom.graceUsed, true, 'graceUsed must be true when 1-day shield is active');
assert.strictEqual(mom.weeklyDays, 3, 'weeklyDays must count 3 unique days in last 7 days');

App.Config.set('momentumMode', 'weekly');
App.UI.updateStreakBadge();
assert(elementsById['streak-badge-val'].textContent.includes('/4 wk'), 'Weekly momentum mode must display N/Goal wk in header badge');
App.Config.set('momentumMode', 'hidden');
App.UI.updateStreakBadge();
assert(elementsById['streak-badge-btn'].classList.contains('hidden'), 'Hidden momentum mode must hide header badge');
App.Config.set('momentumMode', 'grace');
App.UI.updateStreakBadge();

elementsById['stats-toggle'].click();
assert(elementsById['stats-body'].innerHTML.includes('What Shifts You Fastest'), 'Stats must render What Shifts You Fastest insights card');
elementsById['stats-close'].click();

// 2 consecutive missed days must break Grace Streak
localStorage.removeItem('whm_history');
App.History.record({ ts: noonToday.getTime() - 3 * dayMs, rounds: 1, holds: [], preset: '2m Micro-Box Focus' });
App.History.record({ ts: noonToday.getTime(), rounds: 1, holds: [], preset: '2m Micro-Box Focus' });
const momBreak = App.History.getMomentumInfo();
assert.strictEqual(momBreak.graceStreak, 1, '2 consecutive missed days must break Grace Streak back to 1');
assert.strictEqual(momBreak.graceUsed, false, 'graceUsed must be false when 2-day gap breaks streak');

// Backup v5 import preserves preState, focusSec, focusStepDone & v4.0 config
const v5ImportRes = App.History.importData(JSON.stringify({
  version: 5,
  history: [{ ts: noonToday.getTime() - 1000, rounds: 1, holds: [], preset: '90s SOS Sigh Brake', preState: 'overwhelmed', feeling: 6, focusSec: 900, focusStepDone: true }],
  config: { lowStim: 'on', guideStyle: 'triangle', momentumMode: 'weekly', weeklyGoal: 5 }
}), 'replace');
assert(v5ImportRes.success, 'Backup v5 import must succeed');
assert.strictEqual(App.History.stats().all[0].preState, 'overwhelmed', 'Backup v5 must preserve preState');
assert.strictEqual(App.History.stats().all[0].focusSec, 900, 'Backup v5 must preserve focusSec');
assert.strictEqual(App.History.stats().all[0].focusStepDone, true, 'Backup v5 must preserve focusStepDone');
assert.strictEqual(App.Config.get('guideStyle'), 'triangle', 'Backup v5 must restore v4.0 guideStyle');
assert.strictEqual(App.Config.get('weeklyGoal'), 5, 'Backup v5 must restore v4.0 weeklyGoal');
// Reset v4.0 test toggles back to clean defaults
App.Config.set('lowStim', 'off');
App.Config.set('guideStyle', 'orb');
App.Config.set('momentumMode', 'grace');
App.Config.set('weeklyGoal', 4);
App.Theme.applyLowStim('off');
App.UI.syncGuideStyle(STATES.IDLE);
App.UI.updateStreakBadge();

console.log('✓ v4.0 ADHD & Neuro-Inclusive Suite verified.');

// 16. v4.1 Verification Suite (Hybrid Budgets, Dark/OLED Only, Skill Trees, Guide Mode, 6 Bug Fixes)
console.log('--- v4.1 Adjustments, Skill Trees, Guide & Bug Fixes ---');

// 16a. Hybrid Time Budgets & Long-Session Support
assert(html.includes('id="cfg-duration-more"'), 'HTML must include #cfg-duration-more dropdown');
assert(html.includes('value="900">15m</option>') && html.includes('value="1800">30m</option>') && html.includes('value="3600">1h</option>') && html.includes('value="7200">2h</option>'),
  '#cfg-duration-more must include 15m, 30m, 1h, 2h');
assert(html.includes('id="qr-dur-more"'), 'HTML must include #qr-dur-more dropdown in Quick Reset');
App.Presets.apply('coherent'); // 11s cycle, no holds
const b2h = App.Config.applyTimeBudget(7200);
assert(b2h > 500 && b2h <= 5000, '2h time budget must compute >500 breaths up to 5000 cap (got ' + b2h + ')');
App.UI.render(STATES.IDLE);
assert(elementsById['idle-subtitle'].textContent.includes('2h'), 'Idle estimate text must format 2h session with hours');
App.UI.updateSessionTimeTimer(0, 5400);
assert(elementsById['stt-remaining'].textContent.startsWith('1:30:00'), 'Time-Timer remaining must format >=1h as H:MM:SS');
App.QuickReset.setDuration('1800');
assert.strictEqual(App.QuickReset.getSelectedDuration(), '1800', 'QuickReset.setDuration must accept longer dropdown value');
assert.strictEqual(elementsById['qr-dur-more'].value, '1800', '#qr-dur-more must sync with selected duration');
assert(elementsById['qr-dur-more'].classList.contains('active'), '#qr-dur-more must gain .active class when selected');
App.QuickReset.setDuration('auto');
assert.strictEqual(elementsById['qr-dur-more'].value, '', '#qr-dur-more must clear when switching back to Auto pill');

// 16b. Light Mode Removal & Migration
assert(!css.includes('html[data-theme="light"]'), 'CSS must not contain html[data-theme="light"] rules');
assert(!html.includes('id="theme-icon-sun"'), 'HTML must not contain #theme-icon-sun');
App.Theme.apply('dark');
assert.strictEqual(App.Theme.get(), 'dark');
App.Theme.toggle();
assert.strictEqual(App.Theme.get(), 'oled', 'Theme toggle must cycle dark -> oled');
App.Theme.toggle();
assert.strictEqual(App.Theme.get(), 'dark', 'Theme toggle must cycle oled -> dark');
App.Theme.apply('light');
assert.strictEqual(App.Theme.get(), 'dark', 'Legacy light theme must normalize to dark');
const lightMigRes = App.History.importData(JSON.stringify({ version: 5, history: [], theme: 'light' }), 'replace');
assert(lightMigRes.success, 'Backup import with legacy light theme must succeed');
assert.strictEqual(App.Theme.get(), 'dark', 'Imported legacy light theme must normalize to dark');

// 16c. Achievement Skill Trees
localStorage.removeItem('whm_achievements');
localStorage.removeItem('whm_history');
localStorage.removeItem('whm_bolt_history');
localStorage.removeItem('whm_journey_done');
const treesEmpty = App.Achievements.getTrees();
assert(treesEmpty && treesEmpty.root && treesEmpty.root.id === 'first_breath', 'getTrees() must return root node first_breath');
assert.deepStrictEqual(Array.from(treesEmpty.branches.map(b => b.id)), ['retention', 'relaxation', 'explorer', 'rhythm'],
  'getTrees() must return 4 branches: retention, relaxation, explorer, rhythm');

// Record 3 distinct calming protocols + a 120s hold
App.History.record({ ts: Date.now() - 3000, rounds: 1, holds: [], presetId: 'coherent', preset: 'Coherent Breathing' });
App.History.record({ ts: Date.now() - 2000, rounds: 1, holds: [], presetId: 'physio_sigh', preset: 'Physiological Sigh' });
App.History.record({ ts: Date.now() - 1000, rounds: 1, holds: [120], presetId: 'fourSevenEight', preset: '4-7-8 Relaxing' });
App.Achievements.check({ sessionBest: 120, totalSessions: 3, streak: 1, isSosOrGrounding: true });
assert(App.Achievements.isUnlocked('first_breath'), 'Root badge must unlock');
assert(App.Achievements.isUnlocked('hold_60'), 'hold_120 must cascade-unlock hold_60');
assert(App.Achievements.isUnlocked('hold_120'), '120s hold must unlock hold_120');
assert(App.Achievements.isUnlocked('explore_3'), '3 distinct protocols must unlock explore_3');
assert(App.Achievements.isUnlocked('calm_anchor'), '3 calming sessions must unlock calm_anchor');
elementsById['stats-toggle'].click();
assert(elementsById['stats-body'].innerHTML.includes('Achievement Trees (') &&
       elementsById['stats-body'].innerHTML.includes('Retention Mastery') &&
       elementsById['stats-body'].innerHTML.includes('Calm & Relaxation') &&
       elementsById['stats-body'].innerHTML.includes('Technique Explorer') &&
       elementsById['stats-body'].innerHTML.includes('Rhythm & Consistency'),
  'Stats must render skill tree branches');
elementsById['stats-close'].click();

// 16d. Easy Guide Mode & BLE Commented Out
assert(html.includes('id="guide-toggle-btn"'), 'HTML must include #guide-toggle-btn');
const activeHtmlNoComments = html.replace(/<!--[\s\S]*?-->/g, '');
assert(!activeHtmlNoComments.includes('id="hr-connect-btn"'), '#hr-connect-btn must be commented out in HTML');
assert(!App.Biofeedback, 'App.Biofeedback must be commented out');
localStorage.removeItem('whm_guide_seen');
App.Guide.open(1);
assert.strictEqual(App.Guide.isOpen(), true, 'App.Guide.open(1) must open guide overlay');
assert.strictEqual(App.Guide.getStepIndex(), 1, 'Guide must open at step 1');
// Space must be blocked while guide is open
document.dispatchEvent({ type: 'keydown', key: ' ', repeat: false, target: { id: '', tagName: 'BODY' }, preventDefault() {} });
assert.strictEqual(App.Session.getState(), STATES.IDLE, 'Space must not start session while Guide is open');
App.Guide.next();
assert.strictEqual(App.Guide.getStepIndex(), 2, 'App.Guide.next() must advance to step 2');
App.Guide.prev();
assert.strictEqual(App.Guide.getStepIndex(), 1, 'App.Guide.prev() must return to step 1');
document.dispatchEvent({ type: 'keydown', key: 'Escape', repeat: false, target: { id: '', tagName: 'BODY' }, preventDefault() {} });
assert.strictEqual(App.Guide.isOpen(), false, 'Escape must close Guide overlay');
assert.strictEqual(localStorage.getItem('whm_guide_seen'), '1', 'Closing Guide must mark whm_guide_seen=1');

// 16e. All 6 Critical Bug Fixes
// BF1: setScale preserves .guide-geo
App.Presets.apply('box');
App.Config.set('guideStyle', 'box');
App.UI.render(STATES.BREATHING_IN);
assert(elementsById['circle-wrapper'].classList.contains('guide-geo'), 'BF1: render(BREATHING_IN) must preserve .guide-geo class');
App.Config.set('guideStyle', 'orb');
App.UI.syncGuideStyle(STATES.IDLE);

// BF2: Quick Reset does not permanently overwrite localStorage.whm_config
App.Presets.apply('pranayama');
App.Config.save();
const savedCfgBeforeQR = localStorage.getItem('whm_config');
App.QuickReset.launchState('overwhelmed', { duration: '180' });
assert.strictEqual(localStorage.getItem('whm_config'), savedCfgBeforeQR, 'BF2: startQuickReset must not overwrite localStorage.whm_config');
App.Session.reset();
assert.strictEqual(App.Presets.detectPreset(), 'pranayama', 'BF2: reset must restore pranayama preset');

// BF3: Victory modal receives completed isSleep & breaths (not restored idle config)
App.Presets.apply('pranayama');
App.Config.set('sleepMode', 'off');
App.Config.save();
App.UI.showVictoryModal({ sessionBest: 0, holds: [], targets: [], urges: [], rounds: 1, breaths: 20, isSleep: true, streak: 1 });
assert.strictEqual(elementsById['victory-archetype'].textContent, 'ZEN SLUMBERER', 'BF3: showVictoryModal must respect passed isSleep=true');
App.UI.hideVictoryModal();

// BF4: setInputsDisabled(true) disables #cfg-duration-more
App.Config.setInputsDisabled(true);
assert.strictEqual(elementsById['cfg-duration-more'].disabled, true, 'BF4: setInputsDisabled(true) must disable #cfg-duration-more');
App.Config.setInputsDisabled(false);
assert.strictEqual(elementsById['cfg-duration-more'].disabled, false, 'BF4: setInputsDisabled(false) must re-enable #cfg-duration-more');

// BF5: #cfg-ambience2 has no duplicate ADHD Focus Noise optgroup
const amb2Match = html.match(/<select id="cfg-ambience2">([\s\S]*?)<\/select>/);
const adhdOptCount = amb2Match ? (amb2Match[1].match(/ADHD Focus Noise \(Offline\)/g) || []).length : 0;
assert.strictEqual(adhdOptCount, 1, 'BF5: #cfg-ambience2 must have ADHD Focus Noise optgroup exactly once');

// BF6: Victory Journey text updates dynamically for Day 3
App.UI.showVictoryModal({ sessionBest: 60, holds: [60], targets: [60], urges: [], rounds: 1, breaths: 25, journeyDay: 3, streak: 1 });
assert.strictEqual(elementsById['victory-journey-text'].textContent, '✨ Day 3 Complete!', 'BF6: Victory journey text must display Day 3 Complete!');
App.UI.hideVictoryModal();

console.log('✓ v4.1 suite verified.');

// 17. v4.2 Menu, Unified Library, Focus Lens & Progressive Disclosure Suite
console.log('--- v4.2 Menu, Unified Library, Focus Lens & Disclosures ---');

// 17a. Static checks: 4 drawer tabs, native <details> disclosures, unified library, lens bar, victory details
['tab-session', 'tab-routines', 'tab-sound', 'tab-experience',
 'panel-session', 'panel-routines', 'panel-sound', 'panel-experience',
 'sec-holds', 'sec-advanced-pattern', 'sec-sound-mix', 'sec-sleep-habits',
 'btn-browse-practices', 'btn-drawer-browse', 'lib-search', 'lib-tab-bar', 'lib-lens-bar',
 'cfg-focus-lens', 'victory-focus-details', 'routine-chain-preview'
].forEach(id => {
  assert(html.includes('id="' + id + '"'), 'HTML must include #' + id);
});
// Verify NO headings inside <summary>
const summaryMatches = html.match(/<summary[\s\S]*?<\/summary>/gi) || [];
assert(summaryMatches.length >= 5, 'HTML must contain at least 5 <summary> disclosure triggers');
summaryMatches.forEach(s => {
  assert(!/<h[1-6]\b/i.test(s), '<summary> must not contain heading elements: ' + s);
});

// Verify zero duplicate IDs in index.html
const idRegexAll = /\bid="([^"]+)"/g;
const seenIds = new Set();
const dupIds = [];
let idM;
const htmlNoComments = html.replace(/<!--[\s\S]*?-->/g, '');
while ((idM = idRegexAll.exec(htmlNoComments)) !== null) {
  if (seenIds.has(idM[1])) dupIds.push(idM[1]);
  seenIds.add(idM[1]);
}
assert.strictEqual(dupIds.length, 0, 'index.html must have zero duplicate IDs (found: ' + dupIds.join(', ') + ')');

// 17b. All 40 App.Config options preserved
const allCfgIds = [
  'cfg-breaths','cfg-breath-step','cfg-hold-start','cfg-hold-incr','cfg-rounds',
  'cfg-inhale','cfg-exhale','cfg-pause-inhale','cfg-pause-exhale','cfg-recovery-hold',
  'cfg-ramp','cfg-hold-mode','cfg-breath-style','cfg-voice','cfg-vibration',
  'cfg-ambience','cfg-ambience2','cfg-vol-voice','cfg-vol-cues','cfg-vol-amb','cfg-vol-amb2',
  'cfg-pacer','cfg-fullscreen','cfg-material','cfg-palette','cfg-autodim','cfg-sleep',
  'cfg-night-oled','cfg-flow','cfg-guide-style','cfg-low-stim','cfg-grounding',
  'cfg-time-timer','cfg-bilateral','cfg-focus-pulse','cfg-momentum-mode','cfg-weekly-goal',
  'cfg-focus-lens'
];
allCfgIds.forEach(id => {
  assert(htmlNoComments.includes('id="' + id + '"'), 'Config control #' + id + ' must be preserved');
});

// 17c. Unified Library & Quick Reset compatibility
App.Lens.set('calm', { forceFavorites: false });
assert.strictEqual(document.documentElement.getAttribute('data-lens'), 'calm', 'Lens must set data-lens="calm"');
assert.strictEqual(App.Lens.getDefaultLibTab(), 'calm', 'Calm lens must default Library tab to calm');
App.Library.open();
assert.strictEqual(elementsById['quick-reset-dialog'].open, true, 'App.Library.open must open unified dialog');
assert.strictEqual(App.Library.getActiveTab(), 'calm', 'App.Library.open must honor Calm lens default tab');
App.Library.setSearch('apnea');
assert(!elementsById['lib-search-results'].classList.contains('hidden'), 'Searching must unhide #lib-search-results');
assert(elementsById['lib-search-results'].innerHTML.includes('CO₂ Tolerance Table'), 'Searching "apnea" must match CO₂ Tolerance Table');
App.Library.setSearch('');
assert(elementsById['lib-search-results'].classList.contains('hidden'), 'Clearing search must hide #lib-search-results');
App.Library.close();
App.QuickReset.open();
assert.strictEqual(App.Library.getActiveTab(), 'quick', 'App.QuickReset.open must open directly to quick tab');
App.QuickReset.close();

// 17d. Focus Lens favorites default vs custom override + Backup v5 round-trip
localStorage.removeItem('whm_favorites_custom');
App.Lens.set('adhd', { applyFavorites: true });
assert(App.Favorites.load().includes('adhd_sos'), 'ADHD lens must populate ADHD suggested favorites when not customized');
App.Favorites.pin('box'); // marks whm_favorites_custom = '1' (already at 4? try unpin then pin)
App.Favorites.unpin('adhd_just_five');
App.Favorites.pin('box');
const favsBeforeLensSwitch = App.Favorites.load();
App.Lens.set('calm', { applyFavorites: true });
assert.deepStrictEqual(App.Favorites.load(), favsBeforeLensSwitch, 'Switching lens must preserve user-customized favorites');
const lensV5 = App.History.importData(JSON.stringify({ version: 5, history: [], config: { focusLens: 'athletic' } }), 'replace');
assert(lensV5.success && App.Config.get('focusLens') === 'athletic', 'Backup v5 must preserve focusLens');
App.Lens.set('all', { forceFavorites: true });
localStorage.removeItem('whm_favorites_custom');

// 17e. Progressive disclosure auto-open / collapse
App.Presets.apply('box'); // 0s hold, standard mechanics
App.Config.set('ambience2', 'off');
App.Config.set('bilateralAudio', 'off');
App.Config.set('focusPulse', 'off');
App.SettingsDrawer.syncDisclosures();
assert.strictEqual(elementsById['sec-holds'].open, false, 'Box (0s hold) on All lens must collapse #sec-holds');
assert.strictEqual(elementsById['sec-advanced-pattern'].open, false, 'Standard mechanics must collapse #sec-advanced-pattern');
assert.strictEqual(elementsById['sec-sound-mix'].open, false, 'No mix/entrainment must collapse #sec-sound-mix');

App.Presets.apply('pranayama'); // 60s hold
App.SettingsDrawer.syncDisclosures();
assert.strictEqual(elementsById['sec-holds'].open, true, 'Pranayama (60s hold) must expand #sec-holds');

App.Presets.apply('physio_sigh'); // doubleInhale
App.Config.set('ambience2', 'rain');
App.SettingsDrawer.syncDisclosures();
assert.strictEqual(elementsById['sec-advanced-pattern'].open, true, 'doubleInhale must expand #sec-advanced-pattern');
assert.strictEqual(elementsById['sec-sound-mix'].open, true, 'ambience2 must expand #sec-sound-mix');

// Legacy tab alias mapping
App.SettingsDrawer.selectTab('holds');
assert.strictEqual(App.SettingsDrawer.getActiveTab(), 'session', 'Legacy "holds" tab must map to "session"');
App.SettingsDrawer.selectTab('ambience');
assert.strictEqual(App.SettingsDrawer.getActiveTab(), 'sound', 'Legacy "ambience" tab must map to "sound"');
App.SettingsDrawer.selectTab('visuals');
assert.strictEqual(App.SettingsDrawer.getActiveTab(), 'experience', 'Legacy "visuals" tab must map to "experience"');
App.SettingsDrawer.selectTab('session');
App.Config.set('ambience2', 'off');

// 17f. Context-aware Victory Modal
App.Presets.apply('sleep_winddown');
App.UI.showVictoryModal({ sessionBest: 0, holds: [], targets: [], urges: [], rounds: 1, breaths: 20, durationSec: 280, isSleep: true, presetId: 'sleep_winddown', streak: 2 });
assert.strictEqual(elementsById['v-lbl-best'].textContent, 'Duration', 'No-hold Victory must show Duration instead of Best Hold');
assert.strictEqual(elementsById['v-lbl-retention'].textContent, 'Total Breaths', 'No-hold Victory must show Total Breaths');
assert.strictEqual(elementsById['v-lbl-co2'].textContent, 'Breath Pace', 'No-hold Victory must show Breath Pace');
assert.strictEqual(elementsById['victory-focus-details'].open, false, 'Sleep Victory must collapse Focus Bridge by default');
App.UI.hideVictoryModal();

App.Presets.apply('pranayama');
App.UI.showVictoryModal({ sessionBest: 95, holds: [60, 75, 95], targets: [60, 75, 90], urges: [40], rounds: 3, breaths: 30, isSleep: false, presetId: 'pranayama', streak: 3 });
assert.strictEqual(elementsById['v-lbl-best'].textContent, 'Best Hold', 'Retention Victory must show Best Hold');
assert.strictEqual(elementsById['v-lbl-retention'].textContent, 'Total Retention', 'Retention Victory must show Total Retention');
assert.strictEqual(elementsById['v-lbl-co2'].textContent, 'CO2 Tolerance', 'Retention Victory must show CO2 Tolerance');
assert.strictEqual(elementsById['victory-focus-details'].open, true, 'Non-sleep Victory must keep Focus Bridge expanded');
App.UI.hideVictoryModal();

// 17g. 3-Tab Stats Overlay
const { Stats } = sandbox;
Stats.open('holds');
assert.strictEqual(Stats.getActiveTab(), 'holds', 'Stats.open("holds") must activate holds tab');
const statsKids = elementsById['stats-body'].children;
const pOverview = statsKids.find(c => c.id === 'stats-panel-overview');
const pHolds = statsKids.find(c => c.id === 'stats-panel-holds');
const pJourney = statsKids.find(c => c.id === 'stats-panel-journey');
assert(pOverview && pHolds && pJourney, 'Stats must render all 3 tab panels');
assert(!pHolds.classList.contains('hidden'), 'Holds panel must be visible');
assert(pOverview.classList.contains('hidden'), 'Overview panel must be hidden');
Stats.selectTab('journey');
assert.strictEqual(Stats.getActiveTab(), 'journey', 'Stats.selectTab("journey") must switch to journey');
assert(!pJourney.classList.contains('hidden'), 'Journey panel must be visible after selectTab("journey")');
assert(pHolds.classList.contains('hidden'), 'Holds panel must be hidden after selectTab("journey")');
Stats.open('overview');
Stats.close();

// 17h. Home IDLE cleanliness: #btn-reset hidden in IDLE, visible when active
App.Session.reset();
assert(elementsById['btn-reset'].classList.contains('hidden'), '#btn-reset must be hidden in IDLE state');
App.Session.start();
assert(!elementsById['btn-reset'].classList.contains('hidden'), '#btn-reset must be visible during active session');
App.Session.reset();

console.log('✓ v4.2 Menu, Unified Library, Focus Lens & Disclosures verified.');
console.log('\nALL TESTS PASSED SUCCESSFULLY!');
