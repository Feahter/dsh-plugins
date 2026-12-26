// Offline harness for the avatar component: no browser, no network, no clock.
//
//   node test/avatar-harness.mjs
//
// The fake document is intentionally tiny: createElement/createElementNS,
// attributes, a child list, textContent and click listeners. That is the whole
// surface avatar.js is allowed to touch.

import assert from 'node:assert/strict';
import { CUSTOM_CHARACTER_ID, VOICE_OPTIONS, mouthPathFor, renderCharacter, resolveCharacter } from '../src/client/characters.js';
import { BUTTON_COLOR_PRESETS } from '../src/client/appearance.js';

// ------------------------------------------------------------------ DOM fakes

class FakeElement {
  constructor(doc, tagName, namespaceURI) {
    this.ownerDocument = doc;
    this.tagName = String(tagName);
    this.namespaceURI = namespaceURI || null;
    this.children = [];
    this.parentNode = null;
    this.attributes = Object.create(null);
    this.style = Object.create(null);
    this.style.setProperty = function setProperty(name, value) { this[name] = String(value); };
    this.style.getPropertyValue = function getPropertyValue(name) { return this[name] || ''; };
    this.textContent = '';
    this.listeners = new Map();
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  getAttribute(name) {
    return Object.prototype.hasOwnProperty.call(this.attributes, name)
      ? this.attributes[name]
      : null;
  }

  hasAttribute(name) {
    return Object.prototype.hasOwnProperty.call(this.attributes, name);
  }

  removeAttribute(name) {
    delete this.attributes[name];
  }

  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    this.children.push(child);
    child.parentNode = this;
    return child;
  }

  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index >= 0) this.children.splice(index, 1);
    child.parentNode = null;
    return child;
  }

  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }

  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(handler);
  }

  removeEventListener(type, handler) {
    const set = this.listeners.get(type);
    if (set) set.delete(handler);
  }

  click() {
    const set = this.listeners.get('click');
    if (!set) return;
    for (const handler of Array.from(set)) handler({ type: 'click', target: this });
  }

  // Placement maths only needs a box; derive it from the inline style the panel
  // sets while dragging, and report 0x0 before anything has been placed.
  getBoundingClientRect() {
    const left = Number.parseFloat(this.style.left);
    const top = Number.parseFloat(this.style.top);
    if (Number.isFinite(left) && Number.isFinite(top)) {
      return { left, top, width: 320, height: 260, right: left + 320, bottom: top + 260 };
    }
    return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
  }
}

function makeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
    get size() { return map.size; },
  };
}

class FakeDocument {
  constructor() {
    this.head = new FakeElement(this, 'head');
    this.body = new FakeElement(this, 'body');
    this.listeners = new Map();
    this.defaultView = { innerWidth: 1280, innerHeight: 800, localStorage: makeStorage(), listeners: new Map() };
    this.defaultView.addEventListener = function (type, handler) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(handler);
    };
    this.defaultView.removeEventListener = function (type, handler) {
      const set = this.listeners.get(type);
      if (set) set.delete(handler);
    };
  }

  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(handler);
  }

  removeEventListener(type, handler) {
    const set = this.listeners.get(type);
    if (set) set.delete(handler);
  }

  // Doc-level pointer traffic, the way the panel subscribes while dragging.
  dispatch(type, event) {
    const set = this.listeners.get(type);
    if (!set) return 0;
    const payload = Object.assign({ type, target: null }, event || {});
    for (const handler of Array.from(set)) handler(payload);
    return set.size;
  }

  createElement(tagName) {
    return new FakeElement(this, tagName);
  }

  createElementNS(namespaceURI, tagName) {
    return new FakeElement(this, tagName, namespaceURI);
  }
}

function walk(node, visit) {
  visit(node);
  for (const child of node.children) walk(child, visit);
}

function findByClass(root, className) {
  let found = null;
  walk(root, (node) => {
    if (found) return;
    const value = node.getAttribute ? node.getAttribute('class') : null;
    if (value && value.split(/\s+/).includes(className)) found = node;
  });
  return found;
}

function findById(root, id) {
  let found = null;
  walk(root, (node) => {
    if (found) return;
    const value = node.getAttribute ? node.getAttribute('id') : null;
    if (value === id) found = node;
  });
  return found;
}

function countNodes(node) {
  let total = 1;
  for (const child of node.children) total += countNodes(child);
  return total;
}

// ---------------------------------------------------------------------- test

const results = [];

function check(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
    console.log('ok   ' + name);
  } catch (error) {
    results.push({ name, ok: false, error });
    console.log('FAIL ' + name);
    console.log('     ' + (error && error.message ? error.message : String(error)));
  }
}

const doc = new FakeDocument();
globalThis.document = doc;

const { createAvatar, __test } = await import('../src/client/avatar.js');

assert.equal(typeof createAvatar, 'function', 'createAvatar must be exported');

const actions = [];
const mount = doc.createElement('div');
doc.body.appendChild(mount);
const avatar = createAvatar({ mount, onAction: (name) => actions.push(name) });
const root = avatar.root;

check('createAvatar mounts one root panel under mount', () => {
  assert.equal(mount.children.length, 1);
  assert.equal(root.getAttribute('data-state'), 'idle');
  assert.equal(root.getAttribute('data-vc-avatar'), '');
  assert.ok(findByClass(root, 'vc-panel'), 'panel missing');
  assert.ok(findByClass(root, 'vc-bubble'), 'bubble missing');
  assert.ok(findByClass(root, 'vc-partial'), 'partial line missing');
  assert.ok(findByClass(root, 'vc-fish-img'), 'avatar image missing');
});

check('setState writes data-state for all five states', () => {
  for (const state of ['listening', 'thinking', 'speaking', 'error', 'idle']) {
    avatar.setState(state);
    assert.equal(root.getAttribute('data-state'), state);
  }
});

check('setSubtitle writes text with the assistant role by default', () => {
  avatar.setSubtitle('你好呀，我是大肥鱼。');
  const bubble = findByClass(root, 'vc-bubble');
  assert.equal(bubble.textContent, '你好呀，我是大肥鱼。');
  assert.equal(bubble.getAttribute('data-role'), 'assistant');
});

check('setSubtitle marks user role and keeps exactly-60 chars intact', () => {
  const bubble = findByClass(root, 'vc-bubble');
  const sixty = '字'.repeat(60);
  avatar.setSubtitle(sixty, { role: 'user' });
  assert.equal(bubble.getAttribute('data-role'), 'user');
  assert.equal(bubble.textContent, sixty);
  assert.equal(bubble.textContent.length, 60);
});

check('setSubtitle truncates >60 chars and appends an ellipsis', () => {
  const bubble = findByClass(root, 'vc-bubble');
  const long = '一'.repeat(70);
  avatar.setSubtitle(long, { role: 'user' });
  assert.equal(bubble.textContent.length, 61);
  assert.ok(bubble.textContent.endsWith('…'));
  assert.equal(bubble.textContent, long.slice(0, 60) + '…');
});

check('setPartial writes the live transcription line and toggles visibility', () => {
  const partial = findByClass(root, 'vc-partial');
  avatar.setPartial('嗯…我在听你说');
  assert.equal(partial.textContent, '嗯…我在听你说');
  assert.equal(partial.getAttribute('data-visible'), '1');
  avatar.setPartial('');
  assert.equal(partial.getAttribute('data-visible'), null);
});

check('setLevel drives the stage level without a built-in mouth', () => {
  assert.equal(findById(root, 'mouth'), null, 'image avatars have no mouth path');
  avatar.setState('listening');
  avatar.setLevel(0.42);
  assert.equal(root.getAttribute('data-level'), '0.42');
  assert.equal(root.style.getPropertyValue('--vc-level'), '0.42');
  avatar.setLevel(Number.NaN);
  assert.equal(root.getAttribute('data-level'), '0');
  assert.equal(root.style.getPropertyValue('--vc-level'), '0');
  avatar.setState('idle');
});

check('setTaskBadge drives the working indicator state', () => {
  avatar.setTaskBadge(2);
  assert.equal(root.getAttribute('data-working'), '1');
  avatar.setTaskBadge(0);
  assert.equal(root.getAttribute('data-working'), '0');
});

check('done receipt lands and clears on the next receipt state', () => {
  avatar.setReceipt({ sessionId: 's1', title: '测试任务' });
  avatar.setReceiptState('done');
  assert.equal(root.getAttribute('data-landed'), '1');
  avatar.setReceiptState('failed');
  assert.equal(root.getAttribute('data-landed'), null);
});

check('buttons call onAction with start / end', () => {
  findByClass(root, 'vc-start').click();
  findByClass(root, 'vc-end').click();
  assert.deepEqual(actions, ['start', 'end']);
});

check('microphone consent line is visible before the first prompt', () => {
  const note = findByClass(root, 'vc-mic-note');
  assert.ok(note, 'mic note missing');
  assert.ok(note.textContent.includes('不出机器'), note.textContent);
  assert.ok(note.textContent.includes('stays on this device'), note.textContent);
});

check('hotkey fallback shows the in-app hold button', () => {
  const row = findByClass(root, 'vc-hold-row');
  assert.equal(row.getAttribute('data-visible'), '0', 'hidden while the hotkey works');
  avatar.setHoldFallback(true);
  assert.equal(row.getAttribute('data-visible'), '1');
  const hold = findByClass(root, 'vc-hold');
  hold.listeners.get('pointerdown').forEach((fn) => fn({ preventDefault() {} }));
  hold.listeners.get('pointerup').forEach((fn) => fn({ preventDefault() {} }));
  assert.deepEqual(actions.slice(-2), ['hold-start', 'hold-end']);
  avatar.setHoldFallback(false);
  assert.equal(row.getAttribute('data-visible'), '0');
});

check('notice renders and clears the permission recovery copy', () => {
  avatar.setNotice('麦克风权限被拒绝\n去系统设置开启 / allow in System Settings', 'error');
  const notice = findByClass(root, 'vc-notice');
  assert.equal(notice.getAttribute('data-visible'), '1');
  assert.equal(notice.getAttribute('data-level'), 'error');
  assert.ok(notice.textContent.includes('系统设置'));
  avatar.setNotice('');
  assert.equal(notice.getAttribute('data-visible'), '0');
});

check('dragging the head moves the panel and remembers the spot', () => {
  const head = findByClass(root, 'vc-head');
  const before = root.style.left;
  head.listeners.get('pointerdown').forEach((fn) => fn({ type: 'pointerdown', target: head, clientX: 100, clientY: 100, preventDefault() {} }));
  doc.dispatch('pointermove', { clientX: 160, clientY: 140 });
  doc.dispatch('pointerup', {});

  // Default corner is 1280-18-320 = 942, 800-18-260 = 522; +60/+40 from the drag.
  assert.equal(root.style.left, '1002px', 'left after drag, was ' + before);
  assert.equal(root.style.top, '562px', 'top after drag');
  assert.equal(root.style.right, 'auto', 'right must be released once absolute');
  assert.equal(root.getAttribute('data-dragging'), null, 'dragging flag must clear');
  const saved = JSON.parse(doc.defaultView.localStorage.getItem('dsh.voice-companion.pos'));
  assert.deepEqual(saved, { left: 1002, top: 562 });
  assert.equal(doc.listeners.get('pointermove').size, 0, 'doc listeners must unbind on drop');
});

check('pressing a chip does not start a drag', () => {
  const left = root.style.left;
  const chip = findByClass(root, 'vc-chip');
  findByClass(root, 'vc-head').listeners.get('pointerdown').forEach((fn) => fn({ type: 'pointerdown', target: chip, clientX: 10, clientY: 10, preventDefault() {} }));
  doc.dispatch('pointermove', { clientX: 300, clientY: 300 });
  doc.dispatch('pointerup', {});
  assert.equal(root.style.left, left, 'chip press must not move the panel');
});

check('the fold button collapses to a pill and a tap opens it again', () => {
  const min = findByClass(root, 'vc-min');
  min.click();
  assert.equal(root.getAttribute('data-collapsed'), '1');
  assert.equal(min.textContent, '\uff0b');
  assert.equal(min.getAttribute('aria-expanded'), 'false');
  assert.equal(doc.defaultView.localStorage.getItem('dsh.voice-companion.collapsed'), '1');

  const head = findByClass(root, 'vc-head');
  head.listeners.get('pointerdown').forEach((fn) => fn({ type: 'pointerdown', target: head, clientX: 40, clientY: 40, preventDefault() {} }));
  doc.dispatch('pointerup', {});
  assert.equal(root.getAttribute('data-collapsed'), null, 'a tap on the pill must expand');
  assert.equal(min.getAttribute('aria-expanded'), 'true');
});

check('a second panel restores the saved spot and the folded flag', () => {
  doc.defaultView.localStorage.setItem('dsh.voice-companion.pos', JSON.stringify({ left: 240, top: 180 }));
  doc.defaultView.localStorage.setItem('dsh.voice-companion.collapsed', '1');
  const mount2 = doc.createElement('div');
  doc.body.appendChild(mount2);
  const second = createAvatar({ mount: mount2 });
  assert.equal(second.root.style.left, '240px');
  assert.equal(second.root.style.top, '180px');
  assert.equal(second.collapsed, true);
  assert.equal(second.toggleCollapsed(), false, 'toggle must unfold');
  assert.deepEqual(second.position, { left: 240, top: 180 });
  second.dispose();
  assert.equal(mount2.children.length, 0);
});

check('idle schedules a blink timer and dispose drains every timer', () => {
  avatar.setState('idle');
  assert.ok(__test.pendingTimers() >= 1, 'idle must schedule the blink timer');
  assert.equal(countNodes(root) > 20, true, 'fish nodes must exist');

  avatar.dispose();
  assert.equal(__test.pendingTimers(), 0, 'dispose must clear timers');
  assert.equal(mount.children.length, 0, 'dispose must remove the root node');
  assert.equal(root.parentNode, null);
});

check('dispose is idempotent and later calls are no-ops', () => {
  avatar.dispose();
  avatar.setState('speaking');
  avatar.setLevel(1);
  avatar.setSubtitle('x');
  assert.equal(mount.children.length, 0);
  assert.equal(__test.pendingTimers(), 0);
});

check('custom and builtin character art are imgs without a mouth', () => {
  const custom = renderCharacter(doc, CUSTOM_CHARACTER_ID, { name: '阿猫', src: 'data:image/png;base64,AA' });
  // The fake DOM keeps the tag as written; a browser reports HTML elements in caps.
  assert.equal(String(custom.svg.tagName).toUpperCase(), 'IMG');
  assert.equal(custom.svg.getAttribute('class'), 'vc-fish-img');
  assert.equal(custom.mouth, null);
  assert.equal(custom.mouthPath, null);
  assert.equal(custom.name, '阿猫');
  assert.equal(custom.labels.idle, '待命中');

  const rejected = renderCharacter(doc, CUSTOM_CHARACTER_ID, { name: 'x', src: 'javascript:alert(1)' });
  assert.equal(rejected.id, 'whale', 'a non-data URL must fall back to the builtin');

  const whale = renderCharacter(doc, 'whale');
  assert.equal(String(whale.svg.tagName).toUpperCase(), 'IMG');
  assert.match(whale.svg.getAttribute('src'), /^data:image\/webp;base64,/);
  assert.equal(whale.mouth, null);
  assert.equal(whale.mouthPath, null);
});

check('all three picker characters render inline three-view portraits without a mouth', () => {
  for (const [id, name, idle] of [
    ['whale', '大肥鱼', '大肥鱼待命中'],
    ['chibi', '小肥鱼', '小肥鱼待命中'],
    ['navigator', '领航员', '领航员待命中'],
  ]) {
    const art = renderCharacter(doc, id);
    assert.equal(String(art.svg.tagName).toUpperCase(), 'IMG');
    assert.match(art.svg.getAttribute('src'), /^data:image\/webp;base64,/);
    assert.equal(art.name, name);
    assert.equal(art.mouth, null);
    assert.equal(art.mouthPath, null);
    assert.equal(mouthPathFor(id, 0.5), '');
    assert.equal(resolveCharacter(id).labels.idle, idle);
  }
});

check('a persisted custom face mounts, animates and switches back', () => {
  doc.defaultView.localStorage.setItem('dsh.voice-companion.face', JSON.stringify({ name: '阿猫', src: 'data:image/png;base64,AA' }));
  doc.defaultView.localStorage.setItem('dsh.voice-companion.character', 'custom');
  const mount3 = doc.createElement('div');
  doc.body.appendChild(mount3);
  const seen = [];
  const third = createAvatar({ mount: mount3, character: 'custom', onAction: (name, value) => seen.push([name, value]) });
  const root3 = third.root;

  assert.equal(root3.getAttribute('data-character'), 'custom');
  assert.equal(third.getCharacter(), 'custom');
  assert.equal(third.character, 'custom');
  const img = findByClass(root3, 'vc-fish-img');
  assert.ok(img, 'custom face must render an img');
  assert.equal(img.getAttribute('src'), 'data:image/png;base64,AA');

  const chips = [];
  walk(root3, (node) => {
    if (node.getAttribute && node.getAttribute('data-character')) chips.push(node);
  });
  assert.ok(chips.some((chip) => chip.getAttribute('data-character') === 'custom'), 'custom chip missing');
  assert.ok(findByClass(root3, 'vc-add'), 'add chip missing');

  // No mouth to drive, but every state and level must still be a safe no-op.
  for (const state of ['listening', 'thinking', 'speaking', 'error', 'idle']) third.setState(state);
  third.setLevel(0.9);
  assert.equal(root3.getAttribute('data-state'), 'idle');

  third.setCharacter('whale');
  assert.equal(root3.getAttribute('data-character'), 'whale');
  const whaleImg = findByClass(root3, 'vc-fish-img');
  assert.ok(whaleImg, 'builtin whale must render an img');
  assert.match(whaleImg.getAttribute('src'), /^data:image\/webp;base64,/);
  assert.equal(findById(root3, 'mouth'), null, 'builtin image avatars have no mouth');

  // A non-image is rejected before FileReader is touched.
  const input = findByClass(root3, 'vc-file');
  assert.ok(input, 'hidden file input missing');
  input.files = [{ type: 'application/pdf', name: 'x.pdf' }];
  input.listeners.get('change').forEach((fn) => fn({ type: 'change', target: input }));
  assert.equal(findByClass(root3, 'vc-bubble').textContent, '请选择图片文件');
  assert.ok(seen.some(([name, value]) => name === 'face' && value.action === 'error'));

  // No FileReader (privacy mode / stub): a friendly message, never a throw.
  const savedReader = globalThis.FileReader;
  globalThis.FileReader = undefined;
  try {
    input.files = [{ type: 'image/png', name: 'x.png' }];
    input.listeners.get('change').forEach((fn) => fn({ type: 'change', target: input }));
  } finally {
    globalThis.FileReader = savedReader;
  }
  assert.equal(findByClass(root3, 'vc-bubble').textContent, '当前环境不支持读取图片');
  assert.equal(root3.getAttribute('data-character'), 'whale', 'a failed upload must not swap the stage');

  third.dispose();
  assert.equal(findByClass(root3, 'vc-file'), null, 'dispose must drop the file input');
  assert.equal(mount3.children.length, 0);
});

check('an upload is shrunk to 512px, encoded as webp and persisted', () => {
  doc.defaultView.localStorage.removeItem('dsh.voice-companion.face');
  const mount4 = doc.createElement('div');
  doc.body.appendChild(mount4);
  const seen = [];
  const fourth = createAvatar({ mount: mount4, onAction: (name, value) => seen.push([name, value]) });
  const input = findByClass(fourth.root, 'vc-file');
  assert.ok(input, 'hidden file input missing');

  let drawn = null;
  const createElement = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = createElement(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      el.getContext = () => ({ drawImage: (_img, _x, _y, w, h) => { drawn = { w, h }; } });
      el.toDataURL = (type) => 'data:' + type + ';base64,SCALED';
    }
    return el;
  };
  doc.defaultView.FileReader = class {
    readAsDataURL() { this.result = 'data:image/png;base64,ORIGINAL'; this.onload(); }
  };
  doc.defaultView.Image = class {
    set src(value) { this._src = value; this.naturalWidth = 1000; this.naturalHeight = 600; this.onload(); }
    get src() { return this._src; }
  };
  try {
    input.files = [{ type: 'image/png', name: 'me.png' }];
    input.listeners.get('change').forEach((fn) => fn({ type: 'change', target: input }));
  } finally {
    doc.createElement = createElement;
    delete doc.defaultView.FileReader;
    delete doc.defaultView.Image;
  }

  assert.deepEqual(drawn, { w: 512, h: 307 }, 'the longest edge must shrink to 512');
  const stored = JSON.parse(doc.defaultView.localStorage.getItem('dsh.voice-companion.face'));
  assert.equal(stored.src, 'data:image/webp;base64,SCALED');
  assert.equal(stored.name, '我的形象');
  assert.equal(fourth.getCharacter(), 'custom');
  assert.equal(findByClass(fourth.root, 'vc-fish-img').getAttribute('src'), 'data:image/webp;base64,SCALED');
  assert.ok(seen.some(([name, value]) => name === 'face' && value.action === 'select'));
  fourth.dispose();
  assert.equal(mount4.children.length, 0);
});

function collectByClass(root, className) {
  const found = [];
  walk(root, (node) => {
    const value = node.getAttribute ? node.getAttribute('class') : null;
    if (value && value.split(/\s+/).includes(className)) found.push(node);
  });
  return found;
}

function fire(node, type, event) {
  const set = node && node.listeners ? node.listeners.get(type) : null;
  if (!set) return 0;
  const payload = Object.assign({ type, target: node }, event || {});
  for (const handler of Array.from(set)) handler(payload);
  return set.size;
}

function sheetOf(node) {
  return findByClass(node, 'vc-sheet');
}

function slotsOf(node) {
  const selects = {};
  for (const select of collectByClass(node, 'vc-slot')) {
    selects[select.getAttribute('data-slot')] = select;
  }
  return selects;
}

check('the settings drawer starts closed and opens from the gear', () => {
  doc.defaultView.localStorage.removeItem('dsh.voice-companion.voice');
  const mount5 = doc.createElement('div');
  doc.body.appendChild(mount5);
  const fifth = createAvatar({ mount: mount5, onAction: () => {} });
  const box = sheetOf(fifth.root);
  assert.ok(box, 'settings sheet missing');
  assert.equal(box.getAttribute('role'), 'dialog');
  assert.equal(box.getAttribute('data-open'), '0');
  assert.equal(box.getAttribute('aria-hidden'), 'true');
  const gear = findByClass(fifth.root, 'vc-gear');
  assert.ok(gear, 'gear button missing');
  assert.equal(gear.getAttribute('aria-expanded'), 'false');

  const selects = slotsOf(fifth.root);
  assert.deepEqual(Object.keys(selects), ['base', 'bright', 'soft']);
  for (const slot of Object.keys(selects)) {
    const options = selects[slot].children.map((option) => option.getAttribute('value'));
    assert.deepEqual(options, VOICE_OPTIONS.map((voice) => voice.id), slot + ' must offer the whole voice catalog');
  }

  assert.equal(fifth.root.getAttribute('data-state'), 'idle');
  assert.equal(findByClass(fifth.root, 'vc-remove-face').hasAttribute('hidden'), true,
    'no custom face means no remove button');
  gear.click();
  assert.equal(fifth.root.getAttribute('data-state'), 'idle', 'opening the drawer must not touch the call state');
  assert.equal(box.getAttribute('data-open'), '1');
  assert.equal(box.getAttribute('aria-hidden'), 'false');
  assert.equal(gear.getAttribute('aria-expanded'), 'true');

  const speed = findByClass(fifth.root, 'vc-speed');
  assert.equal(speed.getAttribute('min'), '0.75');
  assert.equal(speed.getAttribute('max'), '1.35');
  assert.equal(findByClass(fifth.root, 'vc-speed-value').textContent, '×1.00');

  fifth.dispose();
  assert.equal(mount5.children.length, 0);
});

check('slots default to the character voice and save reports a normalized profile', () => {
  const store = doc.defaultView.localStorage;
  store.removeItem('dsh.voice-companion.voice');
  globalThis.window = doc.defaultView;
  const mount6 = doc.createElement('div');
  doc.body.appendChild(mount6);
  const calls = [];
  const sixth = createAvatar({ mount: mount6, onAction: (name, value) => calls.push([name, value]) });
  findByClass(sixth.root, 'vc-gear').click();

  const selects = slotsOf(sixth.root);
  assert.equal(selects.base.value, 'tide', 'whale speaks softly by default');
  assert.equal(selects.bright.value, 'stella');
  assert.equal(selects.soft.value, 'tide');

  selects.base.value = 'stella';
  const speed = findByClass(sixth.root, 'vc-speed');
  speed.value = '1.2';
  fire(speed, 'input');
  assert.equal(findByClass(sixth.root, 'vc-speed-value').textContent, '×1.20');

  findByClass(sixth.root, 'vc-save').click();
  const saved = calls.filter(([name]) => name === 'voice').pop();
  assert.ok(saved, 'save must emit a voice action');
  assert.equal(saved[1].profile.map.base, 'stella');
  assert.equal(saved[1].profile.map.bright, 'stella');
  assert.equal(saved[1].profile.map.soft, 'tide');
  assert.equal(saved[1].profile.speed, 1.2);
  const stored = JSON.parse(store.getItem('dsh.voice-companion.voice'));
  assert.equal(stored.map.base, 'stella');
  assert.equal(stored.speed, 1.2);
  assert.equal(findByClass(sixth.root, 'vc-save').textContent, '已保存');

  sixth.dispose();
  assert.equal(mount6.children.length, 0);
});

check('reopening the drawer restores the stored slots and speed', () => {
  globalThis.window = doc.defaultView;
  const mount7 = doc.createElement('div');
  doc.body.appendChild(mount7);
  const seventh = createAvatar({ mount: mount7, onAction: () => {} });
  const gear = findByClass(seventh.root, 'vc-gear');
  gear.click();

  const selects = slotsOf(seventh.root);
  assert.equal(selects.base.value, 'stella');
  assert.equal(selects.soft.value, 'tide');
  const speed = findByClass(seventh.root, 'vc-speed');
  assert.equal(speed.value, '1.2');
  assert.equal(findByClass(seventh.root, 'vc-speed-value').textContent, '×1.20');

  // A builtin character cannot be renamed: the field stays read-only.
  const name = findByClass(seventh.root, 'vc-name');
  assert.equal(name.hasAttribute('readonly'), true);
  assert.equal(name.value, resolveCharacter('whale').name);

  findByClass(seventh.root, 'vc-sheet-close').click();
  assert.equal(sheetOf(seventh.root).getAttribute('data-open'), '0');
  assert.equal(gear.getAttribute('aria-expanded'), 'false');

  gear.click();
  assert.equal(slotsOf(seventh.root).base.value, 'stella');
  assert.equal(findByClass(seventh.root, 'vc-speed').value, '1.2');

  seventh.dispose();
  assert.equal(mount7.children.length, 0);
});

check('preview and reset emit the expected voice payloads', () => {
  globalThis.window = doc.defaultView;
  const store = doc.defaultView.localStorage;
  const mount8 = doc.createElement('div');
  doc.body.appendChild(mount8);
  const calls = [];
  const eighth = createAvatar({ mount: mount8, onAction: (name, value) => calls.push([name, value]) });
  findByClass(eighth.root, 'vc-gear').click();

  const selects = slotsOf(eighth.root);
  selects.base.value = 'tide';
  findByClass(eighth.root, 'vc-preview').click();
  const preview = calls.filter(([name]) => name === 'preview').pop();
  assert.ok(preview, 'preview must emit an action');
  assert.equal(preview[1].voiceId, 'tide', 'preview must read the current slot');

  // Save something non-default first so reset has work to do.
  selects.base.value = 'stella';
  findByClass(eighth.root, 'vc-save').click();
  findByClass(eighth.root, 'vc-reset').click();
  const reset = calls.filter(([name]) => name === 'voice').pop();
  const defaultProfile = { activeId: 'default', map: {}, speed: 1, pitch: 0, presets: [] };
  assert.deepEqual(reset[1].profile, defaultProfile);
  assert.deepEqual(JSON.parse(store.getItem('dsh.voice-companion.voice')), defaultProfile);
  assert.equal(slotsOf(eighth.root).base.value, 'tide', 'reset must fall back to the character default');
  assert.equal(findByClass(eighth.root, 'vc-speed').value, '1');
  assert.equal(findByClass(eighth.root, 'vc-speed-value').textContent, '×1.00');

  eighth.dispose();
  assert.equal(mount8.children.length, 0);
});

check('Escape closes the drawer', () => {
  const mount9 = doc.createElement('div');
  doc.body.appendChild(mount9);
  const ninth = createAvatar({ mount: mount9, onAction: () => {} });
  findByClass(ninth.root, 'vc-gear').click();
  assert.equal(sheetOf(ninth.root).getAttribute('data-open'), '1');

  doc.dispatch('keydown', { key: 'Escape' });
  assert.equal(sheetOf(ninth.root).getAttribute('data-open'), '0');
  assert.equal(findByClass(ninth.root, 'vc-gear').getAttribute('aria-expanded'), 'false');

  // Closed drawers ignore further Escape presses without throwing.
  doc.dispatch('keydown', { key: 'Escape' });
  assert.equal(sheetOf(ninth.root).getAttribute('aria-hidden'), 'true');

  // The backdrop is the mouse path out of the drawer.
  findByClass(ninth.root, 'vc-gear').click();
  assert.equal(sheetOf(ninth.root).getAttribute('data-open'), '1');
  fire(findByClass(ninth.root, 'vc-sheet-backdrop'), 'click', { type: 'click' });
  assert.equal(sheetOf(ninth.root).getAttribute('data-open'), '0');
  assert.equal(findByClass(ninth.root, 'vc-gear').getAttribute('aria-expanded'), 'false');

  ninth.dispose();
  assert.equal(mount9.children.length, 0);
});

check('a custom face can be renamed and removed from the drawer', () => {
  const store = doc.defaultView.localStorage;
  store.setItem('dsh.voice-companion.character', CUSTOM_CHARACTER_ID);
  store.setItem('dsh.voice-companion.face', JSON.stringify({
    name: '我的形象',
    src: 'data:image/webp;base64,FACE',
  }));
  globalThis.window = doc.defaultView;
  const mount10 = doc.createElement('div');
  doc.body.appendChild(mount10);
  const calls = [];
  const tenth = createAvatar({ mount: mount10, character: CUSTOM_CHARACTER_ID, onAction: (name, value) => calls.push([name, value]) });
  assert.equal(tenth.getCharacter(), CUSTOM_CHARACTER_ID, 'the persisted face must mount');

  findByClass(tenth.root, 'vc-gear').click();
  const name = findByClass(tenth.root, 'vc-name');
  assert.equal(name.value, '我的形象');
  assert.equal(name.hasAttribute('readonly'), false, 'a custom face name is editable');

  name.value = '小鲸';
  fire(name, 'keydown', { key: 'Enter' });
  const renamed = JSON.parse(store.getItem('dsh.voice-companion.face'));
  assert.equal(renamed.name, '小鲸');
  assert.equal(renamed.src, 'data:image/webp;base64,FACE');
  const chip = collectByClass(tenth.root, 'vc-chip').find((node) => node.getAttribute('aria-label') === '小鲸');
  assert.ok(chip, 'the face chip must follow the new name');
  assert.equal(chip.textContent, '小鲸', 'the picker shows the full custom name');
  assert.equal(tenth.root.getAttribute('aria-label'), '小鲸语音管家');

  // Saving voices must never touch the custom face record.
  findByClass(tenth.root, 'vc-save').click();
  assert.equal(JSON.parse(store.getItem('dsh.voice-companion.face')).name, '小鲸');
  assert.equal(JSON.parse(store.getItem('dsh.voice-companion.face')).src, 'data:image/webp;base64,FACE');
  assert.equal(tenth.getCharacter(), CUSTOM_CHARACTER_ID);

  findByClass(tenth.root, 'vc-remove-face').click();
  assert.equal(tenth.getCharacter(), 'whale', 'removing the face falls back to the first character');
  assert.equal(store.getItem('dsh.voice-companion.face'), null);
  assert.ok(calls.some(([action, value]) => action === 'character' && value === 'whale'));
  assert.equal(findByClass(tenth.root, 'vc-name').hasAttribute('readonly'), true);

  tenth.dispose();
  assert.equal(mount10.children.length, 0);
  assert.equal(__test.pendingTimers(), 0, 'dispose must drain the drawer timers too');
  delete globalThis.window;
});

check('multiple named voice presets save, switch in one click and survive a restart', () => {
  const store = doc.defaultView.localStorage;
  store.removeItem('dsh.voice-companion.voice');
  globalThis.window = doc.defaultView;
  const mount11 = doc.createElement('div');
  doc.body.appendChild(mount11);
  const calls = [];
  const eleventh = createAvatar({ mount: mount11, onAction: (name, value) => calls.push([name, value]) });
  const gear = findByClass(eleventh.root, 'vc-gear');
  gear.click(); // step 1: open the drawer

  const selects = slotsOf(eleventh.root);
  selects.base.value = 'gentle';
  selects.bright.value = 'youth';
  selects.soft.value = 'magnetic';
  const speed = findByClass(eleventh.root, 'vc-speed');
  speed.value = '0.95';
  fire(speed, 'input');
  const pitch = findByClass(eleventh.root, 'vc-pitch');
  assert.equal(pitch.getAttribute('min'), '-6');
  assert.equal(pitch.getAttribute('max'), '6');
  pitch.value = '-2.5';
  fire(pitch, 'input');
  assert.equal(findByClass(eleventh.root, 'vc-pitch-value').textContent, '-2.5 半音');
  assert.deepEqual(collectByClass(eleventh.root, 'vc-preset-chip').map((chip) => chip.textContent), ['默认声音']);

  const nameInput = findByClass(eleventh.root, 'vc-voice-name');
  nameInput.value = '温柔睡前';
  findByClass(eleventh.root, 'vc-preview').click();
  const preview = calls.filter(([name]) => name === 'preview').pop();
  assert.equal(preview[1].voiceId, 'gentle');
  assert.equal(preview[1].rate, 0.95);
  assert.equal(preview[1].pitch, -2.5, 'preview auditions the unsaved draft');
  findByClass(eleventh.root, 'vc-preset-save').click(); // step 2/3: name + save
  let profile = calls.filter(([name]) => name === 'voice').pop()[1].profile;
  assert.equal(profile.presets.length, 1);
  assert.equal(profile.activeId, 'preset-1');
  assert.deepEqual(profile.map, { base: 'gentle', bright: 'youth', soft: 'magnetic' });
  assert.equal(profile.speed, 0.95);
  assert.equal(profile.pitch, -2.5);
  assert.equal(profile.presets[0].name, '温柔睡前');
  assert.equal(findByClass(eleventh.root, 'vc-save').textContent, '保存修改');

  // Second preset with a different sound; both stay in the list.
  nameInput.value = '活力播报';
  selects.base.value = 'stella';
  selects.bright.value = 'steady';
  selects.soft.value = 'tide';
  speed.value = '1.2';
  fire(speed, 'input');
  pitch.value = '3';
  fire(pitch, 'input');
  findByClass(eleventh.root, 'vc-preset-save').click();
  profile = calls.filter(([name]) => name === 'voice').pop()[1].profile;
  assert.equal(profile.presets.length, 2);
  assert.deepEqual(profile.presets.map((preset) => preset.name), ['温柔睡前', '活力播报']);
  assert.equal(profile.activeId, 'preset-2');

  // One click on the first chip switches immediately and updates the form.
  const chips = collectByClass(eleventh.root, 'vc-preset-chip');
  assert.equal(chips.length, 3, 'default + two saved presets');
  const firstChip = chips.find((chip) => chip.getAttribute('data-preset-id') === 'preset-1');
  const beforeSwitch = calls.filter(([name]) => name === 'voice').length;
  firstChip.click();
  const switches = calls.filter(([name]) => name === 'voice');
  assert.equal(switches.length, beforeSwitch + 1, 'switch emits exactly one voice action');
  const switched = switches[switches.length - 1][1].profile;
  assert.equal(switched.activeId, 'preset-1');
  assert.deepEqual(switched.map, { base: 'gentle', bright: 'youth', soft: 'magnetic' });
  assert.equal(switched.speed, 0.95);
  assert.equal(switched.pitch, -2.5);
  assert.equal(slotsOf(eleventh.root).base.value, 'gentle');
  assert.equal(findByClass(eleventh.root, 'vc-speed').value, '0.95');
  assert.equal(findByClass(eleventh.root, 'vc-pitch').value, '-2.5');
  assert.equal(nameInput.value, '温柔睡前');
  const activeChip = collectByClass(eleventh.root, 'vc-preset-chip')
    .find((chip) => chip.getAttribute('aria-pressed') === 'true');
  assert.equal(activeChip.getAttribute('data-preset-id'), 'preset-1');
  assert.ok(/已切换到「温柔睡前」/.test(findByClass(eleventh.root, 'vc-preset-hint').textContent));

  const stored = JSON.parse(store.getItem('dsh.voice-companion.voice'));
  assert.equal(stored.activeId, 'preset-1');
  assert.equal(stored.presets.length, 2);
  eleventh.dispose();

  // Restart: a fresh component on the same storage restores the list and active preset.
  const mount12 = doc.createElement('div');
  doc.body.appendChild(mount12);
  const twelfth = createAvatar({ mount: mount12, onAction: () => {} });
  findByClass(twelfth.root, 'vc-gear').click();
  const restoredChips = collectByClass(twelfth.root, 'vc-preset-chip');
  assert.equal(restoredChips.length, 3);
  const restoredActive = restoredChips.find((chip) => chip.getAttribute('aria-pressed') === 'true');
  assert.equal(restoredActive.getAttribute('data-preset-id'), 'preset-1');
  assert.equal(restoredActive.textContent, '温柔睡前');
  assert.equal(slotsOf(twelfth.root).base.value, 'gentle');
  assert.equal(findByClass(twelfth.root, 'vc-speed').value, '0.95');
  assert.equal(findByClass(twelfth.root, 'vc-pitch').value, '-2.5');
  assert.equal(findByClass(twelfth.root, 'vc-voice-name').value, '温柔睡前');

  // Deleting the active preset falls back to the built-in default but keeps the other.
  const removeActive = collectByClass(twelfth.root, 'vc-preset-del')
    .find((button) => button.getAttribute('data-preset-id') === 'preset-1');
  assert.ok(removeActive);
  removeActive.click();
  const afterDelete = JSON.parse(store.getItem('dsh.voice-companion.voice'));
  assert.equal(afterDelete.activeId, 'default');
  assert.deepEqual(afterDelete.map, {});
  assert.equal(afterDelete.presets.length, 1);
  assert.equal(afterDelete.presets[0].name, '活力播报');
  assert.equal(findByClass(twelfth.root, 'vc-preset-hint').textContent, '已删除「温柔睡前」，切回默认声音');

  // Reset only returns to the default sound; saved presets remain intact.
  const secondChip = collectByClass(twelfth.root, 'vc-preset-chip')
    .find((chip) => chip.getAttribute('data-preset-id') === 'preset-2');
  secondChip.click();
  findByClass(twelfth.root, 'vc-reset').click();
  const afterReset = JSON.parse(store.getItem('dsh.voice-companion.voice'));
  assert.equal(afterReset.activeId, 'default');
  assert.equal(afterReset.presets.length, 1, 'reset must not wipe saved presets');
  assert.equal(afterReset.presets[0].name, '活力播报');
  twelfth.dispose();
  delete globalThis.window;
});

check('tapping the avatar opens a radial orbit of controls', () => {
  const mount8 = doc.createElement('div');
  doc.body.appendChild(mount8);
  const panel = createAvatar({ mount: mount8, onAction: () => {} });
  const root8 = panel.root;
  assert.ok(findByClass(root8, 'vc-holo-field'), 'hologram field missing');
  const orbit = findByClass(root8, 'vc-orbit');
  assert.ok(orbit, 'orbit missing');
  for (const name of ['vc-gear', 'vc-mode', 'vc-min', 'vc-tasks', 'vc-start', 'vc-end']) {
    assert.ok(findByClass(orbit, name), name + ' must live in the orbit');
  }
  const hit = findByClass(root8, 'vc-holo-hit');
  assert.ok(hit, 'avatar hit area missing');
  assert.equal(root8.getAttribute('data-orbit'), '0');
  assert.equal(hit.getAttribute('aria-expanded'), 'false');

  fire(hit, 'click');
  assert.equal(root8.getAttribute('data-orbit'), '1');
  assert.equal(hit.getAttribute('aria-expanded'), 'true');
  fire(hit, 'click');
  assert.equal(root8.getAttribute('data-orbit'), '0');

  fire(hit, 'keydown', { key: 'Enter', preventDefault() {} });
  assert.equal(root8.getAttribute('data-orbit'), '1', 'Enter opens the orbit');
  fire(hit, 'keydown', { key: ' ', code: 'Space', preventDefault() {} });
  assert.equal(root8.getAttribute('data-orbit'), '0', 'Space closes the orbit');

  // A drag that starts on the avatar moves the panel and must not be read as a tap.
  fire(hit, 'pointerdown', { clientX: 100, clientY: 100 });
  doc.dispatch('pointermove', { clientX: 150, clientY: 130 });
  doc.dispatch('pointerup', {});
  assert.equal(root8.getAttribute('data-orbit'), '0');
  fire(hit, 'click');
  assert.equal(root8.getAttribute('data-orbit'), '0', 'the click after a drag is swallowed');
  fire(hit, 'click');
  assert.equal(root8.getAttribute('data-orbit'), '1', 'the next tap opens it again');
  fire(hit, 'click');

  panel.setState('listening');
  assert.equal(hit.getAttribute('aria-expanded'), 'true', 'an active call keeps the orbit expanded');
  panel.setState('idle');
  assert.equal(hit.getAttribute('aria-expanded'), 'false');

  panel.dispose();
  assert.equal(mount8.children.length, 0);
});

check('appearance: scale and button style apply, persist, and replace the theme UI', () => {
  const store = doc.defaultView.localStorage;
  store.removeItem('dsh.voice-companion.scale');
  store.removeItem('dsh.voice-companion.buttons');
  store.removeItem('dsh.voice-companion.character');
  store.removeItem('dsh.voice-companion.face');
  const mountA = doc.createElement('div');
  doc.body.appendChild(mountA);
  const seen = [];
  const a = createAvatar({ mount: mountA, onAction: (name, value) => seen.push([name, value]) });
  let b = null;
  try {
    assert.equal(a.root.style['--vc-scale'], '1');
    assert.equal(a.scale, 1);
    assert.equal(a.root.style['--vc-ui-accent'], '#6b85ff');
    assert.equal(a.root.style['--vc-ui-radius'], '50%');
    assert.equal(a.root.style['--vc-ui-btn-size'], '42px');
    assert.deepEqual(a.buttonStyle, { color: '#6b85ff', radius: 50, size: 42 });
    assert.equal(seen.some(([name]) => name === 'scale' || name === 'button-style'), false,
      'restoring stored settings must not emit actions');

    assert.equal(findByClass(a.root, 'vc-theme-section'), null, 'theme section must be gone');
    assert.equal(findByClass(a.root, 'vc-theme-input'), null, 'theme prompt must be gone');
    let themed = 0;
    walk(a.root, (node) => {
      const role = node.getAttribute ? node.getAttribute('data-role') : null;
      const cls = node.getAttribute ? (node.getAttribute('class') || '') : '';
      if (role === 'theme' || /(^|\s)vc-theme/.test(cls)) themed += 1;
    });
    assert.equal(themed, 0, 'no theme controls may remain');
    assert.equal(findByClass(a.root, 'vc-three-file').getAttribute('multiple'), 'multiple');
    assert.match(findByClass(a.root, 'vc-three-hint').textContent, /三视图/);
    assert.match(findByClass(a.root, 'vc-three-hint').textContent, /正面、侧面、背面/,
      'the hint must spell out the front/side/back order for three files');

    findByClass(a.root, 'vc-gear').click();
    const scale = findByClass(a.root, 'vc-scale');
    assert.equal(scale.getAttribute('min'), '60');
    assert.equal(scale.getAttribute('max'), '160');
    assert.equal(scale.getAttribute('step'), '5');
    scale.value = '150';
    fire(scale, 'input');
    assert.equal(a.root.style['--vc-scale'], '1.5');
    assert.equal(a.scale, 1.5);
    assert.equal(store.getItem('dsh.voice-companion.scale'), '1.5');
    assert.equal(collectByClass(a.root, 'vc-scale-value')[0].textContent, '150%');
    assert.deepEqual(seen.filter(([name]) => name === 'scale').pop(), ['scale', 1.5]);

    scale.value = '999';
    fire(scale, 'input');
    assert.equal(a.scale, 1.6, 'slider values clamp to the max');
    assert.equal(store.getItem('dsh.voice-companion.scale'), '1.6');
    a.setScale(0.75);
    assert.equal(a.root.style['--vc-scale'], '0.75');
    a.setScale('oops');
    assert.equal(a.scale, 1, 'a non-number falls back to 100%');
    a.setScale(1.25);

    const swatches = collectByClass(a.root, 'vc-color-swatch');
    assert.equal(swatches.length, BUTTON_COLOR_PRESETS.length);
    assert.equal(swatches.find((s) => s.getAttribute('data-color') === '#6b85ff').getAttribute('aria-pressed'), 'true');
    const cyan = swatches.find((s) => s.getAttribute('data-color') === '#39c5cf');
    cyan.click();
    assert.equal(a.root.style['--vc-ui-accent'], '#39c5cf');
    assert.equal(a.root.style['--vc-ui-accent-rgb'], '57, 197, 207');
    assert.equal(cyan.getAttribute('aria-pressed'), 'true');
    assert.equal(swatches.find((s) => s.getAttribute('data-color') === '#6b85ff').getAttribute('aria-pressed'), 'false');
    assert.deepEqual(JSON.parse(store.getItem('dsh.voice-companion.buttons')), { color: '#39c5cf', radius: 50, size: 42 });

    const colorInput = findByClass(a.root, 'vc-color-input');
    colorInput.value = '#ff0000';
    fire(colorInput, 'input');
    assert.equal(a.root.style['--vc-ui-accent'], '#ff0000');
    const radiusInput = findByClass(a.root, 'vc-radius');
    radiusInput.value = '12';
    fire(radiusInput, 'input');
    assert.equal(a.root.style['--vc-ui-radius'], '12%');
    const sizeInput = findByClass(a.root, 'vc-button-size');
    sizeInput.value = '48';
    fire(sizeInput, 'input');
    assert.equal(a.root.style['--vc-ui-btn-size'], '48px');
    const labels = collectByClass(a.root, 'vc-scale-value').map((node) => node.textContent);
    assert.ok(labels.includes('12%'), 'radius label must update');
    assert.ok(labels.includes('48px'), 'button size label must update');
    assert.deepEqual(seen.filter(([name]) => name === 'button-style').pop(),
      ['button-style', { color: '#ff0000', radius: 12, size: 48 }]);

    const clamped = a.setButtonStyle({ color: '#ABC', radius: 100, size: 10 });
    assert.deepEqual(clamped, { color: '#aabbcc', radius: 50, size: 32 });
    assert.equal(a.root.style['--vc-ui-accent'], '#aabbcc');
    assert.equal(store.getItem('dsh.voice-companion.buttons'), JSON.stringify(clamped));

    a.dispose();
    assert.equal(mountA.children.length, 0);
    const mountB = doc.createElement('div');
    doc.body.appendChild(mountB);
    const seenB = [];
    b = createAvatar({ mount: mountB, onAction: (name) => seenB.push(name) });
    assert.equal(b.scale, 1.25, 'scale survives a remount');
    assert.equal(b.root.style['--vc-scale'], '1.25');
    assert.deepEqual(b.buttonStyle, { color: '#aabbcc', radius: 50, size: 32 });
    assert.equal(b.root.style['--vc-ui-radius'], '50%');
    assert.equal(b.root.style['--vc-ui-btn-size'], '32px');
    assert.equal(seenB.includes('scale') || seenB.includes('button-style'), false);
  } finally {
    a.dispose();
    if (b) b.dispose();
    store.removeItem('dsh.voice-companion.scale');
    store.removeItem('dsh.voice-companion.buttons');
    store.removeItem('dsh.voice-companion.character');
    store.removeItem('dsh.voice-companion.face');
  }
});

function stubFacePipeline({ width, height, fileTags }) {
  const createElement = doc.createElement.bind(doc);
  const canvases = [];
  const workSizes = [];
  doc.createElement = (tag) => {
    const el = createElement(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      el.getContext = () => ({
        drawImage(src, a) {
          if (src && src._fileTag) el._tag = src._fileTag;
          else if (src && src._tag) el._tag = src._tag;
          else if (typeof a === 'number') {
            const sx = a;
            el._tag = sx === 0 ? 'FRONT' : sx >= (width * 2) / 3 ? 'BACK' : 'SIDE';
          }
        },
        getImageData(x, y, w, h) {
          workSizes.push({ width: w, height: h });
          const data = new Uint8ClampedArray(w * h * 4);
          for (let i = 0; i < w * h; i += 1) {
            const at = i * 4;
            data[at] = 250; data[at + 1] = 250; data[at + 2] = 250; data[at + 3] = 255;
          }
          const bx = Math.floor(w / 2) - 20;
          const by = Math.floor(h / 2) - 20;
          for (let yy = by; yy < by + 41; yy += 1) {
            for (let xx = bx; xx < bx + 41; xx += 1) {
              const at = (yy * w + xx) * 4;
              data[at] = 10; data[at + 1] = 120; data[at + 2] = 200; data[at + 3] = 255;
            }
          }
          return { data, width: w, height: h };
        },
        putImageData() {},
      });
      el.toDataURL = (type) => {
        canvases.push({ width: el.width, height: el.height, tag: el._tag || 'NONE' });
        return 'data:' + type + ';base64,' + (el._tag || 'NONE');
      };
    }
    return el;
  };
  const savedReader = doc.defaultView.FileReader;
  const savedImage = doc.defaultView.Image;
  doc.defaultView.FileReader = class {
    readAsDataURL(file) {
      const tag = fileTags && file && fileTags[file.name] ? fileTags[file.name] : '';
      this.result = 'data:image/png;base64,' + (tag ? 'FILE-' + tag : 'SHEET');
      if (this.onload) this.onload();
    }
  };
  doc.defaultView.Image = class {
    set src(value) {
      this._src = value;
      this.naturalWidth = width;
      this.naturalHeight = height;
      const marker = String(value).split(',').pop();
      this._fileTag = marker.startsWith('FILE-') ? marker.slice(5) : '';
      if (this.onload) this.onload();
    }
    get src() { return this._src; }
  };
  return {
    canvases,
    workSizes,
    restore() {
      doc.createElement = createElement;
      if (savedReader === undefined) delete doc.defaultView.FileReader;
      else doc.defaultView.FileReader = savedReader;
      if (savedImage === undefined) delete doc.defaultView.Image;
      else doc.defaultView.Image = savedImage;
    },
  };
}

check('a three-view sheet splits into front/side/back and view chips switch the stage', () => {
  const store = doc.defaultView.localStorage;
  store.removeItem('dsh.voice-companion.face');
  store.removeItem('dsh.voice-companion.character');
  const mountT = doc.createElement('div');
  doc.body.appendChild(mountT);
  const seen = [];
  const panel = createAvatar({ mount: mountT, onAction: (name, value) => seen.push([name, value]) });
  findByClass(panel.root, 'vc-gear').click();
  const input = findByClass(panel.root, 'vc-three-file');
  assert.ok(input, 'three-view file input missing');
  // 3072×2048 的横排三视图：每格 1024×2048，逐像素处理前必须先缩到 1024px 内。
  const stub = stubFacePipeline({ width: 3072, height: 2048 });
  try {
    input.files = [{ type: 'image/png', name: 'sheet.png' }];
    fire(input, 'change');
  } finally {
    stub.restore();
  }
  const stored = JSON.parse(store.getItem('dsh.voice-companion.face'));
  assert.equal(stored.src, 'data:image/webp;base64,FRONT');
  assert.equal(stored.view, 'front');
  assert.deepEqual(stored.views, {
    front: 'data:image/webp;base64,FRONT',
    side: 'data:image/webp;base64,SIDE',
    back: 'data:image/webp;base64,BACK',
  });
  assert.deepEqual(stub.canvases.map((c) => c.tag), ['FRONT', 'SIDE', 'BACK']);
  assert.equal(stub.workSizes.length, 3, 'one pixel-work canvas per view');
  assert.ok(stub.workSizes.every((size) => Math.max(size.width, size.height) <= 1024),
    'pixel work must happen on a canvas no larger than 1024px on its longest edge');
  assert.ok(stub.canvases.every((c) => c.width === 45 && c.height === 45),
    'each view is cropped to the opaque area plus padding');
  assert.equal(panel.getCharacter(), 'custom');
  assert.equal(findByClass(panel.root, 'vc-fish-img').getAttribute('src'), 'data:image/webp;base64,FRONT');
  assert.ok(seen.some(([name, value]) => name === 'face' && value.action === 'select' && value.view === 'front'));
  const row = findByClass(panel.root, 'vc-view-row');
  assert.equal(row.hasAttribute('hidden'), false, 'view switcher appears after a three-view upload');
  const chips = collectByClass(panel.root, 'vc-view-chip');
  assert.equal(chips.length, 3);
  assert.equal(chips.find((c) => c.getAttribute('data-view') === 'front').getAttribute('aria-pressed'), 'true');
  assert.equal(chips.find((c) => c.getAttribute('data-view') === 'side').getAttribute('aria-pressed'), 'false');

  chips.find((c) => c.getAttribute('data-view') === 'side').click();
  assert.equal(findByClass(panel.root, 'vc-fish-img').getAttribute('src'), 'data:image/webp;base64,SIDE');
  assert.equal(JSON.parse(store.getItem('dsh.voice-companion.face')).view, 'side');
  assert.equal(JSON.parse(store.getItem('dsh.voice-companion.face')).src, 'data:image/webp;base64,SIDE');
  assert.equal(chips.find((c) => c.getAttribute('data-view') === 'side').getAttribute('aria-pressed'), 'true');
  assert.ok(seen.some(([name, value]) => name === 'face' && value.action === 'view' && value.view === 'side'));
  panel.dispose();
  assert.equal(mountT.children.length, 0);

  // The chosen view survives a reload.
  const mountR = doc.createElement('div');
  doc.body.appendChild(mountR);
  const reopened = createAvatar({ mount: mountR, character: 'custom', onAction: () => {} });
  assert.equal(findByClass(reopened.root, 'vc-fish-img').getAttribute('src'), 'data:image/webp;base64,SIDE');
  findByClass(reopened.root, 'vc-gear').click();
  const reloadedChips = collectByClass(reopened.root, 'vc-view-chip');
  assert.equal(reloadedChips.find((c) => c.getAttribute('data-view') === 'side').getAttribute('aria-pressed'), 'true');
  reloadedChips.find((c) => c.getAttribute('data-view') === 'back').click();
  assert.equal(findByClass(reopened.root, 'vc-fish-img').getAttribute('src'), 'data:image/webp;base64,BACK');
  reopened.dispose();
  store.removeItem('dsh.voice-companion.face');
  store.removeItem('dsh.voice-companion.character');
});

check('three separate images become front/side/back and two files are rejected', () => {
  const store = doc.defaultView.localStorage;
  store.removeItem('dsh.voice-companion.face');
  store.removeItem('dsh.voice-companion.character');
  const mountS = doc.createElement('div');
  doc.body.appendChild(mountS);
  const panel = createAvatar({ mount: mountS, onAction: () => {} });
  findByClass(panel.root, 'vc-gear').click();
  const input = findByClass(panel.root, 'vc-three-file');
  const stub = stubFacePipeline({
    width: 700,
    height: 900,
    fileTags: { 'front.png': 'FRONT', 'side.png': 'SIDE', 'back.png': 'BACK' },
  });
  try {
    input.files = [
      { type: 'image/png', name: 'front.png' },
      { type: 'image/png', name: 'side.png' },
      { type: 'image/png', name: 'back.png' },
    ];
    fire(input, 'change');
  } finally {
    stub.restore();
  }
  const stored = JSON.parse(store.getItem('dsh.voice-companion.face'));
  assert.equal(stored.view, 'front');
  assert.equal(stored.views.front, 'data:image/webp;base64,FRONT');
  assert.equal(stored.views.side, 'data:image/webp;base64,SIDE');
  assert.equal(stored.views.back, 'data:image/webp;base64,BACK');
  const chips = collectByClass(panel.root, 'vc-view-chip');
  chips.find((c) => c.getAttribute('data-view') === 'side').click();
  assert.equal(findByClass(panel.root, 'vc-fish-img').getAttribute('src'), 'data:image/webp;base64,SIDE');

  input.files = [{ type: 'image/png', name: 'a.png' }, { type: 'image/png', name: 'b.png' }];
  fire(input, 'change');
  assert.equal(findByClass(panel.root, 'vc-bubble').textContent, '请选择一张三视图，或一次选择三张（正面、侧面、背面）');
  const hint = findByClass(panel.root, 'vc-three-hint');
  assert.equal(hint.textContent, '请选择一张三视图，或一次选择三张（正面、侧面、背面）',
    'errors must also be visible inside the open settings sheet');
  assert.equal(hint.getAttribute('data-tone'), 'error');
  assert.equal(JSON.parse(store.getItem('dsh.voice-companion.face')).src, 'data:image/webp;base64,SIDE',
    'a rejected selection must keep the previous face');
  panel.dispose();
  store.removeItem('dsh.voice-companion.face');
  store.removeItem('dsh.voice-companion.character');
});

check('oversized files and dimensions are rejected before pixel work', () => {
  const store = doc.defaultView.localStorage;
  store.removeItem('dsh.voice-companion.face');
  store.removeItem('dsh.voice-companion.character');
  const mountO = doc.createElement('div');
  doc.body.appendChild(mountO);
  const panel = createAvatar({ mount: mountO, onAction: () => {} });
  findByClass(panel.root, 'vc-gear').click();
  const hint = findByClass(panel.root, 'vc-three-hint');
  const huge = { type: 'image/png', name: 'huge.png', size: 13 * 1024 * 1024 };

  const single = findByClass(panel.root, 'vc-file');
  single.files = [huge];
  fire(single, 'change');
  assert.match(hint.textContent, /12MB/);
  assert.equal(hint.getAttribute('data-tone'), 'error');
  assert.equal(store.getItem('dsh.voice-companion.face'), null, 'an oversized single file must be rejected');

  const stub = stubFacePipeline({ width: 13000, height: 8000 });
  try {
    const sheet = findByClass(panel.root, 'vc-three-file');
    sheet.files = [{ type: 'image/png', name: 'wide.png', size: 1000 }];
    fire(sheet, 'change');
  } finally {
    stub.restore();
  }
  assert.equal(hint.textContent, '图片尺寸太大了，请缩小后再上传');
  assert.equal(hint.getAttribute('data-tone'), 'error');
  assert.equal(stub.workSizes.length, 0, 'oversized images must be rejected before getImageData');
  assert.equal(store.getItem('dsh.voice-companion.face'), null);
  panel.dispose();
});

const failed = results.filter((result) => !result.ok);
console.log('');
console.log(results.length - failed.length + '/' + results.length + ' checks passed');
if (failed.length > 0) {
  for (const result of failed) {
    console.error('\n' + result.name + ':\n' + (result.error && result.error.stack));
  }
  process.exitCode = 1;
}
