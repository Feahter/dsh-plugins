// ---------------------------------------------------------------------------
// characters.js — the cast of the voice companion.
//
// Every character owns its own artwork, its own name, its own spoken labels and
// its own voice preference. avatar.js only knows this contract:
//
//   { id, name, tagline, voice, labels, build(doc) -> { svg, mouth, mouthPath } }
//
// `mouth` is a live <path>; `mouthPath(level)` returns the `d` for a 0..1 mouth
// opening. Everything is built from live SVG nodes (no innerHTML) so the same
// code runs in the browser, in the offline harness and in the bundler.
// ---------------------------------------------------------------------------

const ART_NS = 'http://www.w3.org/2000/svg';

function artNode(doc, tag, attrs) {
  const node = doc.createElementNS(ART_NS, tag);
  if (attrs) {
    for (const key of Object.keys(attrs)) node.setAttribute(key, String(attrs[key]));
  }
  return node;
}

function artGroup(doc, className, transform) {
  const attrs = { class: className };
  if (transform) attrs.transform = transform;
  return artNode(doc, 'g', attrs);
}

function artLevel(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(1, number));
}

function artPath(doc, d, attrs) {
  const merged = Object.assign({ d }, attrs || {});
  return artNode(doc, 'path', merged);
}

function artEllipse(doc, cx, cy, rx, ry, attrs) {
  return artNode(doc, 'ellipse', Object.assign({ cx, cy, rx, ry }, attrs || {}));
}

function artCircle(doc, cx, cy, r, attrs) {
  return artNode(doc, 'circle', Object.assign({ cx, cy, r }, attrs || {}));
}

function artRect(doc, x, y, width, height, attrs) {
  return artNode(doc, 'rect', Object.assign({ x, y, width, height }, attrs || {}));
}

function artGradient(doc, id, x1, y1, x2, y2, stops) {
  const gradient = artNode(doc, 'linearGradient', { id, x1, y1, x2, y2 });
  for (const stop of stops) {
    gradient.appendChild(artNode(doc, 'stop', {
      offset: stop[0],
      'stop-color': stop[1],
      ...(stop[2] ? { 'stop-opacity': String(stop[2]) } : {}),
    }));
  }
  return gradient;
}

function artCanvas(doc, className) {
  const svg = artNode(doc, 'svg', {
    class: 'vc-fish-svg',
    viewBox: '0 0 240 200',
    xmlns: ART_NS,
    'aria-hidden': 'true',
    focusable: 'false',
  });
  const defs = artNode(doc, 'defs');
  svg.appendChild(defs);
  const body = artGroup(doc, className || 'vc-fish-body');
  svg.appendChild(body);
  return { svg, defs, body };
}

function artMouthId(doc, path) {
  path.setAttribute('id', 'mouth');
  path.setAttribute('class', 'vc-mouth');
  return path;
}

let artUid = 0;

// --------------------------------------------------------------- 大肥鱼 whale

// Official DeepSeek whale silhouette (favicon.svg), split into the outer body
// and the white belly. Both are drawn inside one 50x50 -> 240x200 transform.
const WHALE_BODY_PATH = 'M48.8354 10.0479C48.3232 9.79199 48.1025 10.2798 47.8032 10.5278C47.7007 10.6079 47.6143 10.7119 47.5273 10.8076C46.7793 11.624 45.9048 12.1597 44.7622 12.0957C43.0923 12 41.666 12.5356 40.4058 13.8398C40.1377 12.2319 39.2476 11.272 37.8926 10.6558C37.1836 10.3359 36.4668 10.0156 35.9702 9.31982C35.6235 8.82373 35.5293 8.27197 35.356 7.72754C35.2456 7.3999 35.1353 7.06396 34.7651 7.00781C34.3633 6.94385 34.2056 7.2876 34.0479 7.57568C33.418 8.75195 33.1733 10.0479 33.1973 11.3599C33.2524 14.312 34.4736 16.6641 36.8999 18.3359C37.1758 18.5278 37.2466 18.7197 37.1597 19C36.9946 19.5757 36.7974 20.1357 36.624 20.7119C36.5137 21.0801 36.3486 21.1597 35.9624 21C34.6309 20.4321 33.481 19.5918 32.4644 18.5757C30.7393 16.8721 29.1792 14.9917 27.2334 13.52C26.7764 13.1758 26.3193 12.856 25.8467 12.5518C23.8618 10.584 26.1069 8.96777 26.627 8.77588C27.1704 8.57568 26.8159 7.8877 25.0591 7.896C23.3022 7.90381 21.6953 8.50391 19.647 9.30371C19.3477 9.42383 19.0322 9.51172 18.7095 9.58398C16.8501 9.22363 14.9199 9.14355 12.9033 9.37598C9.10596 9.80762 6.07275 11.6396 3.84326 14.7681C1.16455 18.5278 0.53418 22.7998 1.30664 27.2559C2.11768 31.9521 4.46582 35.8398 8.07373 38.8799C11.8159 42.0322 16.1255 43.5762 21.041 43.2803C24.0269 43.104 27.3516 42.6963 31.1016 39.4561C32.0469 39.936 33.0396 40.1279 34.686 40.272C35.9546 40.3921 37.1758 40.208 38.1211 40.0078C39.6021 39.688 39.4995 38.2881 38.9639 38.0322C34.623 35.9678 35.5762 36.8081 34.71 36.1279C36.9155 33.4639 40.2402 30.6958 41.54 21.728C41.6426 21.0161 41.5557 20.5679 41.54 19.9917C41.5322 19.6396 41.6108 19.5039 42.0049 19.4639C43.0923 19.3359 44.1479 19.0317 45.1167 18.4878C47.9292 16.9199 49.064 14.3438 49.3315 11.2559C49.3711 10.7837 49.3237 10.2959 48.8354 10.0479Z';
const WHALE_BELLY_PATH = 'M24.3262 37.8398C20.1196 34.4639 18.0791 33.3521 17.2358 33.3999C16.4482 33.4482 16.5898 34.3682 16.7632 34.9678C16.9443 35.5601 17.1812 35.9683 17.5117 36.4878C17.7402 36.832 17.8979 37.3442 17.2832 37.728C15.9282 38.584 13.5728 37.4399 13.4624 37.3838C10.7207 35.7358 8.42822 33.5601 6.81348 30.584C5.25342 27.7197 4.34766 24.6479 4.19775 21.3677C4.1582 20.5757 4.38672 20.2959 5.15869 20.1519C6.17529 19.96 7.22314 19.9199 8.23926 20.0718C12.5327 20.7119 16.1885 22.6719 19.2529 25.7759C21.002 27.5439 22.3252 29.6558 23.6885 31.7202C25.1377 33.9121 26.6978 36 28.6831 37.7119C29.3843 38.312 29.9434 38.7681 30.479 39.104C28.8643 39.2881 26.1699 39.3281 24.3262 37.8398Z';

// The face sits on the head (the big round end, on the left) and on the white
// jaw. It used to sit at (141,101)/(163,130) — on the tail end of the body,
// which is what the bug report called "eyes and mouth on the tail".
const WHALE_EYE = { cx: 64, cy: 70 };
const WHALE_PUPIL = { cx: 60.5, cy: 74, r: 8.2 };
const WHALE_GLINT = { cx: 57, cy: 70, r: 3.2 };
const WHALE_MOUTH = { cx: 68, cy: 110, half: 13 };

function whaleMouthPath(level) {
  const k = artLevel(level);
  const { cx, cy, half } = WHALE_MOUTH;
  const upper = cy + 4.5 + k * 18;
  const lower = cy + 1.2 + k * 3;
  return 'M' + (cx - half) + ' ' + cy +
    ' Q' + cx + ' ' + upper.toFixed(1) + ' ' + (cx + half) + ' ' + cy +
    ' Q' + cx + ' ' + lower.toFixed(1) + ' ' + (cx - half) + ' ' + cy + ' Z';
}

function buildWhale(doc) {
  const uid = 'vc-whale-' + (++artUid);
  const gradientId = uid + '-body';
  const { svg, defs, body } = artCanvas(doc, 'vc-fish-body');

  defs.appendChild(artGradient(doc, gradientId, '0.1', '0', '0.85', '1', [
    ['0', '#6b85ff'],
    ['0.55', '#4d6bfe'],
    ['1', '#3b55e0'],
  ]));

  const whale = artGroup(doc, 'vc-whale');
  const torso = artGroup(doc, null, 'translate(15 0) scale(4.2)');
  torso.appendChild(artPath(doc, WHALE_BODY_PATH, {
    fill: 'url(#' + gradientId + ')',
    stroke: '#a8b8ff',
    'stroke-opacity': '0.45',
    'stroke-width': '0.6',
    'stroke-linejoin': 'round',
  }));
  torso.appendChild(artPath(doc, WHALE_BELLY_PATH, { fill: '#f4f7ff' }));
  whale.appendChild(torso);

  // Blowhole on the back, feeding the spout that only shows while speaking.
  whale.appendChild(artEllipse(doc, 102, 42, 7, 3.2, {
    transform: 'rotate(-20 102 42)',
    fill: '#22307a',
  }));

  const eye = artGroup(doc, 'vc-eye');
  eye.appendChild(artCircle(doc, WHALE_EYE.cx, WHALE_EYE.cy, 17.5, {
    fill: '#ffffff',
    stroke: '#dce5ff',
    'stroke-width': '1.5',
  }));
  const pupil = artGroup(doc, 'vc-pupil');
  pupil.appendChild(artCircle(doc, WHALE_PUPIL.cx, WHALE_PUPIL.cy, WHALE_PUPIL.r, { fill: '#121b3a' }));
  pupil.appendChild(artCircle(doc, WHALE_GLINT.cx, WHALE_GLINT.cy, WHALE_GLINT.r, {
    fill: '#ffffff',
    opacity: '0.92',
  }));
  eye.appendChild(pupil);
  whale.appendChild(eye);

  const mouth = artMouthId(doc, artPath(doc, whaleMouthPath(0), {
    fill: '#0e1730',
    'stroke-linecap': 'round',
  }));
  whale.appendChild(mouth);

  const spout = artGroup(doc, 'vc-spout');
  for (const [cx, cy, r] of [[95, 28, 7], [107, 16, 5.5], [119, 6, 4.5]]) {
    spout.appendChild(artCircle(doc, cx, cy, r, { fill: '#cfe0ff', opacity: '0.9' }));
  }
  whale.appendChild(spout);

  body.appendChild(whale);
  return { svg, mouth, mouthPath: whaleMouthPath };
}

// ------------------------------------------------------------- 小肥鱼 chibi

// An original anime "kanban girl": twin tails, sailor uniform, the same headset
// the voice companion talks through. Drawn for the 240x200 stage at 186x155, so
// every shape stays bold enough to read at panel size.
const CHIBI_MOUTH = { cx: 120, cy: 137, half: 10 };

function chibiMouthPath(level) {
  const k = artLevel(level);
  const { cx, cy, half } = CHIBI_MOUTH;
  const upper = cy + 9 + k * 12;
  const lower = cy + 3 + k * 2;
  return 'M' + (cx - half) + ' ' + cy +
    ' Q' + cx + ' ' + upper.toFixed(1) + ' ' + (cx + half) + ' ' + cy +
    ' Q' + cx + ' ' + lower.toFixed(1) + ' ' + (cx - half) + ' ' + cy + ' Z';
}

function buildChibi(doc) {
  const uid = 'vc-chibi-' + (++artUid);
  const hairId = uid + '-hair';
  const irisId = uid + '-iris';
  const glowId = uid + '-glow';
  const uniformId = uid + '-uniform';
  const { svg, defs, body } = artCanvas(doc, 'vc-fish-body');
  // 半身像是竖构图，把取景框收到头肩，才不会在横构图的面板里显得只有一半大。
  svg.setAttribute('viewBox', '46 20 148 180');

  defs.appendChild(artGradient(doc, hairId, '0.15', '0', '0.85', '1', [
    ['0', '#b4c9ff'],
    ['0.5', '#6e8ff9'],
    ['1', '#4257c6'],
  ]));
  defs.appendChild(artGradient(doc, irisId, '0', '0', '0', '1', [
    ['0', '#8fb0ff'],
    ['0.55', '#3d63e8'],
    ['1', '#16246e'],
  ]));
  defs.appendChild(artGradient(doc, glowId, '0', '0', '0', '1', [
    ['0', '#cbd9ff', 0.5],
    ['1', '#7a97ff', 0],
  ]));
  defs.appendChild(artGradient(doc, uniformId, '0', '0', '0', '1', [
    ['0', '#33447f'],
    ['1', '#212e5e'],
  ]));

  const chibi = artGroup(doc, 'vc-whale');
  const hair = 'url(#' + hairId + ')';

  chibi.appendChild(artEllipse(doc, 120, 110, 84, 78, { fill: 'url(#' + glowId + ')' }));

  // Twin tails, then the hair mass behind the head.
  chibi.appendChild(artPath(doc, 'M60 116 C44 140 40 168 45 191 C46 198 56 198 58 191 C64 166 69 140 71 120 Z', { fill: hair }));
  chibi.appendChild(artPath(doc, 'M180 116 C196 140 200 168 195 191 C194 198 184 198 182 191 C176 166 171 140 169 120 Z', { fill: hair }));
  chibi.appendChild(artEllipse(doc, 120, 104, 57, 61, { fill: hair }));

  // Neck is drawn before the face so the chin hides its top edge.
  chibi.appendChild(artPath(doc, 'M108 132 h24 v34 c0 5 -5 8 -12 8 s-12 -3 -12 -8 z', { fill: '#efc3b1' }));
  chibi.appendChild(artEllipse(doc, 120, 106, 47, 49, { fill: '#ffe7da' }));

  // Sailor uniform and collar.
  chibi.appendChild(artPath(doc, 'M120 168 C98 168 74 176 62 189 C56 196 60 200 68 200 h104 c8 0 12 -4 6 -11 C166 176 142 168 120 168 Z', { fill: 'url(#' + uniformId + ')' }));
  chibi.appendChild(artPath(doc, 'M101 176 C92 182 85 190 82 200 h76 c-3 -10 -10 -18 -19 -24 z', { fill: '#f4f7ff' }));
  chibi.appendChild(artPath(doc, 'M101 180 C94 186 88 192 86 200 M139 180 C146 186 152 192 154 200', {
    fill: 'none',
    stroke: '#6e8ff9',
    'stroke-width': '2.4',
    'stroke-linecap': 'round',
  }));
  chibi.appendChild(artPath(doc, 'M120 178 l-11 -6 v12 z', { fill: '#4a63d8' }));
  chibi.appendChild(artPath(doc, 'M120 178 l11 -6 v12 z', { fill: '#4a63d8' }));
  chibi.appendChild(artCircle(doc, 120, 178, 3.6, { fill: '#8fb0ff' }));

  // Bob fringe with five soft tips, plus the two locks framing the face.
  chibi.appendChild(artPath(doc, 'M63 100 C61 58 88 37 120 37 C152 37 179 58 177 100 Q170 94 164 98 Q158 88 153 88 Q147 94 142 98 Q136 88 131 88 Q125 94 120 98 Q114 88 109 88 Q103 94 98 98 Q92 88 87 88 Q81 94 76 98 Q69 92 63 100 Z', { fill: hair }));
  chibi.appendChild(artPath(doc, 'M70 88 C63 112 65 136 60 154', {
    fill: 'none', stroke: hair, 'stroke-width': '14', 'stroke-linecap': 'round',
  }));
  chibi.appendChild(artPath(doc, 'M170 88 C177 112 175 136 180 154', {
    fill: 'none', stroke: hair, 'stroke-width': '14', 'stroke-linecap': 'round',
  }));
  chibi.appendChild(artPath(doc, 'M86 60 C94 51 107 46 120 45', {
    fill: 'none', stroke: '#d6e2ff', 'stroke-width': '3', 'stroke-linecap': 'round', opacity: '0.65',
  }));

  // Headset: the band rides over the hair, the cups sit on the ears.
  chibi.appendChild(artPath(doc, 'M62 106 C62 34 178 34 178 106', {
    fill: 'none', stroke: '#26325e', 'stroke-width': '9', 'stroke-linecap': 'round',
  }));
  chibi.appendChild(artRect(doc, 50, 98, 21, 34, {
    rx: 10.5, fill: '#3a4a8c', stroke: '#26325e', 'stroke-width': '2.5',
  }));
  chibi.appendChild(artRect(doc, 169, 98, 21, 34, {
    rx: 10.5, fill: '#3a4a8c', stroke: '#26325e', 'stroke-width': '2.5',
  }));
  chibi.appendChild(artCircle(doc, 60.5, 113, 2.6, { fill: '#8fb0ff' }));
  chibi.appendChild(artPath(doc, 'M129 54 C131 40 139 33 149 35', {
    fill: 'none', stroke: '#6e8ff9', 'stroke-width': '4.5', 'stroke-linecap': 'round',
  }));

  // Eyes: one group so the shared blink animation can squash both.
  const eyes = artGroup(doc, 'vc-eye');
  for (const cx of [100, 140]) {
    eyes.appendChild(artEllipse(doc, cx, 114, 13, 15, { fill: '#fff' }));
    eyes.appendChild(artEllipse(doc, cx, 115, 10.5, 12.5, { fill: 'url(#' + irisId + ')' }));
    eyes.appendChild(artEllipse(doc, cx, 117, 5, 6.5, { fill: '#131c3c' }));
    eyes.appendChild(artCircle(doc, cx - 4, 109, 3.6, { fill: '#fff', opacity: '0.95' }));
    eyes.appendChild(artCircle(doc, cx + 4, 122, 1.9, { fill: '#fff', opacity: '0.6' }));
  }
  eyes.appendChild(artPath(doc, 'M87 103 Q100 95 113 102', {
    fill: 'none', stroke: '#1b2340', 'stroke-width': '3.6', 'stroke-linecap': 'round',
  }));
  eyes.appendChild(artPath(doc, 'M127 102 Q140 95 153 103', {
    fill: 'none', stroke: '#1b2340', 'stroke-width': '3.6', 'stroke-linecap': 'round',
  }));
  chibi.appendChild(eyes);

  chibi.appendChild(artPath(doc, 'M92 84 Q100 81 108 83', {
    fill: 'none', stroke: '#6b7bc4', 'stroke-width': '2.6', 'stroke-linecap': 'round', opacity: '0.85',
  }));
  chibi.appendChild(artPath(doc, 'M132 83 Q140 81 148 84', {
    fill: 'none', stroke: '#6b7bc4', 'stroke-width': '2.6', 'stroke-linecap': 'round', opacity: '0.85',
  }));
  chibi.appendChild(artEllipse(doc, 81, 130, 9, 5, { fill: '#ff9fb0', opacity: '0.4' }));
  chibi.appendChild(artEllipse(doc, 159, 130, 9, 5, { fill: '#ff9fb0', opacity: '0.4' }));

  const mouth = artMouthId(doc, artPath(doc, chibiMouthPath(0), {
    fill: '#b4485f',
    'stroke-linecap': 'round',
  }));
  chibi.appendChild(mouth);

  body.appendChild(chibi);
  return { svg, mouth, mouthPath: chibiMouthPath };
}

// The 3D core owns its own stage; this slot only reserves a mount point.
function buildCore(doc) {
  const slot = doc.createElement('div');
  slot.setAttribute('class', 'vc-core-slot');
  slot.setAttribute('aria-hidden', 'true');
  return { svg: slot, mouth: null, mouthPath: null };
}

const NAVIGATOR_IMAGE_DATA = 'data:image/webp;base64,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';

// ----------------------------------------------------------------- the cast

const CHARACTERS = [
  {
    id: 'core',
    name: '贾维斯',
    tagline: '科幻核心',
    voice: 'tide',
    labels: {
      idle: '待命中',
      listening: '在听',
      thinking: '在想',
      speaking: '在说',
      error: '信号不太好',
    },
    build: buildCore,
  },
  {
    id: 'whale',
    name: '大肥鱼',
    tagline: '官方蓝鲸',
    voice: 'tide',
    labels: {
      idle: '大肥鱼待命中',
      listening: '大肥鱼在听',
      thinking: '大肥鱼在想',
      speaking: '大肥鱼在说',
      error: '信号不太好',
    },
    build: buildWhale,
  },
  {
    id: 'chibi',
    name: '小肥鱼',
    tagline: '二次元看板娘',
    voice: 'stella',
    labels: {
      idle: '小肥鱼待命中',
      listening: '小肥鱼在听',
      thinking: '小肥鱼在想',
      speaking: '小肥鱼在说',
      error: '信号不太好',
    },
    build: buildChibi,
  },
  {
    id: 'navigator',
    name: '领航员',
    tagline: '深海领航员',
    voice: 'stella',
    labels: { idle: '领航员待命中', listening: '领航员在听', thinking: '领航员在想', speaking: '领航员在说', error: '信号不太好' },
    build: (doc) => buildCustomFace(doc, { name: '深海领航员', src: NAVIGATOR_IMAGE_DATA }),
  },
];

// The browser half defaults to the navigator explicitly (src/client/index.js).
// The host-facing default stays the legacy whale so existing API consumers and
// their contract tests keep the same cast shape.
const DEFAULT_CHARACTER = 'whale';

// 与 host/voice.js 的 VOICE_CATALOG 同义：浏览器端只需要 id 和中文名。
const VOICE_OPTIONS = [
  { id: 'stella', label: '明亮' },
  { id: 'tide', label: '温柔' },
];

const CUSTOM_CHARACTER_ID = 'custom';
const CUSTOM_FACE_NAME = '我的形象';
// 自定义形象不知道名字，文案就不拼名字，只描述状态。
const CUSTOM_LABELS = {
  idle: '待命中',
  listening: '在听',
  thinking: '在想',
  speaking: '在说',
  error: '信号不太好',
};

// 只接受 dataURL，挡掉 javascript: 之类的 src。
function customFaceOf(face) {
  if (!face || typeof face !== 'object') return null;
  const src = typeof face.src === 'string' ? face.src.trim() : '';
  if (!/^data:image\//.test(src)) return null;
  const name = typeof face.name === 'string' && face.name.trim() ? face.name.trim() : CUSTOM_FACE_NAME;
  return { name, src };
}

function buildCustomFace(doc, face) {
  const img = doc.createElement('img');
  img.setAttribute('class', 'vc-fish-img');
  img.setAttribute('src', face.src);
  img.setAttribute('alt', face.name);
  img.setAttribute('draggable', 'false');
  return { svg: img, mouth: null, mouthPath: null };
}

function listCharacters() {
  // The core is a stage renderer, not a picker entry: it is resolved by id and
  // set as the browser default, but keeps the legacy cast list unchanged.
  return CHARACTERS.filter((entry) => entry.id !== 'core').map((entry) => ({
    id: entry.id,
    name: entry.name,
    tagline: entry.tagline,
    voice: entry.voice,
  }));
}

function characterById(id) {
  const wanted = String(id === null || id === undefined ? '' : id);
  for (const entry of CHARACTERS) {
    if (entry.id === wanted) return entry;
  }
  return null;
}

function resolveCharacter(id, face) {
  if (String(id) === CUSTOM_CHARACTER_ID) {
    const custom = customFaceOf(face);
    // 存了 custom 但没有可用图片时回落到原默认内置形象（保持旧版行为）。
    if (!custom) return characterById('whale') || CHARACTERS[0];
    return {
      id: CUSTOM_CHARACTER_ID,
      name: custom.name,
      tagline: '自定义形象',
      voice: CHARACTERS[0].voice,
      labels: CUSTOM_LABELS,
      build: (doc) => buildCustomFace(doc, custom),
    };
  }
  return characterById(id) || CHARACTERS[0];
}

function nextCharacterId(id) {
  const index = CHARACTERS.findIndex((entry) => entry.id === String(id));
  return CHARACTERS[(index + 1) % CHARACTERS.length].id;
}

// Pure mouth geometry, no DOM: used by the offline tests to assert that the
// live <path> follows the audio level.
function mouthPathFor(id, level) {
  const character = resolveCharacter(id);
  return character.id === 'chibi' ? chibiMouthPath(level) : character.id === 'navigator' ? '' : whaleMouthPath(level);
}

function renderCharacter(doc, id, face) {
  const character = resolveCharacter(id, face);
  const art = character.build(doc);
  return {
    id: character.id,
    name: character.name,
    labels: character.labels,
    character,
    svg: art.svg,
    mouth: art.mouth,
    mouthPath: art.mouthPath,
  };
}

export {
  CHARACTERS,
  CUSTOM_CHARACTER_ID,
  DEFAULT_CHARACTER,
  VOICE_OPTIONS,
  buildCustomFace,
  characterById,
  listCharacters,
  mouthPathFor,
  nextCharacterId,
  renderCharacter,
  resolveCharacter,
};
