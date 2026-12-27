// Voice companion avatar: a borderless, transparent holographic stage. The
// avatar itself is the control: tap it to open the radial orbit of actions.
//
// Pure ESM, zero dependencies, no build step. Everything (styles, headers, the
// picker) is created from code so the component works from HTTP, from an
// Electron app, or from a file:// page without fetching an asset.
//
// The artwork itself lives in characters.js — this file only knows the cast
// contract: pick one, swap the stage, keep the mouth in sync with the audio
// level. Built-in avatar art is inlined in characters.js as data-URI WebP.

import {
  CUSTOM_CHARACTER_ID,
  VOICE_OPTIONS,
  listCharacters,
  mouthPathFor,
  nextCharacterId,
  renderCharacter,
  resolveCharacter,
} from './characters.js';
import {
  DEFAULT_PRESET_ID,
  PITCH_MAX,
  PITCH_MIN,
  PRESET_LIMIT,
  PRESET_NAME_MAX,
  SPEED_MAX,
  SPEED_MIN,
  VOICE_SLOTS,
  activateVoicePreset,
  clampPitch,
  clampSpeed,
  createVoicePreset,
  deleteVoicePreset,
  listVoicePresets,
  readVoiceProfile,
  saveActiveVoice,
  suggestPresetName,
  writeVoiceProfile,
} from './voice-profile.js';

import {
  AVATAR_SCALE_DEFAULT,
  AVATAR_SCALE_MAX,
  AVATAR_SCALE_MIN,
  AVATAR_SCALE_STEP,
  BUTTON_COLOR_PRESETS,
  buttonStyleVars,
  clampAvatarScale,
  parseAvatarScale,
  parseButtonStyle,
  sanitizeButtonStyle,
} from './appearance.js';
import { createCore3D } from './core3d.js';

const SCALE_STORE_KEY = 'dsh.voice-companion.scale';
const BUTTON_STORE_KEY = 'dsh.voice-companion.buttons';

const SUBTITLE_MAX = 60;
const BLINK_MIN_MS = 3000;
const BLINK_MAX_MS = 6000;
const BLINK_HOLD_MS = 150;

const FACE_KEY = 'dsh.voice-companion.face';
const FACE_MAX_BYTES = 800 * 1024;
const FACE_FILE_MAX_BYTES = 12 * 1024 * 1024;
const FACE_IMAGE_MAX_DIM = 12000;
const FACE_MAX_EDGE = 512;
const FACE_QUALITY = 0.85;
const FACE_NAME = '我的形象';
const FACE_TOO_BIG = '图片太大了，换一张小一点的吧（上限 800KB）';
const FACE_FILE_TOO_BIG = '图片文件太大了，请选择小于 12MB 的图片';
const FACE_IMAGE_TOO_BIG = '图片尺寸太大了，请缩小后再上传';
const FACE_VIEWS = [
  { id: 'front', label: '正面' },
  { id: 'side', label: '侧面' },
  { id: 'back', label: '背面' },
];
const FACE_VIEW_IDS = FACE_VIEWS.map((entry) => entry.id);
const THREE_VIEW_MAX_EDGE = 512;
// 逐像素去底只在工作画布上做，先限到 1024px 内，避免超大原图把主线程卡死。
const THREE_VIEW_WORK_EDGE = 1024;
const THREE_VIEW_HINT = '选一张三视图（左/中/右=正面/侧面/背面），或一次选三张（依次为正面、侧面、背面）';

// 抽屉里的中文文案与保存反馈时长。
const SHEET_TITLE = '语音管家设置';
const SHEET_SAVED_MS = 800;
const SLOT_LABELS = { base: '基础声音', bright: '开心时', soft: '温柔时' };
const VOICE_FALLBACK = 'tide';


// ------------------------------------------------------------------- styling

const STYLE_TEXT = `
/* Voice companion — holographic stage. No window chrome: only the avatar, its
   light, and controls that appear when the avatar is hovered, focused or tapped. */
[data-vc-avatar]{--vc-accent:var(--vc-ui-accent, #6b85ff);--vc-ui-accent-rgb:107,133,255;--vc-ui-radius:50%;--vc-ui-btn-size:42px;--vc-scale:1;--vc-field-h:310px;--vc-orbit-r:124px;--vc-avatar-h:min(232px, 32vh);--vc-state:#66dcff;
position:fixed;right:18px;bottom:18px;z-index:var(--vc-board-z, 2147483000);width:min(calc(var(--vc-board-width, 340px) * var(--vc-scale)), calc(100vw - 24px));
box-sizing:border-box;color:var(--vc-text-primary, #edf2ff);font:var(--vc-type-size, 13px)/var(--vc-type-line-height, 1.45) var(--vc-type-font, system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif);-webkit-user-select:none;user-select:none;text-align:left;pointer-events:none;background:none;border:0}
[data-vc-avatar] *{box-sizing:border-box}
[data-vc-avatar][data-state="listening"]{--vc-state:var(--vc-dot-listening, #6fffc0)}
[data-vc-avatar][data-state="thinking"]{--vc-state:var(--vc-dot-thinking, #b39bff)}
[data-vc-avatar][data-state="speaking"]{--vc-state:var(--vc-dot-speaking, #8fc4ff)}
[data-vc-avatar][data-state="error"]{--vc-state:var(--vc-dot-error, #ff6b7d)}
/* No software frame: the panel is a layout box with a fully transparent, borderless surface. */
[data-vc-avatar] .vc-panel{position:relative;display:flex;flex-direction:column;align-items:stretch;gap:0;height:auto;padding:0;margin:0;border:0!important;border-radius:0;background:transparent!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;overflow:visible;transition:none}
[data-vc-avatar] .vc-holo-field{position:relative;width:100%;height:calc(var(--vc-field-h) * var(--vc-scale));pointer-events:none}
[data-vc-avatar] .vc-stage{position:absolute;inset:0;display:grid;place-items:center;overflow:visible;min-height:0;background:transparent!important;border-radius:0;pointer-events:none;transform:scale(var(--vc-scale));transform-origin:center center;transition:transform .18s ease,opacity .18s ease}
/* Stage mood glow: follows the state and the microphone level. */
[data-vc-avatar] .vc-stage::before{content:"";position:absolute;left:50%;top:47%;width:250px;height:280px;margin:-140px 0 0 -125px;border-radius:50%;background:radial-gradient(ellipse at 50% 45%, var(--vc-state) 0%, transparent 62%);opacity:.15;transform:scale(calc(.9 + var(--vc-level, 0) * .12));transition:opacity .3s ease,transform .12s linear;pointer-events:none;z-index:0;mix-blend-mode:screen;filter:blur(10px)}
[data-vc-avatar][data-state="listening"] .vc-stage::before,[data-vc-avatar][data-state="speaking"] .vc-stage::before{opacity:calc(.2 + var(--vc-level, 0) * .38)}
[data-vc-avatar][data-state="thinking"] .vc-stage::before{opacity:.32;animation:vc-think-halo 1.8s ease-in-out infinite}
[data-vc-avatar] .vc-stage::after{content:"";position:absolute;left:50%;top:47%;width:208px;height:208px;margin:-104px 0 0 -104px;border-radius:50%;border:1px solid transparent;border-top-color:var(--vc-state);border-right-color:var(--vc-state);opacity:0;pointer-events:none;transition:opacity .2s ease;z-index:1}
[data-vc-avatar][data-working="1"]:not([data-state="error"]) .vc-stage::after{opacity:.8;animation:vc-work-spin 2.4s linear infinite}
[data-vc-avatar][data-landed="1"] .vc-holo-aura{animation:vc-landed-flash .72s ease-out 1}
[data-vc-avatar][data-state="error"] .vc-holo-field{animation:vc-error-shake .42s ease-out 1}
/* Sci-fi hologram projection furniture: aura, light cone, emitter base, orbit rings, particles. */
[data-vc-avatar] .vc-holo{position:absolute;inset:0;pointer-events:none;z-index:0;perspective:900px;transform-style:preserve-3d}
[data-vc-avatar] .vc-holo-aura{position:absolute;left:50%;top:47%;width:240px;height:266px;margin:-133px 0 0 -120px;border-radius:50%;background:radial-gradient(ellipse at 50% 44%, var(--vc-state) 0%, transparent 62%);opacity:.24;filter:blur(16px);mix-blend-mode:screen;transition:opacity .3s ease,transform .12s linear;transform:scale(calc(.92 + var(--vc-level, 0) * .18))}
[data-vc-avatar][data-state="listening"] .vc-holo-aura{opacity:calc(.24 + var(--vc-level, 0) * .3)}
[data-vc-avatar][data-state="speaking"] .vc-holo-aura{opacity:calc(.28 + var(--vc-level, 0) * .34)}
[data-vc-avatar] .vc-holo-beam{position:absolute;left:50%;bottom:20px;width:188px;height:246px;margin-left:-94px;background:linear-gradient(to top, var(--vc-state) 0%, transparent 84%);clip-path:polygon(34% 0, 66% 0, 100% 100%, 0 100%);opacity:.13;filter:blur(9px);mix-blend-mode:screen;transition:opacity .3s ease}
[data-vc-avatar][data-state="listening"] .vc-holo-beam{opacity:calc(.16 + var(--vc-level, 0) * .16)}
[data-vc-avatar][data-state="speaking"] .vc-holo-beam{opacity:calc(.18 + var(--vc-level, 0) * .2)}
[data-vc-avatar] .vc-holo-base{position:absolute;left:50%;bottom:22px;width:224px;height:52px;margin-left:-112px;border-radius:50%;background:radial-gradient(ellipse at center, var(--vc-state) 0%, transparent 68%);opacity:.32;filter:blur(2px);mix-blend-mode:screen;transition:opacity .3s ease}
[data-vc-avatar] .vc-holo-base::before{content:"";position:absolute;inset:11px 6px;border-radius:50%;border:1px solid var(--vc-state);opacity:.55;box-shadow:0 0 16px var(--vc-state)}
[data-vc-avatar] .vc-holo-base::after{content:"";position:absolute;inset:2px 24px;border-radius:50%;border:1px solid var(--vc-state);opacity:.36;animation:vc-holo-breathe 3.4s ease-in-out infinite}
[data-vc-avatar][data-state="listening"] .vc-holo-base{opacity:calc(.36 + var(--vc-level, 0) * .4)}
[data-vc-avatar] .vc-holo-ring{position:absolute;left:50%;top:50%;border-radius:50%;border:1px solid var(--vc-state);opacity:.3;pointer-events:none;transform-style:preserve-3d;transition:opacity .3s ease}
[data-vc-avatar] .vc-holo-ring-a{width:232px;height:232px;margin:-116px 0 0 -116px;border-color:transparent;border-top-color:var(--vc-state);border-right-color:var(--vc-state);box-shadow:0 0 14px var(--vc-state);animation:vc-holo-spin 9s linear infinite}
[data-vc-avatar] .vc-holo-ring-b{width:292px;height:292px;margin:-146px 0 0 -146px;border-color:transparent;border-bottom-color:var(--vc-state);border-left-color:var(--vc-state);opacity:.2;animation:vc-holo-spin-rev 13s linear infinite}
[data-vc-avatar] .vc-holo-ring-c{width:168px;height:168px;margin:-84px 0 0 -84px;border-style:dashed;opacity:.18;animation:vc-holo-spin 16s linear infinite}
[data-vc-avatar][data-state="listening"] .vc-holo-ring-a{animation-duration:5.2s;opacity:.62}
[data-vc-avatar][data-state="thinking"] .vc-holo-ring-b{animation-duration:4.4s;opacity:.5}
[data-vc-avatar][data-state="speaking"] .vc-holo-ring-a{animation-duration:3.6s;opacity:.5}
[data-vc-avatar] .vc-holo-motes{position:absolute;inset:0;pointer-events:none}
[data-vc-avatar] .vc-holo-motes i{position:absolute;left:50%;top:50%;width:3px;height:3px;border-radius:50%;background:var(--vc-state);box-shadow:0 0 8px var(--vc-state);opacity:0;animation:vc-mote 5.6s ease-in-out infinite}
[data-vc-avatar] .vc-holo-motes i:nth-child(1){left:22%;top:42%;animation-delay:.1s}
[data-vc-avatar] .vc-holo-motes i:nth-child(2){left:78%;top:34%;animation-delay:.9s}
[data-vc-avatar] .vc-holo-motes i:nth-child(3){left:30%;top:22%;animation-delay:1.6s}
[data-vc-avatar] .vc-holo-motes i:nth-child(4){left:68%;top:62%;animation-delay:2.3s}
[data-vc-avatar] .vc-holo-motes i:nth-child(5){left:16%;top:64%;animation-delay:3.1s}
[data-vc-avatar] .vc-holo-motes i:nth-child(6){left:84%;top:50%;animation-delay:1.3s}
[data-vc-avatar] .vc-holo-motes i:nth-child(7){left:40%;top:80%;animation-delay:2.7s}
[data-vc-avatar] .vc-holo-motes i:nth-child(8){left:60%;top:18%;animation-delay:.5s}
[data-vc-avatar] .vc-holo-motes i:nth-child(9){left:12%;top:30%;animation-delay:3.5s}
[data-vc-avatar] .vc-holo-motes i:nth-child(10){left:88%;top:72%;animation-delay:2s}
/* The only click target in the field is the avatar itself; empty air passes clicks through. */
[data-vc-avatar] .vc-holo-hit{position:absolute;left:50%;top:50%;width:230px;height:270px;margin:-135px 0 0 -115px;border-radius:46%;cursor:grab;pointer-events:auto;z-index:3;outline:none;-webkit-tap-highlight-color:transparent;touch-action:none}
[data-vc-avatar][data-dragging] .vc-holo-hit{cursor:grabbing}
[data-vc-avatar] .vc-holo-hit:focus-visible{box-shadow:0 0 0 1px var(--vc-state),0 0 24px rgba(120,220,255,.4);border-radius:50%}
[data-vc-avatar] .vc-holo-hit:active ~ .vc-fish,[data-vc-avatar] .vc-holo-hit:active ~ .vc-core-layer{transform:scale(.985)}
/* Avatar artwork: holographic float, perspective tilt, chromatic glow and scanline sweep. */
[data-vc-avatar] .vc-fish{position:relative;z-index:2;display:grid;place-items:center;width:230px;height:var(--vc-avatar-h);pointer-events:none;filter:none;transform-style:preserve-3d;animation:vc-holo-float 6s ease-in-out infinite;will-change:transform}
[data-vc-avatar] .vc-fish::before{content:"";position:absolute;left:0;top:0;width:100%;height:100%;background:var(--vc-face-url,none) center/contain no-repeat;filter:blur(12px) saturate(1.3);opacity:.5;mix-blend-mode:screen;pointer-events:none;z-index:0}
[data-vc-avatar] .vc-fish::after{content:"";position:absolute;left:0;top:0;width:100%;height:100%;background-image:repeating-linear-gradient(180deg, rgba(170,240,255,.2) 0px, rgba(170,240,255,.2) 1px, transparent 1px, transparent 4px),linear-gradient(180deg, transparent 34%, rgba(184,246,255,.4) 50%, transparent 66%);background-size:100% 100%,100% 260%;background-position:0 0,0 -120%;mix-blend-mode:screen;opacity:.55;pointer-events:none;z-index:2;-webkit-mask-image:var(--vc-face-url,none);mask-image:var(--vc-face-url,none);-webkit-mask-size:contain;mask-size:contain;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-position:center;mask-position:center;animation:vc-holo-sweep 4.8s linear infinite}
[data-vc-avatar] .vc-fish-img{display:block;height:100%;width:auto;max-width:100%;object-fit:contain;border-radius:0;position:relative;z-index:1;filter:drop-shadow(0 0 5px rgba(150,235,255,.35)) drop-shadow(0 0 18px rgba(80,170,255,.34)) drop-shadow(0 10px 18px rgba(0,0,0,.35)) saturate(1.12) brightness(1.04);transition:filter .35s ease;pointer-events:none}
[data-vc-avatar][data-state="listening"] .vc-fish{animation:vc-holo-listen 2.8s ease-in-out infinite}
[data-vc-avatar][data-state="listening"] .vc-fish-img{filter:drop-shadow(0 0 7px rgba(140,255,220,.45)) drop-shadow(0 0 24px rgba(80,200,255,.4)) drop-shadow(0 10px 18px rgba(0,0,0,.3)) saturate(1.16) brightness(1.06)}
[data-vc-avatar][data-state="thinking"] .vc-fish{animation:vc-holo-think 2s ease-in-out infinite}
[data-vc-avatar][data-state="thinking"] .vc-fish-img{filter:drop-shadow(0 0 7px rgba(190,170,255,.45)) drop-shadow(0 0 24px rgba(110,110,255,.4)) drop-shadow(0 10px 18px rgba(0,0,0,.3)) saturate(1.18) brightness(1.05)}
[data-vc-avatar][data-state="speaking"] .vc-fish{animation:vc-holo-speak .36s ease-in-out infinite alternate}
[data-vc-avatar][data-state="speaking"] .vc-fish-img{filter:drop-shadow(0 0 calc(6px + var(--vc-level, 0) * 14px) var(--vc-state)) drop-shadow(0 0 22px rgba(80,170,255,.42)) drop-shadow(0 10px 18px rgba(0,0,0,.3)) saturate(1.14) brightness(1.06)}
[data-vc-avatar][data-state="error"] .vc-fish-img{filter:grayscale(.55) brightness(.85) drop-shadow(0 0 14px var(--vc-state))}
[data-vc-avatar] .vc-fish-img.vc-swap{animation:vc-swap .32s ease-out}
[data-vc-avatar] .vc-core-layer{position:absolute;inset:0;z-index:2;pointer-events:none;overflow:visible;transition:transform .18s ease}
[data-vc-avatar] .vc-core-layer[data-hidden="1"]{display:none}
[data-vc-avatar] .vc-core-layer canvas{filter:saturate(1.2) drop-shadow(0 0 16px rgba(80,180,255,.4))}
[data-vc-avatar] .vc-core-slot{display:block}
[data-vc-avatar] .vc-file{display:none}
/* Listening ripples and thinking dots orbit the hologram instead of sitting in a panel. */
[data-vc-avatar] .vc-ripple{position:absolute;left:50%;top:47%;width:var(--vc-ripple-size, 220px);height:var(--vc-ripple-size, 220px);margin:-110px 0 0 -110px;border-radius:50%;border:1px solid var(--vc-state);box-shadow:0 0 18px var(--vc-state);opacity:0;display:none;pointer-events:none;z-index:1}
[data-vc-avatar][data-state="listening"] .vc-ripple{display:block;animation:vc-ripple var(--vc-ripple-duration, 2.6s) ease-out infinite}
[data-vc-avatar][data-state="listening"] .vc-ripple-2{animation-delay:1.3s}
[data-vc-avatar] .vc-dots{position:absolute;top:8px;left:50%;transform:translateX(-50%);display:none;gap:6px;z-index:3;pointer-events:none}
[data-vc-avatar][data-state="thinking"] .vc-dots{display:flex}
[data-vc-avatar] .vc-dots i{display:block;width:var(--vc-dot-size, 5px);height:var(--vc-dot-size, 5px);border-radius:50%;background:var(--vc-state);box-shadow:0 0 10px var(--vc-state);animation:vc-think var(--vc-think-duration, 1s) ease-in-out infinite}
[data-vc-avatar] .vc-dots i:nth-child(2){animation-delay:.15s}
[data-vc-avatar] .vc-dots i:nth-child(3){animation-delay:.3s}
/* Radial controls: revealed by hover / focus / tap, locked open by a tap on the avatar. */
[data-vc-avatar] .vc-orbit{position:absolute;left:50%;top:50%;width:0;height:0;z-index:6;opacity:0;visibility:hidden;transform:scale(.9);pointer-events:none;transition:opacity .22s ease,transform .24s cubic-bezier(.2,.8,.2,1),visibility 0s linear .24s}
[data-vc-avatar][data-orbit="1"] .vc-orbit,
[data-vc-avatar] .vc-holo-field:hover .vc-orbit,
[data-vc-avatar] .vc-holo-field:focus-within .vc-orbit,
[data-vc-avatar][data-state="listening"] .vc-orbit,
[data-vc-avatar][data-state="thinking"] .vc-orbit,
[data-vc-avatar][data-state="speaking"] .vc-orbit{opacity:1;visibility:visible;transform:scale(1);pointer-events:auto;transition-delay:0s}
[data-vc-avatar] .vc-orbit > *{position:absolute;left:0;top:0;margin:0;transform:translate(-50%,-50%) rotate(var(--vc-a,0deg)) translateY(calc(var(--vc-orbit-r) * -1 * var(--vc-scale))) rotate(calc(var(--vc-a,0deg) * -1));pointer-events:auto}
[data-vc-avatar] .vc-orbit .vc-gear{--vc-a:0deg}
[data-vc-avatar] .vc-orbit .vc-tasks{--vc-a:270deg}
[data-vc-avatar] .vc-orbit .vc-mode{--vc-a:90deg}
[data-vc-avatar] .vc-orbit .vc-min{--vc-a:45deg}
[data-vc-avatar] .vc-orbit .vc-version{--vc-a:315deg}
[data-vc-avatar] .vc-orbit .vc-actions{--vc-a:180deg;width:0;height:0;pointer-events:none}
[data-vc-avatar] .vc-orbit .vc-mode,[data-vc-avatar] .vc-orbit .vc-gear,[data-vc-avatar] .vc-orbit .vc-min{appearance:none;display:grid;place-items:center;flex:none;width:var(--vc-ui-btn-size,42px);height:var(--vc-ui-btn-size,42px);padding:0;border-radius:var(--vc-ui-radius,50%);border:1px solid rgba(var(--vc-ui-accent-rgb),.42);background:radial-gradient(circle at 35% 28%, rgba(var(--vc-ui-accent-rgb),.34), rgba(8,18,40,.72) 70%);color:#d7eeff;font:600 10.5px/1.1 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;letter-spacing:.02em;cursor:pointer;box-shadow:0 0 0 1px rgba(8,20,40,.5) inset,0 0 16px rgba(var(--vc-ui-accent-rgb),.24),0 6px 16px rgba(0,0,0,.35);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);transition:background .2s ease,border-color .2s ease,box-shadow .2s ease,color .2s ease}
[data-vc-avatar] .vc-orbit .vc-mode:hover,[data-vc-avatar] .vc-orbit .vc-gear:hover,[data-vc-avatar] .vc-orbit .vc-min:hover,[data-vc-avatar] .vc-orbit .vc-mode:focus-visible,[data-vc-avatar] .vc-orbit .vc-gear:focus-visible,[data-vc-avatar] .vc-orbit .vc-min:focus-visible{background:radial-gradient(circle at 35% 28%, rgba(var(--vc-ui-accent-rgb),.55), rgba(10,28,60,.82) 70%);border-color:rgba(var(--vc-ui-accent-rgb),.85);color:#fff;box-shadow:0 0 0 1px rgba(30,70,120,.5) inset,0 0 22px rgba(var(--vc-ui-accent-rgb),.45),0 6px 18px rgba(0,0,0,.4)}
[data-vc-avatar] .vc-orbit .vc-mode:focus-visible,[data-vc-avatar] .vc-orbit .vc-gear:focus-visible,[data-vc-avatar] .vc-orbit .vc-min:focus-visible,[data-vc-avatar] .vc-orbit .vc-btn:focus-visible{outline:2px solid var(--vc-btn-focus-ring, #9db4ff);outline-offset:2px}
[data-vc-avatar] .vc-orbit .vc-mode[data-mode="dictation"]{background:radial-gradient(circle at 35% 28%, rgba(130,255,220,.5), rgba(10,80,60,.82) 72%);border-color:rgba(150,255,220,.6);color:#eafff7;box-shadow:0 0 18px rgba(80,255,190,.32),0 6px 16px rgba(0,0,0,.35)}
[data-vc-avatar] .vc-orbit .vc-gear[aria-expanded="true"]{background:radial-gradient(circle at 35% 28%, rgba(230,240,255,.8), rgba(var(--vc-ui-accent-rgb),.9) 72%);border-color:rgba(230,240,255,.8);color:#fff;box-shadow:0 0 22px rgba(var(--vc-ui-accent-rgb),.6)}
[data-vc-avatar] .vc-orbit .vc-tasks{position:absolute}
[data-vc-avatar] .vc-orbit .vc-tasks[data-busy="1"]{color:#e7f5ff;border-color:rgba(157,220,255,.65);box-shadow:0 0 20px rgba(110,190,255,.45),0 0 0 1px rgba(8,20,40,.5) inset}
[data-vc-avatar] .vc-orbit .vc-tasks[data-busy="1"]::after{content:"";position:absolute;top:3px;right:3px;width:7px;height:7px;border-radius:50%;background:var(--vc-accent-base, #6b85ff);box-shadow:0 0 8px var(--vc-accent-base, #6b85ff);animation:vc-task-dot 1.6s ease-in-out infinite}
[data-vc-avatar] .vc-orbit .vc-actions{position:absolute}
[data-vc-avatar] .vc-orbit .vc-actions .vc-btn{position:absolute;left:0;top:0;display:none;place-items:center;width:calc(var(--vc-ui-btn-size,42px) + 16px);height:calc(var(--vc-ui-btn-size,42px) + 16px);padding:0;border-radius:var(--vc-ui-radius,50%);border:1px solid rgba(var(--vc-ui-accent-rgb),.58);background:radial-gradient(circle at 35% 26%, rgba(var(--vc-ui-accent-rgb),.95), rgba(var(--vc-ui-accent-rgb),.72) 62%, rgba(20,40,120,.92));color:#fff;font:600 10.5px/1.15 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;letter-spacing:.02em;text-align:center;cursor:pointer;transform:translate(-50%,-50%);box-shadow:0 0 24px rgba(var(--vc-ui-accent-rgb),.55),0 0 0 1px rgba(255,255,255,.18) inset,0 10px 24px rgba(0,0,0,.4);pointer-events:auto;transition:box-shadow .2s ease,filter .2s ease}
[data-vc-avatar] .vc-orbit .vc-actions .vc-end{background:radial-gradient(circle at 35% 26%, rgba(255,150,150,.92), rgba(200,60,80,.9) 62%, rgba(90,20,40,.94));border-color:rgba(255,170,170,.55);box-shadow:0 0 24px rgba(255,90,110,.45),0 0 0 1px rgba(255,255,255,.16) inset,0 10px 24px rgba(0,0,0,.4)}
[data-vc-avatar] .vc-orbit .vc-actions .vc-btn:hover,[data-vc-avatar] .vc-orbit .vc-actions .vc-btn:focus-visible{filter:brightness(1.12);box-shadow:0 0 34px rgba(var(--vc-ui-accent-rgb),.7),0 0 0 1px rgba(255,255,255,.24) inset,0 10px 24px rgba(0,0,0,.4)}
[data-vc-avatar][data-state="idle"] .vc-orbit .vc-start,[data-vc-avatar][data-state="error"] .vc-orbit .vc-start{display:grid}
[data-vc-avatar][data-state="listening"] .vc-orbit .vc-end,[data-vc-avatar][data-state="thinking"] .vc-orbit .vc-end,[data-vc-avatar][data-state="speaking"] .vc-orbit .vc-end{display:grid}
[data-vc-avatar] .vc-orbit .vc-version{display:none;appearance:none;align-items:center;gap:4px;width:auto;height:26px;padding:0 10px;border-radius:999px;border:1px solid rgba(190,225,255,.4);background:rgba(30,60,120,.7);color:#dff1ff;font:600 10px/1 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;text-decoration:none;white-space:nowrap;letter-spacing:.02em;box-shadow:0 0 14px rgba(90,170,255,.3);cursor:pointer}
[data-vc-avatar] .vc-orbit .vc-version[data-visible="1"]{display:inline-flex}
[data-vc-avatar] .vc-orbit .vc-version-label{opacity:.9;font-weight:500}
[data-vc-avatar] .vc-orbit .vc-version-number{font-variant-numeric:tabular-nums}
/* Status line, captions and notices: bare glowing type, no cards. */
[data-vc-avatar] .vc-head{position:relative;display:flex;align-items:center;justify-content:center;gap:8px;min-height:20px;flex:none;margin-top:-2px;font-size:10.5px;letter-spacing:.14em;color:var(--vc-text-secondary, #cfd9f5);text-shadow:0 0 10px rgba(80,170,255,.5);cursor:grab;touch-action:none;pointer-events:auto}
[data-vc-avatar][data-dragging] .vc-head{cursor:grabbing}
[data-vc-avatar] .vc-dot{width:5px;height:5px;border-radius:50%;background:var(--vc-state);box-shadow:0 0 10px var(--vc-state),0 0 2px var(--vc-state);flex:none;transition:background .25s ease,box-shadow .25s ease}
[data-vc-avatar] .vc-label{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
[data-vc-avatar] .vc-bubble{margin-top:6px;min-height:0;max-height:none;padding:0 10px;border:0!important;border-radius:0;background:transparent!important;font-size:var(--vc-bubble-font-size, 12px);line-height:1.45;color:var(--vc-bubble-color, #e8eeff);text-align:center;text-shadow:0 1px 3px rgba(0,0,0,.9),0 0 14px rgba(20,40,100,.8);overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;transition:opacity .2s ease;pointer-events:none}
[data-vc-avatar] .vc-bubble[data-role="user"]{color:var(--vc-text-muted, #9fb0d6);font-style:italic}
[data-vc-avatar] .vc-bubble:empty{visibility:hidden}
[data-vc-avatar] .vc-partial{flex:none;min-height:15px;height:auto;margin-top:2px;padding:0 10px;border:0;background:none;font-size:11px;color:var(--vc-partial-color, #9db4ff);opacity:0;text-align:center;text-shadow:0 1px 3px rgba(0,0,0,.9);transition:opacity .2s ease;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}
[data-vc-avatar] .vc-partial[data-visible="1"]{opacity:.92}
[data-vc-avatar] .vc-mic-note{display:none;flex:none;margin-top:4px;padding:0 10px;font-size:10px;line-height:13px;color:var(--vc-text-muted, #9fb0d6);opacity:.68;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center;text-shadow:0 1px 3px rgba(0,0,0,.9)}
[data-vc-avatar][data-orbit="1"] .vc-mic-note,
[data-vc-avatar] .vc-holo-field:hover ~ .vc-mic-note,
[data-vc-avatar][data-state="listening"] .vc-mic-note,
[data-vc-avatar][data-state="speaking"] .vc-mic-note{display:block}
[data-vc-avatar] .vc-notice{display:none;flex:none;margin-top:8px;padding:0 10px;border:0;border-radius:0;background:transparent;color:var(--vc-notice-color, #ffd58a);font-size:10.5px;line-height:1.4;text-align:center;text-shadow:0 1px 3px rgba(0,0,0,.9),0 0 12px rgba(120,80,0,.5);white-space:pre-line;max-height:66px;overflow:auto}
[data-vc-avatar] .vc-notice[data-visible="1"]{display:block}
[data-vc-avatar] .vc-notice[data-level="error"]{color:var(--vc-dot-error, #ff8f8f);text-shadow:0 1px 3px rgba(0,0,0,.9),0 0 12px rgba(140,20,30,.5)}
[data-vc-avatar] .vc-hold-row{display:none;flex:none;justify-content:center;align-items:center;gap:8px;margin-top:8px}
[data-vc-avatar] .vc-hold-row[data-visible="1"]{display:flex}
[data-vc-avatar] .vc-hold{flex:none}
[data-vc-avatar] .vc-hold-hint{font-size:10px;color:var(--vc-text-muted, #9fb0d6);opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
[data-vc-avatar] .vc-receipt{display:none;margin-top:4px;padding:0 10px;border:0;background:transparent;color:var(--vc-receipt-color, #8ff0c4);font:600 10px/1.3 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;text-align:center;text-shadow:0 1px 3px rgba(0,0,0,.9),0 0 12px rgba(40,160,100,.5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:.02em;pointer-events:none}
[data-vc-avatar] .vc-receipt[data-state="pending"],[data-vc-avatar] .vc-receipt[data-state="done"],[data-vc-avatar] .vc-receipt[data-state="failed"]{display:block}
[data-vc-avatar] .vc-receipt[data-state="failed"]{color:var(--vc-dot-error, #ff7676)}
[data-vc-avatar] .vc-receipt[data-state="done"]{animation:vc-receipt-pop .45s ease-out 1}
[data-vc-avatar] .vc-receipt[data-state="idle"]{display:none}
/* Generic buttons live in the settings sheet and in the hold fallback. */
[data-vc-avatar] .vc-btn{appearance:none;border:1px solid rgba(var(--vc-ui-accent-rgb),.3);border-radius:var(--vc-ui-radius, 50%);min-height:calc(var(--vc-ui-btn-size, 42px) - 10px);padding:var(--vc-btn-padding, 5px 11px);font:600 var(--vc-btn-font-size, 11px)/1.2 inherit;color:var(--vc-btn-color, #eef3ff);background:rgba(var(--vc-ui-accent-rgb),.12);cursor:pointer;transition:filter .15s ease,background .15s ease}
[data-vc-avatar] .vc-btn:hover{filter:brightness(1.1)}
[data-vc-avatar] .vc-btn:focus-visible{outline:2px solid var(--vc-btn-focus-ring, #9db4ff);outline-offset:2px}
[data-vc-avatar] .vc-btn[data-kind="major"]{background:linear-gradient(180deg,rgba(var(--vc-ui-accent-rgb),.95),rgba(var(--vc-ui-accent-rgb),.7));border-color:rgba(var(--vc-ui-accent-rgb),.6);color:#ffffff}
[data-vc-avatar] .vc-start{background:linear-gradient(180deg,var(--vc-start-from, rgba(var(--vc-ui-accent-rgb),.95)),var(--vc-start-to, rgba(var(--vc-ui-accent-rgb),.72)));border-color:rgba(var(--vc-ui-accent-rgb),.55);color:#ffffff}
[data-vc-avatar] .vc-end{background:var(--vc-end-bg, rgba(255,104,104,.16));border-color:var(--vc-end-border, rgba(255,128,128,.38));color:var(--vc-end-color, #ffc4c4)}
[data-vc-avatar] .vc-chip{appearance:none;width:var(--vc-chip-size, 21px);height:var(--vc-chip-size, 21px);padding:0;border-radius:50%;border:1px solid rgba(255,255,255,.18);background:var(--vc-chip-bg, rgba(255,255,255,.06));color:#c3d0f7;font:600 11px/1 "PingFang SC","Microsoft YaHei",sans-serif;cursor:pointer;display:grid;place-items:center;transition:transform .12s ease,background .15s ease,border-color .15s ease}
[data-vc-avatar] .vc-chip:hover{background:rgba(255,255,255,.12)}
[data-vc-avatar] .vc-chip:active{transform:translateY(1px)}
[data-vc-avatar] .vc-chip:focus-visible{outline:2px solid var(--vc-btn-focus-ring, #9db4ff);outline-offset:2px}
[data-vc-avatar] .vc-chip[aria-pressed="true"]{background:linear-gradient(180deg,rgba(var(--vc-ui-accent-rgb),.95),rgba(var(--vc-ui-accent-rgb),.68));border-color:rgba(var(--vc-ui-accent-rgb),.75);color:#fff;box-shadow:0 0 0 1px rgba(var(--vc-ui-accent-rgb),.35)}
[data-vc-avatar] .vc-picker{display:flex;flex-wrap:wrap;gap:5px}
[data-vc-avatar] .vc-picker .vc-chip{width:auto;max-width:100%;min-height:26px;padding:0 8px;border-radius:var(--vc-ui-radius, 8px)}
[data-vc-avatar] .vc-chip.vc-add{font-size:15px;line-height:1}
[data-vc-avatar] .vc-chip.vc-preset-chip{display:inline-block;width:auto;max-width:100%;height:24px;padding:0 9px;border-radius:var(--vc-ui-radius, 999px);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
[data-vc-avatar] .vc-preset-item{display:inline-flex;align-items:center;gap:2px;max-width:100%}
[data-vc-avatar] .vc-preset-del{appearance:none;flex:none;width:18px;height:24px;padding:0;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.04);color:#9fb0d6;font:600 12px/1 system-ui,sans-serif;cursor:pointer;display:grid;place-items:center}
[data-vc-avatar] .vc-preset-del:hover{color:#ffd7d7;border-color:rgba(255,140,140,.45)}
[data-vc-avatar] .vc-preset-del:focus-visible{outline:2px solid var(--vc-btn-focus-ring, #9db4ff);outline-offset:1px}
/* Folded avatar: a single glowing core orb, click to unfold. */
[data-vc-avatar][data-collapsed]{width:calc(56px * var(--vc-scale));height:calc(56px * var(--vc-scale));max-width:none}
[data-vc-avatar][data-collapsed] .vc-panel{height:100%;width:100%;display:block;overflow:visible}
[data-vc-avatar][data-collapsed] .vc-panel::before{content:"";position:absolute;left:50%;top:50%;width:calc(36px * var(--vc-scale));height:calc(36px * var(--vc-scale));margin:calc(-18px * var(--vc-scale)) 0 0 calc(-18px * var(--vc-scale));border-radius:50%;background:radial-gradient(circle at 35% 28%, #e6fbff, var(--vc-state) 45%, rgba(20,60,140,.85) 80%);box-shadow:0 0 18px var(--vc-state),0 0 42px rgba(80,170,255,.45);animation:vc-holo-breathe 3.6s ease-in-out infinite;pointer-events:none}
[data-vc-avatar][data-collapsed] .vc-holo-field{position:absolute;inset:0;width:100%;height:100%}
[data-vc-avatar][data-collapsed] .vc-stage,[data-vc-avatar][data-collapsed] .vc-orbit,[data-vc-avatar][data-collapsed] .vc-bubble,[data-vc-avatar][data-collapsed] .vc-partial,[data-vc-avatar][data-collapsed] .vc-mic-note,[data-vc-avatar][data-collapsed] .vc-notice,[data-vc-avatar][data-collapsed] .vc-hold-row,[data-vc-avatar][data-collapsed] .vc-receipt,[data-vc-avatar][data-collapsed] .vc-version{display:none!important}
[data-vc-avatar][data-collapsed] .vc-head{position:absolute;inset:0;width:100%;height:100%;min-height:0;margin:0;display:block;pointer-events:auto}
[data-vc-avatar][data-collapsed] .vc-label{display:none}
[data-vc-avatar][data-collapsed] .vc-head .vc-dot{position:absolute;top:5px;right:5px;z-index:2;width:7px;height:7px}
/* Settings sheet: a centered glass card over a dim scrim, independent of the avatar surface. */
[data-vc-avatar] .vc-sheet{position:fixed;inset:0;z-index:30;display:none;align-items:center;justify-content:center;padding:16px;background:transparent!important;overflow:auto;pointer-events:auto}
[data-vc-avatar] .vc-sheet[data-open="1"]{display:flex}
[data-vc-avatar] .vc-sheet-backdrop{position:absolute;inset:0;background:var(--vc-sheet-scrim, rgba(2,5,12,.55));backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);cursor:pointer}
[data-vc-avatar] .vc-sheet-card{position:relative;z-index:1;width:min(360px, 100%);max-height:min(82vh, 680px);overflow:auto;display:flex;flex-direction:column;gap:8px;padding:16px;border:0;border-radius:22px;background:linear-gradient(165deg, rgba(14,26,52,.97), rgba(5,10,22,.98));box-shadow:0 24px 70px rgba(0,0,0,.55),0 0 0 1px rgba(130,210,255,.12) inset,0 0 40px rgba(70,150,255,.12);backdrop-filter:blur(20px) saturate(140%);-webkit-backdrop-filter:blur(20px) saturate(140%);color:#e8eeff}
[data-vc-avatar] .vc-sheet-head{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:#dbe4ff;letter-spacing:.04em;margin-bottom:2px}
[data-vc-avatar] .vc-sheet-title{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
[data-vc-avatar] .vc-sheet-close{appearance:none;flex:none;width:24px;height:24px;padding:0;border-radius:50%;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#c3d0f7;font:600 12px/1 system-ui,sans-serif;cursor:pointer;display:grid;place-items:center}
[data-vc-avatar] .vc-sheet-close:hover{background:rgba(255,255,255,.14)}
[data-vc-avatar] .vc-settings-group{display:grid;gap:6px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.12)}
[data-vc-avatar] .vc-settings-heading{margin:0;color:#e8eeff;font:600 12px/1.4 system-ui,sans-serif}
[data-vc-avatar] .vc-field{display:flex;align-items:center;gap:7px;font-size:11px;color:#a9b8dd;min-height:24px}
[data-vc-avatar] .vc-field-label{flex:none;width:52px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
[data-vc-avatar] .vc-slot{appearance:none;flex:1 1 auto;min-width:0;height:24px;padding:0 6px;border-radius:8px;border:1px solid rgba(255,255,255,.16);background:var(--vc-field-bg, rgba(255,255,255,.06));color:#e8eeff;font:600 11px/1 system-ui,sans-serif;cursor:pointer}
[data-vc-avatar] .vc-slot:focus-visible{outline:2px solid var(--vc-btn-focus-ring, #9db4ff);outline-offset:1px}
[data-vc-avatar] .vc-speed{flex:1 1 auto;min-width:0;height:22px;margin:0;accent-color:var(--vc-accent-soft, #7d95ff);cursor:pointer}
[data-vc-avatar] .vc-speed-value{flex:none;width:38px;text-align:right;font-variant-numeric:tabular-nums;color:#dbe4ff}
[data-vc-avatar] .vc-pitch{flex:1 1 auto;min-width:0;height:22px;margin:0;accent-color:var(--vc-accent-soft, #7d95ff);cursor:pointer}
[data-vc-avatar] .vc-pitch-value{flex:none;width:58px;text-align:right;font-variant-numeric:tabular-nums;color:#dbe4ff}
[data-vc-avatar] .vc-presets{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
[data-vc-avatar] .vc-preset-hint{min-height:13px;font-size:10.5px;line-height:1.3;color:#a9b8dd}
[data-vc-avatar] .vc-voice-name{flex:1 1 auto;min-width:0;height:24px;padding:0 7px;border-radius:8px;border:1px solid rgba(255,255,255,.16);background:var(--vc-field-bg, rgba(255,255,255,.06));color:#e8eeff;font:500 11px/1 system-ui,sans-serif}
[data-vc-avatar] .vc-voice-name:focus{outline:none;border-color:rgba(157,180,255,.7)}
[data-vc-avatar] .vc-name{flex:1 1 auto;min-width:0;height:24px;padding:0 7px;border-radius:8px;border:1px solid rgba(255,255,255,.16);background:var(--vc-field-bg, rgba(255,255,255,.06));color:#e8eeff;font:500 11px/1 system-ui,sans-serif}
[data-vc-avatar] .vc-name[readonly]{opacity:.65;cursor:default}
[data-vc-avatar] .vc-name:focus{outline:none;border-color:rgba(157,180,255,.7)}
[data-vc-avatar] .vc-sheet-actions{display:flex;gap:6px;margin-top:2px}
[data-vc-avatar] .vc-sheet-actions .vc-btn{flex:1 1 0;padding:6px 0;text-align:center}
[data-vc-avatar] .vc-sheet-btn[data-kind="major"]{background:linear-gradient(180deg,var(--vc-accent-soft, #7d95ff),var(--vc-accent-strong, #4d6bfe));border-color:rgba(190,210,255,.4);color:#fff}
[data-vc-avatar] .vc-sheet-btn[data-kind="quiet"]{background:rgba(255,255,255,.04);color:var(--vc-text-muted, #9fb0d6)}
[data-vc-avatar] .vc-scale{flex:1 1 auto;min-width:0;height:22px;margin:0;accent-color:var(--vc-ui-accent, #6b85ff);cursor:pointer}
[data-vc-avatar] .vc-scale-value{flex:none;width:44px;text-align:right;font-variant-numeric:tabular-nums;color:#dbe4ff}
[data-vc-avatar] .vc-appearance-section{display:flex;flex-direction:column;gap:6px;margin-top:6px;padding-top:7px;border-top:1px solid rgba(255,255,255,.12)}
[data-vc-avatar] .vc-button-presets{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
[data-vc-avatar] .vc-color-swatch{appearance:none;width:22px;height:22px;padding:0;border-radius:50%;border:2px solid transparent;cursor:pointer;box-shadow:0 0 0 1px rgba(255,255,255,.18) inset}
[data-vc-avatar] .vc-color-swatch[aria-pressed="true"]{border-color:#fff;box-shadow:0 0 0 2px rgba(var(--vc-ui-accent-rgb),.45)}
[data-vc-avatar] .vc-color-input{flex:none;width:32px;height:24px;padding:0;border:1px solid rgba(255,255,255,.16);border-radius:8px;background:transparent;cursor:pointer}
[data-vc-avatar] .vc-view-row{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
[data-vc-avatar] .vc-view-row[hidden]{display:none}
[data-vc-avatar] .vc-view-chip{display:inline-flex;align-items:center;justify-content:center;width:auto;height:22px;padding:0 9px;border-radius:var(--vc-ui-radius, 11px);font-size:10.5px}
[data-vc-avatar] .vc-three-file{display:none}
[data-vc-avatar] .vc-three-hint{font-size:10px;line-height:1.45;color:rgba(214,230,255,.58);margin:0 0 2px}
[data-vc-avatar] .vc-three-hint[data-tone="error"]{color:#ffb3b3}
[data-vc-avatar] .vc-swap{animation:vc-swap .32s ease-out}
@keyframes vc-holo-float{0%,100%{transform:perspective(800px) rotateX(var(--vc-tilt-x,0deg)) rotateY(var(--vc-tilt-y,0deg)) translateY(3px) scale(1)}50%{transform:perspective(800px) rotateX(var(--vc-tilt-x,0deg)) rotateY(var(--vc-tilt-y,0deg)) translateY(-5px) scale(1.012)}}
@keyframes vc-holo-listen{0%,100%{transform:perspective(800px) rotateX(var(--vc-tilt-x,0deg)) rotateY(calc(var(--vc-tilt-y,0deg) - 3deg)) translateY(1px) scale(1)}50%{transform:perspective(800px) rotateX(var(--vc-tilt-x,0deg)) rotateY(calc(var(--vc-tilt-y,0deg) + 3deg)) translateY(-4px) scale(calc(1.01 + var(--vc-level,0) * .03))}}
@keyframes vc-holo-think{0%,100%{transform:perspective(800px) rotateX(var(--vc-tilt-x,0deg)) rotateY(calc(var(--vc-tilt-y,0deg) - 5deg)) translateY(0) scale(1)}50%{transform:perspective(800px) rotateX(calc(var(--vc-tilt-x,0deg) + 2deg)) rotateY(calc(var(--vc-tilt-y,0deg) + 5deg)) translateY(-3px) scale(1.01)}}
@keyframes vc-holo-speak{from{transform:perspective(800px) rotateX(var(--vc-tilt-x,0deg)) rotateY(var(--vc-tilt-y,0deg)) translateY(1px) scale(1)}to{transform:perspective(800px) rotateX(var(--vc-tilt-x,0deg)) rotateY(var(--vc-tilt-y,0deg)) translateY(-3px) scale(calc(1.012 + var(--vc-level,0) * .035))}}
@keyframes vc-holo-spin{from{transform:rotateX(72deg) rotateZ(0deg)}to{transform:rotateX(72deg) rotateZ(360deg)}}
@keyframes vc-holo-spin-rev{from{transform:rotateX(-66deg) rotateY(10deg) rotateZ(360deg)}to{transform:rotateX(-66deg) rotateY(10deg) rotateZ(0deg)}}
@keyframes vc-holo-sweep{from{background-position:0 0,0 -120%}to{background-position:0 0,0 120%}}
@keyframes vc-holo-breathe{0%,100%{opacity:.34;transform:scale(.96)}50%{opacity:.62;transform:scale(1.03)}}
@keyframes vc-mote{0%{opacity:0;transform:translateY(10px) scale(.6)}30%{opacity:.85}70%{opacity:.5}100%{opacity:0;transform:translateY(-20px) scale(1.15)}}
@keyframes vc-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.035)}}
@keyframes vc-swap{from{opacity:0;transform:translateY(6px) scale(.96)}to{opacity:1;transform:none}}
@keyframes vc-ripple{0%{opacity:calc(.22 + var(--vc-level, 0) * .55);transform:scale(calc(.82 + var(--vc-level, 0) * .16))}70%{opacity:0;transform:scale(calc(1.3 + var(--vc-level, 0) * .22))}100%{opacity:0;transform:scale(calc(1.3 + var(--vc-level, 0) * .22))}}
@keyframes vc-think{0%,100%{transform:translateY(0);opacity:.55}40%{transform:translateY(-6px);opacity:1}}
@keyframes vc-think-halo{0%,100%{opacity:.18;transform:scale(.96)}50%{opacity:.42;transform:scale(1.03)}}
@keyframes vc-work-spin{to{transform:rotate(360deg)}}
@keyframes vc-landed-flash{0%{opacity:.2}35%{opacity:.9}100%{opacity:.24}}
@keyframes vc-receipt-pop{0%{transform:scale(.9)}55%{transform:scale(1.06)}100%{transform:scale(1)}}
@keyframes vc-error-shake{0%,100%{transform:none}20%{transform:translateX(-4px)}40%{transform:translateX(3px)}60%{transform:translateX(-2px)}80%{transform:translateX(1px)}}
@keyframes vc-task-dot{0%,100%{opacity:.45}50%{opacity:1}}
@media (prefers-reduced-motion:reduce){[data-vc-avatar],[data-vc-avatar] *{animation:none!important;transition:none!important}}
@media (max-height:700px){[data-vc-avatar]{--vc-field-h:282px;--vc-orbit-r:112px;--vc-avatar-h:206px}}
`;
// -------------------------------------------------------------------- timers

// Kept module-wide so the test harness can assert that dispose() drains them.
const activeTimers = new Set();

function later(fn, ms) {
  const handle = setTimeout(() => {
    activeTimers.delete(handle);
    fn();
  }, ms);
  activeTimers.add(handle);
  return handle;
}

function cancel(handle) {
  if (handle === null || handle === undefined) return;
  clearTimeout(handle);
  activeTimers.delete(handle);
}

const styledDocuments = new WeakSet();

function ensureStyles(doc) {
  if (styledDocuments.has(doc)) return;
  styledDocuments.add(doc);
  const style = doc.createElement('style');
  style.setAttribute('data-vc-avatar-style', '');
  style.textContent = STYLE_TEXT;
  const host = doc.head || doc.body;
  if (host && typeof host.appendChild === 'function') host.appendChild(style);
}

// ---------------------------------------------------------------- component

function element(doc, tag, attrs, text) {
  const node = doc.createElement(tag);
  if (attrs) {
    for (const key of Object.keys(attrs)) node.setAttribute(key, String(attrs[key]));
  }
  if (text !== undefined) node.textContent = text;
  return node;
}

function truncateSubtitle(text) {
  const value = String(text === null || text === undefined ? '' : text);
  if (value.length <= SUBTITLE_MAX) return value;
  return value.slice(0, SUBTITLE_MAX).trimEnd() + '…';
}

export function createAvatar(options = {}) {
  const mount = options && options.mount;
  if (!mount || typeof mount.appendChild !== 'function') {
    throw new TypeError('createAvatar: options.mount must be an element');
  }
  const onAction = typeof options.onAction === 'function' ? options.onAction : null;
  const doc = mount.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc) throw new Error('createAvatar: no document available');

  ensureStyles(doc);

  // readStore 依赖 win；形象要在 picker 里出现，所以提前取。
  const win = (doc && doc.defaultView) || null;
  let face = readFace();
  let avatarScale = readAvatarScale();
  let buttonStyle = readButtonStyle();
  let faceChip = null;

  // Keep the widget's own default on the whale; the product passes 'core' explicitly.
  const initial = resolveCharacter(options.character === undefined || options.character === null ? 'whale' : options.character, face);

  const root = element(doc, 'div', {
    'data-vc-avatar': '',
    'data-state': 'idle',
    'data-orbit': '0',
    'data-character': initial.id,
    role: 'region',
    'aria-label': initial.name + '语音管家',
  });

  const panel = element(doc, 'div', { class: 'vc-panel' });
  const head = element(doc, 'div', { class: 'vc-head' });
  const dot = element(doc, 'span', { class: 'vc-dot', 'aria-hidden': 'true' });
  const label = element(doc, 'span', { class: 'vc-label' }, initial.labels.idle);

  // Keep the default core selectable after switching to another avatar.
  const picker = element(doc, 'div', { class: 'vc-picker', role: 'group', 'aria-label': '切换形象' });
  const chips = [resolveCharacter('core'), ...listCharacters()].map((entry) => {
    const chip = element(doc, 'button', {
      class: 'vc-chip',
      type: 'button',
      'data-character': entry.id,
      'aria-pressed': entry.id === initial.id ? 'true' : 'false',
      'aria-label': entry.name,
      title: entry.name + ' · ' + entry.tagline,
    }, entry.name);
    if (typeof chip.addEventListener === 'function') {
      chip.addEventListener('click', () => selectCharacter(entry.id, true));
    }
    picker.appendChild(chip);
    return { id: entry.id, node: chip };
  });

  const addChip = element(doc, 'button', {
    class: 'vc-chip vc-add',
    type: 'button',
    'aria-label': '添加自定义形象',
    title: '添加自定义形象',
  }, '＋');
  if (typeof addChip.addEventListener === 'function') {
    addChip.addEventListener('click', () => openFacePicker());
  }
  picker.appendChild(addChip);

  const fileInput = element(doc, 'input', {
    class: 'vc-file',
    type: 'file',
    accept: 'image/*',
    'aria-hidden': 'true',
    tabindex: '-1',
  });
  const threeInput = element(doc, 'input', {
    class: 'vc-three-file',
    type: 'file',
    accept: 'image/*',
    multiple: 'multiple',
    'aria-hidden': 'true',
    tabindex: '-1',
  });

  // 自定义形象 chip 排在 ＋ 前；卸载/重排不依赖 insertBefore，离线 stub 也能用。
  function mountFaceChip() {
    if (!face) return;
    if (!faceChip) {
      faceChip = element(doc, 'button', {
        class: 'vc-chip',
        type: 'button',
        'data-character': CUSTOM_CHARACTER_ID,
        'aria-pressed': initial.id === CUSTOM_CHARACTER_ID ? 'true' : 'false',
        'aria-label': face.name,
        title: face.name + ' · 自定义形象',
      }, face.name);
      if (typeof faceChip.addEventListener === 'function') {
        faceChip.addEventListener('click', () => selectCharacter(CUSTOM_CHARACTER_ID, true));
      }
      chips.push({ id: CUSTOM_CHARACTER_ID, node: faceChip });
    } else {
      faceChip.textContent = face.name;
      faceChip.setAttribute('aria-label', face.name);
      faceChip.setAttribute('title', face.name + ' · 自定义形象');
    }
    if (typeof picker.removeChild === 'function') {
      if (faceChip.parentNode === picker) picker.removeChild(faceChip);
      picker.removeChild(addChip);
    }
    picker.appendChild(faceChip);
    picker.appendChild(addChip);
  }
  if (face) mountFaceChip();

  // 对话 / 听写: one microphone feed, two destinations. The switch is a button rather
  // than a setting so the current mode is always on screen.
  const modeButton = element(doc, 'button', {
    class: 'vc-mode',
    type: 'button',
    'data-mode': options.mode === 'dictation' ? 'dictation' : 'call',
    title: '切换 对话 / 听写',
  }, options.mode === 'dictation' ? '听写' : '对话');
  if (typeof modeButton.addEventListener === 'function') {
    modeButton.addEventListener('click', () => {
      const next = (modeButton.getAttribute('data-mode') === 'dictation') ? 'call' : 'dictation';
      if (onAction) onAction('mode', next);
    });
  }

  // 设置抽屉的入口：一个齿轮，放在模式按钮和收起按钮之间。
  const gearButton = element(doc, 'button', {
    class: 'vc-gear',
    type: 'button',
    'aria-expanded': 'false',
    'aria-label': '声音与形象设置',
    title: '声音与形象设置',
  }, '\u2699');

  // 任务视图入口：跟齿轮同款圆按钮，有活时右上角亮一颗点。
  const tasksButton = element(doc, 'button', {
    class: 'vc-gear vc-tasks',
    type: 'button',
    'data-busy': '0',
    'aria-label': '任务视图',
    title: '任务视图：语音派出去的活走到哪一步了',
  }, '\u25a6');
  if (typeof tasksButton.addEventListener === 'function') {
    tasksButton.addEventListener('click', () => {
      if (onAction) onAction('tasks');
    });
  }

  // Fold / unfold. Kept in the head so the same gesture that drags also hides it.
  const minButton = element(doc, 'button', {
    class: 'vc-min',
    type: 'button',
    'aria-expanded': 'true',
    'aria-label': '收起看板娘',
    title: '收起看板娘',
  }, '\u2212');

  const actions = element(doc, 'div', { class: 'vc-actions' });
  const startButton = element(doc, 'button', { class: 'vc-btn vc-start', type: 'button' }, '开始通话');
  const endButton = element(doc, 'button', { class: 'vc-btn vc-end', type: 'button' }, '结束');
  const receipt = element(doc, 'div', {
    class: 'vc-receipt',
    'data-state': 'idle',
    role: 'status',
    'aria-live': 'polite',
  });
  actions.appendChild(startButton);
  actions.appendChild(endButton);

  // 版本徽标：只在宿主说有新版本时显示，默认完全隐藏（面板本身很窄）。
  // 本插件在插件中心里的包名：更新入口据此跳到对应详情页。
  const PKG = 'dsh-voice-companion-feahter';

  // 「新版本」徽标点击：优先跳到插件中心里本插件的详情页，由插件中心完成
  // 下载与安装；拿不到 pluginNavigation（旧版核心）时退回 href 主页。
  function openInPluginCenter() {
    // avatar.js 也能被 node 测试单独 import，那里没有 index.js 的 runtime。
    const ctx = typeof runtime !== 'undefined' && runtime ? runtime.ctx : null;
    if (!ctx || typeof ctx.get !== 'function') return false;
    try {
      const nav = ctx.get('pluginNavigation');
      if (nav && typeof nav.openBundle === 'function') {
        nav.openBundle(PKG);
        return true;
      }
    } catch (_error) {}
    return false;
  }

  const versionLink = element(doc, 'a', {
    class: 'vc-version',
    href: 'https://github.com/Feahter/dsh-plugins',
    target: '_blank',
    rel: 'noreferrer',
    'data-visible': '0',
    'aria-hidden': 'true',
    tabindex: '-1',
  });
  const versionLabel = element(doc, 'span', { class: 'vc-version-label' });
  const versionNumber = element(doc, 'span', { class: 'vc-version-number' });
  versionLink.appendChild(versionLabel);
  versionLink.appendChild(versionNumber);
  versionLink.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (openInPluginCenter()) event.preventDefault();
  });

  // Why the microphone is needed, always visible before the first permission
  // prompt. A denied/busy/unavailable mic turns this into the notice below.
  const micNote = element(doc, 'div', {
    class: 'vc-mic-note',
  }, '麦克风仅在本机识别，音频不出机器 · Mic audio stays on this device.');

  // Degradation banner: hotkey binding failures and microphone recovery steps.
  // Hidden until there is something actionable to say, so the panel keeps its
  // normal height when everything works.
  const notice = element(doc, 'div', {
    class: 'vc-notice',
    'data-visible': '0',
    'data-level': 'info',
    role: 'status',
    'aria-live': 'polite',
  });

  // In-app replacement for the hotkey. Keyboard/mouse hold, release to send.
  const holdRow = element(doc, 'div', { class: 'vc-hold-row', 'data-visible': '0' });
  const holdButton = element(doc, 'button', {
    class: 'vc-btn vc-hold',
    type: 'button',
    'aria-label': '按住说话 / Hold to talk',
    title: '按住说话 / Hold to talk',
  }, '按住说话');
  holdRow.appendChild(holdButton);
  holdRow.appendChild(element(doc, 'span', { class: 'vc-hold-hint' }, '松开结束 / release to send'));
  head.appendChild(dot);
  head.appendChild(label);

  // Controls live on an orbit around the avatar and only appear on hover, focus,
  // tap, or while a call is active. The status line stays unobtrusive underneath.
  const orbit = element(doc, 'div', {
    class: 'vc-orbit',
    role: 'group',
    'aria-label': '语音操作',
  });
  orbit.appendChild(actions);
  orbit.appendChild(modeButton);
  orbit.appendChild(gearButton);
  orbit.appendChild(tasksButton);
  orbit.appendChild(minButton);
  orbit.appendChild(versionLink);

  const stage = element(doc, 'div', { class: 'vc-stage' });
  const holoHit = element(doc, 'div', {
    class: 'vc-holo-hit',
    role: 'button',
    tabindex: '0',
    'aria-label': '展开语音操作',
    'aria-expanded': 'false',
  });

  // Hologram furniture: aura, projection cone, emitter base, orbit rings and motes.
  const holo = element(doc, 'div', { class: 'vc-holo', 'aria-hidden': 'true' });
  holo.appendChild(element(doc, 'span', { class: 'vc-holo-aura' }));
  holo.appendChild(element(doc, 'span', { class: 'vc-holo-beam' }));
  holo.appendChild(element(doc, 'span', { class: 'vc-holo-base' }));
  holo.appendChild(element(doc, 'span', { class: 'vc-holo-ring vc-holo-ring-a' }));
  holo.appendChild(element(doc, 'span', { class: 'vc-holo-ring vc-holo-ring-b' }));
  holo.appendChild(element(doc, 'span', { class: 'vc-holo-ring vc-holo-ring-c' }));
  const motes = element(doc, 'span', { class: 'vc-holo-motes' });
  for (let i = 0; i < 10; i += 1) motes.appendChild(element(doc, 'i'));
  holo.appendChild(motes);

  const holoField = element(doc, 'div', { class: 'vc-holo-field' });
  const ripple1 = element(doc, 'span', { class: 'vc-ripple vc-ripple-1', 'aria-hidden': 'true' });
  const ripple2 = element(doc, 'span', { class: 'vc-ripple vc-ripple-2', 'aria-hidden': 'true' });
  const dots = element(doc, 'div', { class: 'vc-dots', 'aria-hidden': 'true' });
  dots.appendChild(element(doc, 'i'));
  dots.appendChild(element(doc, 'i'));
  dots.appendChild(element(doc, 'i'));

  const fishWrap = element(doc, 'div', { class: 'vc-fish' });
  const coreLayer = element(doc, 'div', { class: 'vc-core-layer', 'data-hidden': '1', 'aria-hidden': 'true' });

  stage.appendChild(holo);
  stage.appendChild(holoHit);
  stage.appendChild(ripple1);
  stage.appendChild(ripple2);
  stage.appendChild(dots);
  stage.appendChild(coreLayer);
  stage.appendChild(fishWrap);
  holoField.appendChild(stage);
  holoField.appendChild(orbit);

  const bubble = element(doc, 'div', { class: 'vc-bubble', 'data-role': 'assistant', 'aria-live': 'polite' });
  const partial = element(doc, 'div', { class: 'vc-partial', 'aria-live': 'polite' });

  // 设置抽屉：声音槽、语速、名字、换图/移除。纯 createElement + setAttribute，
  // 不碰 innerHTML / querySelector，离线 stub 与真实浏览器走同一条路径。
  const sheet = element(doc, 'div', {
    class: 'vc-sheet',
    'data-open': '0',
    role: 'dialog',
    'aria-label': SHEET_TITLE,
    'aria-hidden': 'true',
  });
  const backdrop = element(doc, 'div', { class: 'vc-sheet-backdrop', 'aria-hidden': 'true' });
  const sheetCard = element(doc, 'div', { class: 'vc-sheet-card' });

  const sheetHead = element(doc, 'div', { class: 'vc-sheet-head' });
  sheetHead.appendChild(element(doc, 'span', { class: 'vc-sheet-title' }, SHEET_TITLE));
  const closeButton = element(doc, 'button', {
    class: 'vc-sheet-close',
    type: 'button',
    'aria-label': '关闭设置',
    title: '关闭设置',
  }, '\u00d7');
  sheetHead.appendChild(closeButton);
  sheetCard.appendChild(sheetHead);

  const appearance = element(doc, 'section', { class: 'vc-settings-group', 'aria-label': '形象' });
  appearance.appendChild(element(doc, 'h3', { class: 'vc-settings-heading' }, '形象'));
  appearance.appendChild(picker);
  sheetCard.appendChild(appearance);

  const voiceSection = element(doc, 'section', { class: 'vc-settings-group', 'aria-label': '声音' });
  voiceSection.appendChild(element(doc, 'h3', { class: 'vc-settings-heading' }, '声音'));

  // 音色预设列表：点 chip 一步切换并立刻生效；存为新音色后自动激活。
  // 列表在 syncPresets 里按 localStorage 重建，所以重启、刷新后仍是同一份。
  const presetRow = element(doc, 'div', { class: 'vc-presets', role: 'group', 'aria-label': '我的音色' });
  voiceSection.appendChild(presetRow);

  const presetNameField = element(doc, 'label', { class: 'vc-field' });
  presetNameField.appendChild(element(doc, 'span', { class: 'vc-field-label' }, '音色名'));
  const presetNameInput = element(doc, 'input', {
    class: 'vc-voice-name',
    type: 'text',
    maxlength: String(PRESET_NAME_MAX),
    placeholder: '给这套声音起个名字',
    'aria-label': '音色名称',
  });
  presetNameField.appendChild(presetNameInput);
  voiceSection.appendChild(presetNameField);

  const slotSelects = Object.create(null);
  for (const slot of VOICE_SLOTS) {
    const field = element(doc, 'label', { class: 'vc-field' });
    field.appendChild(element(doc, 'span', { class: 'vc-field-label' }, SLOT_LABELS[slot] || slot));
    const select = element(doc, 'select', {
      class: 'vc-slot',
      'data-slot': slot,
      'aria-label': SLOT_LABELS[slot] || slot,
    });
    for (const voice of VOICE_OPTIONS) {
      select.appendChild(element(doc, 'option', { value: voice.id }, voice.label));
    }
    slotSelects[slot] = select;
    field.appendChild(select);
    voiceSection.appendChild(field);
  }

  const speedField = element(doc, 'label', { class: 'vc-field' });
  speedField.appendChild(element(doc, 'span', { class: 'vc-field-label' }, '语速'));
  const speedInput = element(doc, 'input', {
    class: 'vc-speed',
    type: 'range',
    min: String(SPEED_MIN),
    max: String(SPEED_MAX),
    step: '0.05',
    'aria-label': '语速',
  });
  const speedValue = element(doc, 'span', { class: 'vc-speed-value' }, '×1.00');
  speedField.appendChild(speedInput);
  speedField.appendChild(speedValue);
  voiceSection.appendChild(speedField);

  // 上游 TTS 不接收音调参数；这里用播放端的 detune 做半音偏移，独立于语速。
  const pitchField = element(doc, 'label', { class: 'vc-field' });
  pitchField.appendChild(element(doc, 'span', { class: 'vc-field-label' }, '音调'));
  const pitchInput = element(doc, 'input', {
    class: 'vc-pitch',
    type: 'range',
    min: String(PITCH_MIN),
    max: String(PITCH_MAX),
    step: '0.5',
    'aria-label': '音调（半音）',
  });
  const pitchValue = element(doc, 'span', { class: 'vc-pitch-value' }, '0.0 半音');
  pitchField.appendChild(pitchInput);
  pitchField.appendChild(pitchValue);
  voiceSection.appendChild(pitchField);

  const nameField = element(doc, 'label', { class: 'vc-field' });
  nameField.appendChild(element(doc, 'span', { class: 'vc-field-label' }, '名字'));
  const nameInput = element(doc, 'input', {
    class: 'vc-name',
    type: 'text',
    maxlength: '12',
    'aria-label': '形象名字',
  });
  nameField.appendChild(nameInput);
  appearance.appendChild(nameField);

  const scaleField = element(doc, 'label', { class: 'vc-field' });
  scaleField.appendChild(element(doc, 'span', { class: 'vc-field-label' }, '大小'));
  const scaleInput = element(doc, 'input', {
    class: 'vc-scale',
    type: 'range',
    min: String(Math.round(AVATAR_SCALE_MIN * 100)),
    max: String(Math.round(AVATAR_SCALE_MAX * 100)),
    step: String(Math.round(AVATAR_SCALE_STEP * 100)),
    'aria-label': '看板娘大小比例',
    title: '按比例缩放看板娘',
  });
  const scaleValue = element(doc, 'span', { class: 'vc-scale-value' }, '100%');
  scaleField.appendChild(scaleInput);
  scaleField.appendChild(scaleValue);
  appearance.appendChild(scaleField);

  const faceField = element(doc, 'div', { class: 'vc-field' });
  const changeFaceButton = element(doc, 'button', {
    class: 'vc-btn vc-change-face',
    type: 'button',
    'data-kind': 'quiet',
  }, '换一张图');
  const removeFaceButton = element(doc, 'button', {
    class: 'vc-btn vc-remove-face',
    type: 'button',
    'data-kind': 'quiet',
    hidden: 'hidden',
  }, '移除自定义形象');
  const threeViewButton = element(doc, 'button', {
    class: 'vc-btn vc-three-upload',
    type: 'button',
    'data-kind': 'quiet',
    title: THREE_VIEW_HINT,
  }, '上传三视图');
  faceField.appendChild(changeFaceButton);
  faceField.appendChild(threeViewButton);
  faceField.appendChild(removeFaceButton);
  const threeHint = element(doc, 'div', {
    class: 'vc-three-hint',
    'aria-live': 'polite',
  }, THREE_VIEW_HINT);
  appearance.appendChild(faceField);
  appearance.appendChild(threeHint);

  const viewRow = element(doc, 'div', {
    class: 'vc-view-row',
    role: 'group',
    'aria-label': '自定义形象视图',
    hidden: 'hidden',
  });
  viewRow.appendChild(element(doc, 'span', { class: 'vc-field-label' }, '视图'));
  const viewChips = [];
  for (const view of FACE_VIEWS) {
    const chip = element(doc, 'button', {
      class: 'vc-chip vc-view-chip',
      type: 'button',
      'data-view': view.id,
      'aria-pressed': 'false',
      title: '显示' + view.label,
    }, view.label);
    if (typeof chip.addEventListener === 'function') {
      chip.addEventListener('click', () => activateFaceView(view.id));
    }
    viewChips.push(chip);
    viewRow.appendChild(chip);
  }
  appearance.appendChild(viewRow);

  const sheetActions = element(doc, 'div', { class: 'vc-sheet-actions' });
  const previewButton = element(doc, 'button', {
    class: 'vc-btn vc-preview',
    type: 'button',
    'data-kind': 'quiet',
  }, '试听');
  const saveButton = element(doc, 'button', {
    class: 'vc-btn vc-save',
    type: 'button',
    'data-kind': 'major',
  }, '保存');
  const saveAsButton = element(doc, 'button', {
    class: 'vc-btn vc-preset-save',
    type: 'button',
    'data-kind': 'major',
  }, '存为新音色');
  const resetButton = element(doc, 'button', {
    class: 'vc-btn vc-reset',
    type: 'button',
    'data-kind': 'quiet',
  }, '重置声音');
  sheetActions.appendChild(previewButton);
  sheetActions.appendChild(saveButton);
  sheetActions.appendChild(saveAsButton);
  sheetActions.appendChild(resetButton);
  voiceSection.appendChild(sheetActions);
  const presetHint = element(doc, 'div', { class: 'vc-preset-hint', 'aria-live': 'polite' });
  voiceSection.appendChild(presetHint);
  sheetCard.appendChild(voiceSection);

  // 听写：上下文纠错开关。它会改写用户刚说出来的字，所以既要放在设置里、
  // 随时能关，也要在按钮上直接显示当前状态；默认开，因为只有和最近几轮对话
  // 同音的候选才会被替换，不是自由发挥。
  const dictationSection = element(doc, 'section', { class: 'vc-settings-group', 'aria-label': '听写' });
  dictationSection.appendChild(element(doc, 'h3', { class: 'vc-settings-heading' }, '听写'));
  const contextField = element(doc, 'div', { class: 'vc-field' });
  const contextToggle = element(doc, 'button', {
    class: 'vc-btn vc-context',
    type: 'button',
    'data-kind': 'quiet',
    'data-on': options.contextCorrection === false ? '0' : '1',
    title: '结合最近几轮对话，自动修正同音字、人名和产品名',
  }, options.contextCorrection === false ? '上下文纠错 · 关' : '上下文纠错 · 开');
  if (typeof contextToggle.addEventListener === 'function') {
    contextToggle.addEventListener('click', () => {
      const next = contextToggle.getAttribute('data-on') !== '1';
      if (onAction) onAction('context-correction', next);
    });
  }
  contextField.appendChild(contextToggle);
  contextField.appendChild(element(doc, 'span', { class: 'vc-field-label' }, '按最近几轮对话修正同音字、人名、产品名'));
  dictationSection.appendChild(contextField);
  sheetCard.appendChild(dictationSection);

  // 按钮样式：主色 / 圆角 / 尺寸，直接改 CSS 变量，立即生效并自动保存。
  const styleSection = element(doc, 'div', {
    class: 'vc-appearance-section',
    'data-role': 'button-style',
  });
  styleSection.appendChild(element(doc, 'h3', { class: 'vc-settings-heading' }, '按钮样式'));

  const colorField = element(doc, 'div', { class: 'vc-field' });
  colorField.appendChild(element(doc, 'span', { class: 'vc-field-label' }, '主色'));
  const colorPresets = element(doc, 'div', {
    class: 'vc-button-presets',
    role: 'group',
    'aria-label': '按钮主色',
  });
  const colorSwatches = [];
  for (const preset of BUTTON_COLOR_PRESETS) {
    const swatch = element(doc, 'button', {
      class: 'vc-color-swatch',
      type: 'button',
      'data-color': preset.value,
      'aria-label': preset.label,
      'aria-pressed': 'false',
      title: preset.label,
      style: 'background:' + preset.value,
    });
    if (typeof swatch.addEventListener === 'function') {
      swatch.addEventListener('click', () => setButtonColor(preset.value));
    }
    colorSwatches.push(swatch);
    colorPresets.appendChild(swatch);
  }
  colorField.appendChild(colorPresets);
  const colorInput = element(doc, 'input', {
    class: 'vc-color-input',
    type: 'color',
    'aria-label': '自定义按钮颜色',
    title: '自定义按钮颜色',
  });
  colorField.appendChild(colorInput);
  styleSection.appendChild(colorField);

  const radiusField = element(doc, 'label', { class: 'vc-field' });
  radiusField.appendChild(element(doc, 'span', { class: 'vc-field-label' }, '圆角'));
  const radiusInput = element(doc, 'input', {
    class: 'vc-radius',
    type: 'range',
    min: '0',
    max: '50',
    step: '1',
    'aria-label': '按钮圆角',
  });
  const radiusValue = element(doc, 'span', { class: 'vc-scale-value' }, '50%');
  radiusField.appendChild(radiusInput);
  radiusField.appendChild(radiusValue);
  styleSection.appendChild(radiusField);

  const buttonSizeField = element(doc, 'label', { class: 'vc-field' });
  buttonSizeField.appendChild(element(doc, 'span', { class: 'vc-field-label' }, '按钮'));
  const buttonSizeInput = element(doc, 'input', {
    class: 'vc-button-size',
    type: 'range',
    min: '32',
    max: '56',
    step: '1',
    'aria-label': '按钮尺寸',
  });
  const buttonSizeValue = element(doc, 'span', { class: 'vc-scale-value' }, '42px');
  buttonSizeField.appendChild(buttonSizeInput);
  buttonSizeField.appendChild(buttonSizeValue);
  styleSection.appendChild(buttonSizeField);
  sheetCard.appendChild(styleSection);

  sheet.appendChild(backdrop);
  sheet.appendChild(sheetCard);

  let sheetTimer = null;
  let sheetOpen = false;

  panel.appendChild(holoField);
  panel.appendChild(head);
  panel.appendChild(bubble);
  panel.appendChild(partial);
  panel.appendChild(micNote);
  panel.appendChild(notice);
  panel.appendChild(holdRow);
  panel.appendChild(receipt);
  panel.appendChild(sheet);
  root.appendChild(panel);
  root.appendChild(fileInput);
  root.appendChild(threeInput);
  if (typeof fileInput.addEventListener === 'function') {
    fileInput.addEventListener('change', onFaceChosen);
  }
  if (typeof threeInput.addEventListener === 'function') {
    threeInput.addEventListener('change', onThreeChosen);
  }
  mount.appendChild(root);

  // The 3D core mounts after the stage is in the DOM so it can measure. It is
  // created defensively: a headless DOM or blocked WebGL just downgrades.
  let core3d = null;
  try {
    const reducedMotion = !!(win && typeof win.matchMedia === 'function'
      && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
    core3d = createCore3D({
      doc,
      win,
      mount: coreLayer,
      quality: 'auto',
      reducedMotion,
    });
  } catch (_error) {
    core3d = null;
  }

  let state = 'idle';
  let blinkTimer = null;
  let landedTimer = null;
  let disposed = false;
  let art = null;
  let receiptTitle = '';

  function clearStage() {
    while (fishWrap.children.length > 0) fishWrap.removeChild(fishWrap.children[0]);
  }

  function applyCharacter(id, animate) {
    const next = renderCharacter(doc, id, face);
    clearStage();
    if (animate) {
      const base = next.svg.getAttribute('class') || '';
      next.svg.setAttribute('class', base + ' vc-swap');
      // 一次性动画结束后摘掉 class，否则它会压住 idle 的呼吸/摇摆。
      if (typeof next.svg.addEventListener === 'function') {
        next.svg.addEventListener('animationend', () => {
          const current = next.svg.getAttribute('class') || '';
          next.svg.setAttribute('class', current.replace(/\s+vc-swap\b/, ''));
        }, { once: true });
      }
    }
    fishWrap.appendChild(next.svg);
    art = next;
    const isCore = next.id === 'core';
    fishWrap.style.display = isCore ? 'none' : '';
    const faceSrc = next.svg && typeof next.svg.getAttribute === 'function' ? next.svg.getAttribute('src') : '';
    if (fishWrap.style && typeof fishWrap.style.setProperty === 'function') {
      fishWrap.style.setProperty('--vc-face-url', faceSrc ? 'url("' + faceSrc + '")' : 'none');
    }
    root.setAttribute('data-holo', isCore ? 'core' : 'image');
    coreLayer.setAttribute('data-hidden', isCore ? '0' : '1');
    if (isCore && core3d) core3d.resize();
    root.setAttribute('data-character', next.id);
    root.setAttribute('aria-label', next.name + '语音管家');
    label.textContent = next.labels[state];
    for (const chip of chips) {
      chip.node.setAttribute('aria-pressed', chip.id === next.id ? 'true' : 'false');
      chip.node.setAttribute('data-selected', chip.id === next.id ? '1' : '0');
    }
    return next;
  }

  function characterId() {
    return art ? art.id : initial.id;
  }

  // Swaps the stage to another character. `notify` is only true for a real user
  // click, so restoring a saved character never fires onAction.
  function selectCharacter(id, notify) {
    if (disposed) return characterId();
    const wanted = resolveCharacter(id, face).id;
    if (art && art.id === wanted) return wanted;
    applyCharacter(wanted, true);
    if (notify && onAction) onAction('character', wanted);
    if (state !== 'speaking') setMouth(0);
    return wanted;
  }

  function cycleCharacter(notify) {
    return selectCharacter(nextCharacterId(characterId()), notify !== false);
  }

  let holding = false;
  const beginHold = (event) => {
    if (disposed || holding) return;
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    holding = true;
    if (onAction) onAction('hold-start');
  };
  const endHold = (event) => {
    if (!holding) return;
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    holding = false;
    if (onAction) onAction('hold-end');
  };
  if (typeof holdButton.addEventListener === 'function') {
    holdButton.addEventListener('pointerdown', beginHold);
    holdButton.addEventListener('pointerup', endHold);
    holdButton.addEventListener('pointercancel', endHold);
    holdButton.addEventListener('pointerleave', endHold);
    holdButton.addEventListener('keydown', (event) => {
      if (!event || event.repeat) return;
      if (event.key === ' ' || event.key === 'Enter' || event.code === 'Space') beginHold(event);
    });
    holdButton.addEventListener('keyup', (event) => {
      if (!event) return;
      if (event.key === ' ' || event.key === 'Enter' || event.code === 'Space') endHold(event);
    });
  }

  const handleStart = () => {
    if (!disposed && onAction) onAction('start');
  };
  const handleEnd = () => {
    if (!disposed && onAction) onAction('end');
  };
  if (typeof startButton.addEventListener === 'function') {
    startButton.addEventListener('click', handleStart);
  }
  if (typeof endButton.addEventListener === 'function') {
    endButton.addEventListener('click', handleEnd);
  }

  // ------------------------------------------------------------ window state
  // The panel sits on top of the app, so it has to get out of the way: drag it by
  // the head, fold it to a pill, and remember both facts for next launch.
  const POS_KEY = 'dsh.voice-companion.pos';
  const FOLD_KEY = 'dsh.voice-companion.collapsed';

  function readStore(key) {
    try {
      if (win && win.localStorage) return win.localStorage.getItem(key);
      if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
    } catch (error) { /* private mode or quota: position is a nicety, not a need */ }
    return null;
  }

  function writeStore(key, value) {
    try {
      if (win && win.localStorage) { win.localStorage.setItem(key, value); return; }
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
    } catch (error) { /* ignore */ }
  }

  // ------------------------------------------------------------- custom face
  // face 存 localStorage：{name, src} 或 {name, src, views:{front,side,back}, view}。
  // 所有 src 只收 dataURL，挡掉远程和脚本 URL。
  function cleanFaceSrc(value) {
    return typeof value === 'string' && /^data:image\//.test(value) ? value : '';
  }

  function parseFace(raw) {
    if (!raw) return null;
    try {
      const value = JSON.parse(raw);
      if (!value || typeof value !== 'object') return null;
      const views = {};
      if (value.views && typeof value.views === 'object') {
        for (const id of FACE_VIEW_IDS) {
          const src = cleanFaceSrc(value.views[id]);
          if (src) views[id] = src;
        }
      }
      const hasViews = Object.keys(views).length > 0;
      let view = hasViews && FACE_VIEW_IDS.includes(value.view) ? value.view : 'front';
      if (hasViews && !views[view]) {
        const fallback = FACE_VIEW_IDS.find((id) => views[id]);
        if (fallback) view = fallback;
      }
      let src = hasViews && views[view] ? views[view] : cleanFaceSrc(value.src);
      if (!src) src = views.front || '';
      if (!src) return null;
      const name = typeof value.name === 'string' && value.name.trim() ? value.name.trim() : FACE_NAME;
      return hasViews ? { name, src, views, view } : { name, src };
    } catch (error) {
      return null;
    }
  }

  function readFace() {
    return parseFace(readStore(FACE_KEY));
  }

  function readAvatarScale() {
    try {
      return parseAvatarScale(readStore(SCALE_STORE_KEY));
    } catch (error) {
      return AVATAR_SCALE_DEFAULT;
    }
  }

  function readButtonStyle() {
    return parseButtonStyle(readStore(BUTTON_STORE_KEY));
  }

  function openFacePicker() {
    if (disposed || !fileInput || typeof fileInput.click !== 'function') return;
    fileInput.click();
  }

  function notifyFace(message) {
    setSubtitle(message);
    // 设置抽屉打开时气泡被遮罩压住，错误必须写到抽屉里看得见的位置。
    if (sheetOpen) {
      threeHint.textContent = message;
      threeHint.setAttribute('data-tone', 'error');
      if (typeof threeHint.scrollIntoView === 'function') {
        try { threeHint.scrollIntoView({ block: 'nearest' }); } catch (error) { /* 老浏览器忽略参数 */ }
      }
    }
    if (onAction) onAction('face', { action: 'error', message });
  }

  function faceFileTooBig(file) {
    return !!(file && Number.isFinite(file.size) && file.size > FACE_FILE_MAX_BYTES);
  }

  function faceTooManyPixels(width, height) {
    return width > FACE_IMAGE_MAX_DIM || height > FACE_IMAGE_MAX_DIM;
  }

  function byteLength(value) {
    const text = String(value || '');
    if (typeof TextEncoder !== 'undefined') {
      try { return new TextEncoder().encode(text).length; } catch (error) { /* 回落字符数 */ }
    }
    return text.length;
  }

  function readImageFile(file, done) {
    if (!file) { done(new Error('图片读取失败')); return; }
    const Reader = (win && win.FileReader) || (typeof FileReader !== 'undefined' ? FileReader : null);
    if (!Reader) { done(new Error('当前环境不支持读取图片')); return; }
    try {
      const reader = new Reader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (/^data:image\//.test(result)) done(null, result);
        else done(new Error('图片读取失败'));
      };
      reader.onerror = () => done(new Error('图片读取失败'));
      reader.readAsDataURL(file);
    } catch (error) {
      done(error instanceof Error ? error : new Error('图片读取失败'));
    }
  }

  function encodeFace(canvas) {
    const attempts = [['image/webp', FACE_QUALITY], ['image/png'], ['image/jpeg', FACE_QUALITY]];
    for (const attempt of attempts) {
      try {
        const data = canvas.toDataURL(attempt[0], attempt[1]);
        if (typeof data === 'string' && /^data:image\//.test(data)) return data;
      } catch (error) { /* 换下一种格式 */ }
    }
    return null;
  }

  // 没有 canvas/Image（测试 stub、极端隐私模式）时保留原图，由调用方统一查体积。
  function shrinkImage(dataUrl, done) {
    let canvas = null;
    let ctx = null;
    try {
      canvas = doc.createElement('canvas');
      ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    } catch (error) {
      canvas = null;
      ctx = null;
    }
    const ImageCtor = (win && win.Image) || (typeof Image !== 'undefined' ? Image : null);
    if (!canvas || !ctx || !ImageCtor) { done(null, dataUrl); return; }
    let image;
    try {
      image = new ImageCtor();
    } catch (error) {
      done(null, dataUrl);
      return;
    }
    image.onload = () => {
      try {
        const width = Number(image.naturalWidth || image.width) || 0;
        const height = Number(image.naturalHeight || image.height) || 0;
        if (!width || !height) { done(null, dataUrl); return; }
        if (faceTooManyPixels(width, height)) { done(new Error(FACE_IMAGE_TOO_BIG)); return; }
        const scale = Math.min(1, FACE_MAX_EDGE / Math.max(width, height));
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        done(null, encodeFace(canvas) || dataUrl);
      } catch (error) {
        done(null, dataUrl);
      }
    };
    image.onerror = () => done(new Error('图片解码失败'));
    image.src = dataUrl;
  }

  // ---- 三视图：本地拆成正面/侧面/背面，去底、裁剪、缩到 512px 内再存。
  function createFaceCanvas(width, height) {
    try {
      const canvas = doc.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width));
      canvas.height = Math.max(1, Math.round(height));
      const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
      return ctx ? { canvas, ctx } : null;
    } catch (error) {
      return null;
    }
  }

  function decodeFaceImage(dataUrl, done) {
    const ImageCtor = (win && win.Image) || (typeof Image !== 'undefined' ? Image : null);
    if (!ImageCtor) { done(new Error('当前环境不能处理三视图')); return; }
    let image = null;
    try { image = new ImageCtor(); } catch (error) { done(new Error('图片解码失败')); return; }
    image.onload = () => done(null, image);
    image.onerror = () => done(new Error('图片解码失败'));
    image.src = dataUrl;
  }

  function faceBackground(pixels, width, height) {
    const corners = [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]];
    let transparent = 0;
    let opaque = 0;
    let r = 0;
    let g = 0;
    let b = 0;
    for (const [x, y] of corners) {
      const at = (y * width + x) * 4;
      if (pixels[at + 3] < 24) { transparent += 1; continue; }
      opaque += 1;
      r += pixels[at];
      g += pixels[at + 1];
      b += pixels[at + 2];
    }
    if (transparent >= 3 || opaque === 0) return null;
    return [r / opaque, g / opaque, b / opaque];
  }

  function eraseFaceBackground(pixels, width, height, background, tolerance) {
    const total = width * height;
    const visited = new Uint8Array(total);
    const stack = new Int32Array(total);
    let top = 0;
    const near = (at) => {
      const p = at * 4;
      if (pixels[p + 3] === 0) return true;
      return Math.abs(pixels[p] - background[0]) <= tolerance
        && Math.abs(pixels[p + 1] - background[1]) <= tolerance
        && Math.abs(pixels[p + 2] - background[2]) <= tolerance;
    };
    const push = (at) => {
      if (at < 0 || at >= total || visited[at] || !near(at)) return;
      visited[at] = 1;
      stack[top] = at;
      top += 1;
    };
    for (let x = 0; x < width; x += 1) { push(x); push((height - 1) * width + x); }
    for (let y = 0; y < height; y += 1) { push(y * width); push(y * width + width - 1); }
    while (top > 0) {
      top -= 1;
      const at = stack[top];
      pixels[at * 4 + 3] = 0;
      const x = at % width;
      const y = (at - x) / width;
      if (x > 0) push(at - 1);
      if (x < width - 1) push(at + 1);
      if (y > 0) push(at - width);
      if (y < height - 1) push(at + width);
    }
  }

  function faceAlphaBounds(pixels, width, height) {
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (pixels[(y * width + x) * 4 + 3] <= 18) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (maxX < minX || maxY < minY) return null;
    return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }

  function extractFaceView(image, sx, sy, sw, sh, done) {
    if (!(sw > 0) || !(sh > 0)) { done(new Error('图片尺寸无效')); return; }
    const workScale = Math.min(1, THREE_VIEW_WORK_EDGE / Math.max(sw, sh));
    const work = createFaceCanvas(Math.max(1, Math.round(sw * workScale)), Math.max(1, Math.round(sh * workScale)));
    if (!work) { done(new Error('当前环境不能处理三视图')); return; }
    try {
      work.ctx.drawImage(image, sx, sy, sw, sh, 0, 0, work.canvas.width, work.canvas.height);
    } catch (error) {
      done(new Error('图片读取失败'));
      return;
    }
    let box = { x: 0, y: 0, w: work.canvas.width, h: work.canvas.height };
    try {
      if (typeof work.ctx.getImageData === 'function') {
        const data = work.ctx.getImageData(0, 0, work.canvas.width, work.canvas.height);
        const pixels = data && data.data;
        if (pixels && pixels.length === work.canvas.width * work.canvas.height * 4) {
          const background = faceBackground(pixels, work.canvas.width, work.canvas.height);
          if (background && typeof work.ctx.putImageData === 'function') {
            eraseFaceBackground(pixels, work.canvas.width, work.canvas.height, background, 36);
            work.ctx.putImageData(data, 0, 0);
          }
          const found = faceAlphaBounds(pixels, work.canvas.width, work.canvas.height);
          if (found) box = found;
        }
      }
    } catch (error) { /* 跨域/隐私模式读不到像素：退回整块裁剪 */ }
    const pad = 2;
    const x = Math.max(0, box.x - pad);
    const y = Math.max(0, box.y - pad);
    const right = Math.min(work.canvas.width, box.x + box.w + pad);
    const bottom = Math.min(work.canvas.height, box.y + box.h + pad);
    const cw = Math.max(1, right - x);
    const ch = Math.max(1, bottom - y);
    const scale = Math.min(1, THREE_VIEW_MAX_EDGE / Math.max(cw, ch));
    const out = createFaceCanvas(Math.max(1, Math.round(cw * scale)), Math.max(1, Math.round(ch * scale)));
    if (!out) { done(new Error('当前环境不能处理三视图')); return; }
    try {
      out.ctx.drawImage(work.canvas, x, y, cw, ch, 0, 0, out.canvas.width, out.canvas.height);
    } catch (error) {
      done(new Error('图片读取失败'));
      return;
    }
    const src = encodeFace(out.canvas);
    if (!src) { done(new Error('图片编码失败')); return; }
    done(null, src);
  }

  function loadThreeViewSheet(file, done) {
    readImageFile(file, (readError, dataUrl) => {
      if (readError || !dataUrl) { done(readError || new Error('图片读取失败')); return; }
      decodeFaceImage(dataUrl, (decodeError, image) => {
        if (decodeError) { done(decodeError); return; }
        const width = Number(image.naturalWidth || image.width) || 0;
        const height = Number(image.naturalHeight || image.height) || 0;
        if (!width || !height) { done(new Error('图片尺寸无效')); return; }
        if (faceTooManyPixels(width, height)) { done(new Error(FACE_IMAGE_TOO_BIG)); return; }
        const views = {};
        let index = 0;
        const next = () => {
          if (index >= FACE_VIEW_IDS.length) { done(null, views); return; }
          const i = index;
          const id = FACE_VIEW_IDS[i];
          index += 1;
          const left = Math.round((width * i) / 3);
          const right = Math.round((width * (i + 1)) / 3);
          extractFaceView(image, left, 0, right - left, height, (error, src) => {
            if (error) { done(error); return; }
            views[id] = src;
            next();
          });
        };
        next();
      });
    });
  }

  function loadSingleFaceView(file, done) {
    readImageFile(file, (readError, dataUrl) => {
      if (readError || !dataUrl) { done(readError || new Error('图片读取失败')); return; }
      decodeFaceImage(dataUrl, (decodeError, image) => {
        if (decodeError) { done(decodeError); return; }
        const width = Number(image.naturalWidth || image.width) || 0;
        const height = Number(image.naturalHeight || image.height) || 0;
        if (faceTooManyPixels(width, height)) { done(new Error(FACE_IMAGE_TOO_BIG)); return; }
        extractFaceView(image, 0, 0, width, height, done);
      });
    });
  }

  function loadFaceViews(files, done) {
    if (files.length === 1) { loadThreeViewSheet(files[0], done); return; }
    const views = {};
    let index = 0;
    const next = () => {
      if (index >= FACE_VIEW_IDS.length) { done(null, views); return; }
      const i = index;
      index += 1;
      loadSingleFaceView(files[i], (error, src) => {
        if (error) { done(error); return; }
        views[FACE_VIEW_IDS[i]] = src;
        next();
      });
    };
    next();
  }

  function adoptFace(nextFace, action) {
    face = nextFace;
    writeStore(FACE_KEY, JSON.stringify(face));
    mountFaceChip();
    // 换图时 id 仍是 'custom'，selectCharacter 会跳过，所以直接重绘舞台。
    applyCharacter(CUSTOM_CHARACTER_ID, true);
    if (state !== 'speaking') setMouth(0);
    if (sheetOpen) syncSheet();
    if (onAction) {
      onAction('character', CUSTOM_CHARACTER_ID);
      onAction('face', {
        action: action || 'select',
        name: face.name,
        ...(face.views ? { views: Object.keys(face.views), view: face.view } : {}),
      });
    }
  }

  function onThreeChosen(event) {
    if (disposed) return;
    const target = event && event.target;
    const files = [];
    if (target && target.files) for (let i = 0; i < target.files.length; i += 1) files.push(target.files[i]);
    if (target) {
      try { target.value = ''; } catch (error) { /* stub 里可能只读 */ }
    }
    if (!files.length) return;
    if (files.length !== 1 && files.length !== 3) {
      notifyFace('请选择一张三视图，或一次选择三张（正面、侧面、背面）');
      return;
    }
    if (files.some((file) => file && typeof file.type === 'string' && file.type && !/^image\//.test(file.type))) {
      notifyFace('请选择图片文件');
      return;
    }
    if (files.some(faceFileTooBig)) {
      notifyFace(FACE_FILE_TOO_BIG);
      return;
    }
    loadFaceViews(files, (error, views) => {
      if (disposed) return;
      if (error || !views || !views.front) {
        notifyFace((error && error.message) || '图片读取失败');
        return;
      }
      const nextFace = { name: FACE_NAME, src: views.front, views, view: 'front' };
      if (byteLength(JSON.stringify(nextFace)) > FACE_MAX_BYTES) {
        notifyFace('三视图太大了，换一张小一点的吧（上限 800KB）');
        return;
      }
      adoptFace(nextFace, 'select');
    });
  }

  function activateFaceView(id) {
    if (disposed || !face || !face.views || !face.views[id] || !FACE_VIEW_IDS.includes(id)) return face && face.view;
    if (face.view === id) return id;
    face = Object.assign({}, face, { view: id, src: face.views[id] });
    writeStore(FACE_KEY, JSON.stringify(face));
    if (art && art.id === CUSTOM_CHARACTER_ID) applyCharacter(CUSTOM_CHARACTER_ID, true);
    if (state !== 'speaking') setMouth(0);
    if (sheetOpen) syncSheet();
    if (onAction) onAction('face', { action: 'view', view: id, name: face.name });
    return id;
  }

  function importFace(file) {
    if (file && typeof file.type === 'string' && file.type && !/^image\//.test(file.type)) {
      notifyFace('请选择图片文件');
      return;
    }
    if (faceFileTooBig(file)) {
      notifyFace(FACE_FILE_TOO_BIG);
      return;
    }
    readImageFile(file, (readError, dataUrl) => {
      if (disposed) return;
      if (readError || !dataUrl) {
        notifyFace((readError && readError.message) || '图片读取失败');
        return;
      }
      shrinkImage(dataUrl, (shrinkError, shrunk) => {
        if (disposed) return;
        if (shrinkError) {
          notifyFace(shrinkError.message || '图片读取失败');
          return;
        }
        const src = shrunk || dataUrl;
        if (byteLength(src) > FACE_MAX_BYTES) {
          notifyFace(FACE_TOO_BIG);
          return;
        }
        adoptFace({ name: FACE_NAME, src }, 'select');
      });
    });
  }

  function onFaceChosen(event) {
    if (disposed) return;
    const target = event && event.target;
    const file = target && target.files && target.files[0];
    // 同一个文件选第二次不会再触发 change，先清 value。
    if (target) {
      try { target.value = ''; } catch (error) { /* stub 里可能只读 */ }
    }
    if (file) importFace(file);
  }

  function viewport() {
    const width = win && typeof win.innerWidth === 'number' && win.innerWidth > 0 ? win.innerWidth : 1280;
    const height = win && typeof win.innerHeight === 'number' && win.innerHeight > 0 ? win.innerHeight : 800;
    return { width, height };
  }

  function px(value) {
    const n = parseFloat(String(value === undefined || value === null ? '' : value));
    return Number.isFinite(n) ? n : null;
  }

  // Where the panel currently is, in viewport pixels. Falls back to the CSS corner
  // (right/bottom 18px) when nothing has been measured yet.
  function measure() {
    if (typeof root.getBoundingClientRect === 'function') {
      const rect = root.getBoundingClientRect();
      if (rect && (rect.width || rect.height)) {
        return { left: rect.left || 0, top: rect.top || 0, width: rect.width || 0, height: rect.height || 0 };
      }
    }
    const left = px(root.style.left);
    const top = px(root.style.top);
    if (left !== null && top !== null) {
      return { left, top, width: px(root.style.width) || 320, height: px(root.style.height) || 260 };
    }
    const box = viewport();
    return { left: box.width - 18 - 320, top: box.height - 18 - 260, width: 320, height: 260 };
  }

  // Absolute left/top, clamped so at least a strip of the panel stays reachable.
  function place(left, top) {
    const box = viewport();
    const size = measure();
    const maxLeft = Math.max(0, box.width - Math.min(size.width || 320, 120));
    const maxTop = Math.max(0, box.height - 40);
    const nextLeft = Math.max(0, Math.min(left, maxLeft));
    const nextTop = Math.max(0, Math.min(top, maxTop));
    root.style.left = nextLeft + 'px';
    root.style.top = nextTop + 'px';
    root.style.right = 'auto';
    root.style.bottom = 'auto';
    return { left: nextLeft, top: nextTop };
  }

  let drag = null;
  let dragged = false;

  // Chips and buttons live inside the head; pressing them must not start a drag.
  function isControl(node) {
    let current = node;
    while (current && current !== root) {
      const cls = current.getAttribute ? current.getAttribute('class') : null;
      if (cls && /(^|\s)(vc-chip|vc-btn|vc-mode|vc-min|vc-gear|vc-version)(\s|$)/.test(cls)) return true;
      current = current.parentNode;
    }
    return false;
  }

  function eventPoint(event) {
    if (!event) return null;
    const x = typeof event.clientX === 'number' ? event.clientX : null;
    const y = typeof event.clientY === 'number' ? event.clientY : null;
    return x === null || y === null ? null : { x, y };
  }

  let orbitPinned = false;
  let suppressClick = false;

  // The orbit is pinned by tapping the avatar and shown transiently by CSS on
  // hover / focus / active call. Pinning never moves the panel.
  function setOrbit(next, pin) {
    if (disposed) return orbitPinned;
    if (pin !== undefined) orbitPinned = !!pin;
    const open = !!next;
    root.setAttribute('data-orbit', open ? '1' : '0');
    holoHit.setAttribute('aria-expanded', open ? 'true' : 'false');
    return open;
  }

  function toggleOrbit() {
    if (disposed) return orbitPinned;
    const next = !orbitPinned;
    return setOrbit(next, next);
  }

  function onTilt(event) {
    if (!event || typeof holoHit.getBoundingClientRect !== 'function') return;
    const rect = holoHit.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const nx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
    if (stage.style && typeof stage.style.setProperty === 'function') {
      stage.style.setProperty('--vc-tilt-y', (nx * 7).toFixed(1) + 'deg');
      stage.style.setProperty('--vc-tilt-x', (-ny * 5).toFixed(1) + 'deg');
    }
  }

  function onTiltEnd() {
    if (stage.style && typeof stage.style.setProperty === 'function') {
      stage.style.setProperty('--vc-tilt-y', '0deg');
      stage.style.setProperty('--vc-tilt-x', '0deg');
    }
  }

  function onDragStart(event) {
    if (disposed || isControl(event && event.target)) return;
    const point = eventPoint(event);
    if (!point) return;
    suppressClick = false;
    const box = measure();
    drag = { x: point.x, y: point.y, left: box.left, top: box.top };
    dragged = false;
    root.setAttribute('data-dragging', '1');
    // Only the mouse fallback suppresses selection: canceling pointerdown would
    // also swallow the click that expands the orbit.
    if (event && event.type === 'mousedown' && typeof event.preventDefault === 'function') event.preventDefault();
    bindDrag();
  }

  function onDragMove(event) {
    if (!drag) return;
    const point = eventPoint(event);
    if (!point) return;
    const dx = point.x - drag.x;
    const dy = point.y - drag.y;
    if (!dragged && Math.abs(dx) + Math.abs(dy) < 3) return;
    dragged = true;
    place(drag.left + dx, drag.top + dy);
  }

  // Snap a dropped panel to the nearest edge. Only edges still inside the
  // viewport count: an overflowed panel keeps its dragged position.
  function snapToEdges(left, top) {
    const box = viewport();
    const size = measure();
    const width = size.width || 340;
    const height = size.height || 316;
    let nextLeft = left;
    let nextTop = top;
    const rightGap = box.width - (left + width);
    if (left >= 0 && left < 24) nextLeft = 12;
    else if (rightGap >= 0 && rightGap < 24) nextLeft = box.width - width - 12;
    const bottomGap = box.height - (top + height);
    if (top >= 0 && top < 24) nextTop = 12;
    else if (bottomGap >= 0 && bottomGap < 24) nextTop = box.height - height - 12;
    return { left: nextLeft, top: nextTop };
  }

  function onDragEnd() {
    if (!drag) return;
    drag = null;
    root.removeAttribute('data-dragging');
    let left = px(root.style.left);
    let top = px(root.style.top);
    if (dragged && left !== null && top !== null) {
      const snapped = snapToEdges(left, top);
      if (snapped.left !== left || snapped.top !== top) {
        const placed = place(snapped.left, snapped.top);
        left = placed.left;
        top = placed.top;
      }
    }
    if (left !== null && top !== null) writeStore(POS_KEY, JSON.stringify({ left, top }));
    unbindDrag();
    // A real drag must not be read as a tap that toggles the orbit.
    if (dragged && !isCollapsed()) suppressClick = true;
    // A tap on the folded orb (no movement) opens it again.
    if (!dragged && isCollapsed()) setCollapsed(false);
  }

  function bindDrag() {
    if (!doc || typeof doc.addEventListener !== 'function') return;
    doc.addEventListener('pointermove', onDragMove);
    doc.addEventListener('pointerup', onDragEnd);
    doc.addEventListener('pointercancel', onDragEnd);
    doc.addEventListener('mousemove', onDragMove);
    doc.addEventListener('mouseup', onDragEnd);
  }

  function unbindDrag() {
    if (!doc || typeof doc.removeEventListener !== 'function') return;
    doc.removeEventListener('pointermove', onDragMove);
    doc.removeEventListener('pointerup', onDragEnd);
    doc.removeEventListener('pointercancel', onDragEnd);
    doc.removeEventListener('mousemove', onDragMove);
    doc.removeEventListener('mouseup', onDragEnd);
  }

  function isCollapsed() {
    return root.getAttribute('data-collapsed') === '1';
  }

  function setCollapsed(next) {
    if (disposed) return isCollapsed();
    const wanted = !!next;
    if (wanted) root.setAttribute('data-collapsed', '1');
    else root.removeAttribute('data-collapsed');
    minButton.textContent = wanted ? '\uff0b' : '\u2212';
    minButton.setAttribute('aria-expanded', wanted ? 'false' : 'true');
    minButton.setAttribute('aria-label', wanted ? '展开看板娘' : '收起看板娘');
    minButton.setAttribute('title', wanted ? '展开看板娘' : '收起看板娘');
    writeStore(FOLD_KEY, wanted ? '1' : '0');
    if (wanted) {
      stopBlink();
      setOrbit(false, false);
    } else if (state === 'idle') scheduleBlink();
    return wanted;
  }

  function toggleCollapsed() {
    return setCollapsed(!isCollapsed());
  }

  const handleFold = () => {
    if (!disposed) toggleCollapsed();
  };

  function onViewportResize() {
    const left = px(root.style.left);
    const top = px(root.style.top);
    if (left !== null && top !== null) place(left, top);
  }

  if (typeof minButton.addEventListener === 'function') {
    minButton.addEventListener('click', handleFold);
  }
  if (typeof head.addEventListener === 'function') {
    head.addEventListener('pointerdown', onDragStart);
    head.addEventListener('mousedown', onDragStart);
  }
  if (typeof holoHit.addEventListener === 'function') {
    holoHit.addEventListener('pointerdown', onDragStart);
    holoHit.addEventListener('mousedown', onDragStart);
    holoHit.addEventListener('pointermove', onTilt);
    holoHit.addEventListener('pointerleave', onTiltEnd);
    holoHit.addEventListener('click', (event) => {
      if (suppressClick) { suppressClick = false; return; }
      if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
      toggleOrbit();
    });
    holoHit.addEventListener('keydown', (event) => {
      if (!event || event.repeat) return;
      if (event.key === 'Enter' || event.key === ' ' || event.code === 'Space') {
        if (typeof event.preventDefault === 'function') event.preventDefault();
        toggleOrbit();
      }
    });
  }
  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('resize', onViewportResize);
  }

  function stopBlink() {
    cancel(blinkTimer);
    blinkTimer = null;
    root.removeAttribute('data-blink');
  }

  function scheduleBlink() {
    if (disposed || state !== 'idle') return;
    // Re-arming (state bounce, unfold) must not stack a second chain behind the
    // first: only one handle is ever tracked, so an extra one would leak.
    cancel(blinkTimer);
    blinkTimer = null;
    const delay = BLINK_MIN_MS + Math.random() * (BLINK_MAX_MS - BLINK_MIN_MS);
    blinkTimer = later(() => {
      blinkTimer = null;
      if (disposed || state !== 'idle') return;
      root.setAttribute('data-blink', '1');
      blinkTimer = later(() => {
        blinkTimer = null;
        root.removeAttribute('data-blink');
        if (!disposed && state === 'idle') scheduleBlink();
      }, BLINK_HOLD_MS);
    }, delay);
  }

  function setMouth(level) {
    // 自定义形象没有嘴部 path，静音即可。
    if (!art || !art.mouth || typeof art.mouthPath !== 'function') return;
    art.mouth.setAttribute('d', art.mouthPath(level));
  }

  function setState(next) {
    if (disposed) return;
    const labels = art ? art.labels : initial.labels;
    const wanted = Object.prototype.hasOwnProperty.call(labels, next) ? next : 'idle';
    state = wanted;
    root.setAttribute('data-state', wanted);
    holoHit.setAttribute('aria-expanded', wanted !== 'idle' || orbitPinned ? 'true' : 'false');
    label.textContent = labels[wanted];
    if (wanted !== 'speaking') setMouth(0);
    stopBlink();
    if (wanted === 'idle') scheduleBlink();
    if (core3d) core3d.setState(wanted);
  }

  function setLevel(level) {
    if (disposed) return;
    // Forward first: the core keeps its own level even while idle, and the
    // legacy mouth path still only moves during speaking.
    if (core3d) core3d.setLevel(level);
    const n = Number(level);
    const k = Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
    const levelText = String(Math.round(k * 100) / 100);
    if (root.style && typeof root.style.setProperty === 'function') root.style.setProperty('--vc-level', levelText);
    root.setAttribute('data-level', levelText);
    if (state !== 'speaking') return;
    setMouth(level);
  }

  // 派发回执：task 只在 /turn 真的派给后台任务时存在。
  function setReceipt(task) {
    if (disposed) return '';
    if (!task || !task.sessionId) {
      receiptTitle = '';
      receipt.textContent = '';
      receipt.setAttribute('data-state', 'idle');
      return '';
    }
    receiptTitle = String(task.title || '新任务').slice(0, 12);
    receipt.textContent = '已派发 · ' + receiptTitle;
    receipt.setAttribute('data-state', 'pending');
    return receipt.textContent;
  }

  function setReceiptState(next) {
    if (disposed) return '';
    const wanted = next === 'done' || next === 'failed' ? next : 'pending';
    receipt.setAttribute('data-state', wanted);
    if (wanted === 'done') {
      receipt.textContent = '✓ ' + (receiptTitle || '完成');
      cancel(landedTimer);
      root.setAttribute('data-landed', '1');
      landedTimer = later(() => {
        landedTimer = null;
        if (!disposed) root.removeAttribute('data-landed');
      }, 900);
    } else {
      cancel(landedTimer);
      landedTimer = null;
      root.removeAttribute('data-landed');
      if (wanted === 'failed') receipt.textContent = '✕ ' + (receiptTitle || '失败');
      else receipt.textContent = receiptTitle ? '已派发 · ' + receiptTitle : '已派发';
    }
    return receipt.textContent;
  }

  function setSubtitle(text, config = {}) {
    if (disposed) return;
    const role = config && config.role === 'user' ? 'user' : 'assistant';
    bubble.setAttribute('data-role', role);
    bubble.textContent = truncateSubtitle(text);
  }

  function setPartial(text) {
    if (disposed) return;
    const value = String(text === null || text === undefined ? '' : text);
    partial.textContent = value;
    if (value) partial.setAttribute('data-visible', '1');
    else partial.removeAttribute('data-visible');
  }

  // ------------------------------------------------------------ settings sheet
  // 角色 -> 槽位默认声音。custom 没有自己的映射时按鲸鱼的默认值走；chibi 全是 stella。
  function voiceDefaults(id) {
    if (id === 'chibi') return { base: 'stella', bright: 'stella', soft: 'stella' };
    if (id === 'navigator') return { base: 'stella', bright: 'stella', soft: 'tide' };
    return { base: 'tide', bright: 'stella', soft: 'tide' };
  }

  function defaultVoice(slot) {
    const defaults = voiceDefaults(characterId());
    return defaults[slot] || VOICE_FALLBACK;
  }

  function profileNow() {
    return readVoiceProfile();
  }

  function activePresetOf(profile) {
    if (!profile || profile.activeId === DEFAULT_PRESET_ID) return null;
    return (profile.presets || []).find((preset) => preset.id === profile.activeId) || null;
  }

  function pitchLabel(value) {
    const pitch = clampPitch(value);
    return (pitch > 0 ? '+' : '') + pitch.toFixed(1) + ' 半音';
  }

  // 重建「我的音色」chip：默认声音 + 已保存预设。一个 chip 一次点击即切换。
  function syncPresets(profile) {
    if (disposed) return;
    while (presetRow.children && presetRow.children.length) {
      presetRow.removeChild(presetRow.children[0]);
    }
    for (const preset of listVoicePresets(profile)) {
      const item = element(doc, 'span', { class: 'vc-preset-item' });
      const chip = element(doc, 'button', {
        class: 'vc-chip vc-preset-chip' + (preset.builtin ? ' vc-preset-builtin' : ''),
        type: 'button',
        'data-preset-id': preset.id,
        'aria-pressed': preset.active ? 'true' : 'false',
        'aria-label': (preset.builtin ? '默认声音' : '音色 ' + preset.name) + (preset.active ? '（当前使用）' : ''),
        title: preset.active ? preset.name + ' · 当前使用' : preset.name + ' · 点击切换',
      }, preset.name);
      if (preset.active) chip.setAttribute('data-active', '1');
      if (typeof chip.addEventListener === 'function') {
        chip.addEventListener('click', () => handleActivatePreset(preset.id));
      }
      item.appendChild(chip);
      if (!preset.builtin) {
        const remove = element(doc, 'button', {
          class: 'vc-preset-del',
          type: 'button',
          'data-preset-id': preset.id,
          'aria-label': '删除音色 ' + preset.name,
          title: '删除「' + preset.name + '」',
        }, '×');
        if (typeof remove.addEventListener === 'function') {
          remove.addEventListener('click', (event) => {
            if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
            handleDeletePreset(preset.id);
          });
        }
        item.appendChild(remove);
      }
      presetRow.appendChild(item);
    }
  }

  function optionsOf(select) {
    const list = [];
    if (!select || !select.children) return list;
    for (const child of select.children) {
      if (String(child.tagName).toLowerCase() === 'option') list.push(child);
    }
    return list;
  }

  // Sets both the option flags and select.value; the offline stub has no
  // native <select> behaviour, so the component cannot rely on the browser here.
  function setSelectValue(select, options, voiceId) {
    let chosen = voiceId;
    const known = options.map((option) => option.getAttribute('value'));
    if (!known.includes(chosen)) chosen = known.length ? known[0] : '';
    for (const option of options) {
      option.selected = option.getAttribute('value') === chosen;
    }
    select.value = chosen;
    return chosen;
  }

  function syncFaceFields() {
    const custom = characterId() === CUSTOM_CHARACTER_ID && !!face;
    const display = custom ? face.name : resolveCharacter(characterId(), face).name;
    nameInput.value = display;
    if (custom) nameInput.removeAttribute('readonly');
    else nameInput.setAttribute('readonly', 'readonly');
    if (face) removeFaceButton.removeAttribute('hidden');
    else removeFaceButton.setAttribute('hidden', 'hidden');
    const hasViews = !!(face && face.views);
    if (hasViews) viewRow.removeAttribute('hidden');
    else viewRow.setAttribute('hidden', 'hidden');
    for (const chip of viewChips) {
      const active = hasViews && face.views[chip.getAttribute('data-view')];
      chip.setAttribute('aria-pressed', active && face.view === chip.getAttribute('data-view') ? 'true' : 'false');
      if (active) chip.removeAttribute('disabled');
      else chip.setAttribute('disabled', 'disabled');
    }
  }

  function syncAppearanceFields() {
    if (disposed) return;
    const percent = Math.round(avatarScale * 100);
    scaleInput.value = String(percent);
    scaleValue.textContent = percent + '%';
    radiusInput.value = String(buttonStyle.radius);
    radiusValue.textContent = buttonStyle.radius + '%';
    buttonSizeInput.value = String(buttonStyle.size);
    buttonSizeValue.textContent = buttonStyle.size + 'px';
    colorInput.value = buttonStyle.color;
    for (const swatch of colorSwatches) {
      swatch.setAttribute('aria-pressed', swatch.getAttribute('data-color') === buttonStyle.color ? 'true' : 'false');
    }
  }

  function syncSheet(profile) {
    const current = profile || profileNow();
    syncPresets(current);
    const active = activePresetOf(current);
    presetNameInput.value = active ? active.name : '';
    for (const slot of VOICE_SLOTS) {
      const select = slotSelects[slot];
      if (!select) continue;
      const wanted = current.map[slot] || defaultVoice(slot);
      setSelectValue(select, optionsOf(select), wanted);
    }
    const speed = clampSpeed(current.speed);
    speedInput.value = String(speed);
    speedValue.textContent = '×' + speed.toFixed(2);
    const pitch = clampPitch(current.pitch);
    pitchInput.value = String(pitch);
    pitchValue.textContent = pitchLabel(pitch);
    saveButton.textContent = active ? '保存修改' : '保存';
    syncFaceFields();
    syncAppearanceFields();
    threeHint.textContent = THREE_VIEW_HINT;
    threeHint.removeAttribute('data-tone');
  }

  // 自定义形象改名：回车/失焦落盘，并同步 chip 文案与无障碍标签。
  function commitName() {
    if (disposed || !face || characterId() !== CUSTOM_CHARACTER_ID) return;
    const next = String(nameInput.value || '').trim().slice(0, 12);
    if (!next || next === face.name) {
      nameInput.value = face.name;
      return;
    }
    face = Object.assign({}, face, { name: next });
    writeStore(FACE_KEY, JSON.stringify(face));
    if (faceChip) {
      faceChip.textContent = next;
      faceChip.setAttribute('aria-label', next);
      faceChip.setAttribute('title', next + ' · 自定义形象');
    }
    if (art && art.id === CUSTOM_CHARACTER_ID) art.svg.setAttribute('alt', next);
    root.setAttribute('aria-label', next + '语音管家');
    nameInput.value = next;
  }

  function removeCustomFace() {
    if (disposed) return;
    try {
      if (win && win.localStorage) win.localStorage.removeItem(FACE_KEY);
    } catch (error) { /* storage blocked: the in-memory face still goes away */ }
    face = null;
    if (faceChip) {
      if (faceChip.parentNode && typeof faceChip.parentNode.removeChild === 'function') {
        faceChip.parentNode.removeChild(faceChip);
      }
      const index = chips.findIndex((entry) => entry.id === CUSTOM_CHARACTER_ID);
      if (index >= 0) chips.splice(index, 1);
      faceChip = null;
    }
    if (characterId() === CUSTOM_CHARACTER_ID) {
      selectCharacter(resolveCharacter(CUSTOM_CHARACTER_ID, null).id, true);
    }
    syncSheet();
    saveButton.textContent = '保存';
  }

  // ------------------------------------------------------------ 外观设置
  // 缩放只改 --vc-scale；按钮样式直接改 --vc-ui-* 变量，立即生效并自动保存。
  function setAvatarScale(value, persist) {
    const next = clampAvatarScale(value);
    avatarScale = next;
    if (root.style && typeof root.style.setProperty === 'function') {
      root.style.setProperty('--vc-scale', String(next));
    }
    root.setAttribute('data-scale', String(next));
    const percent = Math.round(next * 100);
    scaleInput.value = String(percent);
    scaleValue.textContent = percent + '%';
    if (persist !== false) {
      writeStore(SCALE_STORE_KEY, JSON.stringify(next));
      if (onAction) onAction('scale', next);
    }
    return next;
  }

  function handleScaleInput() {
    // 滑块的 value 是百分数（60..160），比例值才是 0.6..1.6。
    return setAvatarScale(Number(scaleInput.value) / 100);
  }

  function setButtonStyle(value, persist) {
    buttonStyle = sanitizeButtonStyle(value);
    const vars = buttonStyleVars(buttonStyle);
    if (root.style && typeof root.style.setProperty === 'function') {
      for (const key of Object.keys(vars)) root.style.setProperty(key, vars[key]);
    }
    root.setAttribute('data-button-color', buttonStyle.color);
    syncAppearanceFields();
    if (persist !== false) {
      writeStore(BUTTON_STORE_KEY, JSON.stringify(buttonStyle));
      if (onAction) onAction('button-style', buttonStyle);
    }
    return buttonStyle;
  }

  function setButtonColor(value) {
    return setButtonStyle(Object.assign({}, buttonStyle, { color: value }));
  }

  function handleColorInput() {
    return setButtonColor(colorInput.value);
  }

  function handleRadiusInput() {
    return setButtonStyle(Object.assign({}, buttonStyle, { radius: Number(radiusInput.value) }));
  }

  function handleButtonSizeInput() {
    return setButtonStyle(Object.assign({}, buttonStyle, { size: Number(buttonSizeInput.value) }));
  }

  function setSheetOpen(next) {
    if (disposed) return false;
    const wanted = !!next;
    if (wanted) {
      syncSheet();
    } else {
      // 关抽屉时把正在编辑的名字落盘，避免「输入了却没保存」。
      commitName();
      cancel(sheetTimer);
      sheetTimer = null;
      saveButton.textContent = activePresetOf(profileNow()) ? '保存修改' : '保存';
      saveAsButton.textContent = '存为新音色';
    }
    sheetOpen = wanted;
    sheet.setAttribute('data-open', wanted ? '1' : '0');
    // 面板只有 316px 高，外观区加进来后内容会溢出；打开时回到顶部，
    // 否则浏览器把焦点元素滚进视野会让「语速」那行被裁掉一半。
    if (wanted) sheet.scrollTop = 0;
    sheet.setAttribute('aria-hidden', wanted ? 'false' : 'true');
    gearButton.setAttribute('aria-expanded', wanted ? 'true' : 'false');
    return wanted;
  }

  const handleGear = () => setSheetOpen(!sheetOpen);
  const handleSheetClose = () => setSheetOpen(false);
  const handleSpeedInput = () => {
    const value = clampSpeed(Number(speedInput.value));
    speedValue.textContent = '×' + value.toFixed(2);
  };
  const handlePitchInput = () => {
    pitchValue.textContent = pitchLabel(Number(pitchInput.value));
  };

  function collectVoiceDraft() {
    const map = {};
    for (const slot of VOICE_SLOTS) {
      const select = slotSelects[slot];
      map[slot] = (select && select.value) || defaultVoice(slot);
    }
    return {
      map,
      speed: clampSpeed(Number(speedInput.value)),
      pitch: clampPitch(Number(pitchInput.value)),
    };
  }

  function presetNameFromInput() {
    return String(presetNameInput.value || '').replace(/\s+/g, ' ').trim().slice(0, PRESET_NAME_MAX);
  }

  // Persist first, then tell the orchestrator: one write keeps the UI and the
  // runtime profile in lockstep, and the returned profile is already normalized.
  function applyVoiceProfile(profile) {
    const saved = writeVoiceProfile(profile);
    if (onAction) onAction('voice', { profile: saved });
    syncSheet(saved);
    return saved;
  }

  const handleActivatePreset = (id) => {
    if (disposed) return;
    const current = profileNow();
    const target = listVoicePresets(current).find((preset) => preset.id === id);
    if (!target) return;
    if (current.activeId === id) {
      presetHint.textContent = '正在使用「' + target.name + '」';
      return;
    }
    const saved = applyVoiceProfile(activateVoicePreset(current, id));
    const active = activePresetOf(saved);
    presetHint.textContent = '已切换到「' + (active ? active.name : target.name) + '」，下一句立即生效';
  };

  const handleDeletePreset = (id) => {
    if (disposed) return;
    const current = profileNow();
    const target = (current.presets || []).find((preset) => preset.id === id);
    if (!target) return;
    const wasActive = current.activeId === id;
    const saved = applyVoiceProfile(deleteVoicePreset(current, id));
    void saved;
    presetHint.textContent = wasActive
      ? '已删除「' + target.name + '」，切回默认声音'
      : '已删除「' + target.name + '」';
  };

  const handlePreview = () => {
    if (disposed) return;
    const select = slotSelects.base;
    const draft = collectVoiceDraft();
    const voiceId = (select && select.value) || defaultVoice('base');
    if (onAction) onAction('preview', { voiceId, rate: draft.speed, pitch: draft.pitch });
  };

  // 保存 = 更新当前：自定义音色改配置/改名，默认声音只保存当前参数。
  const handleSave = () => {
    if (disposed) return;
    const current = profileNow();
    const draft = collectVoiceDraft();
    const typedName = presetNameFromInput();
    if (current.activeId !== DEFAULT_PRESET_ID && typedName !== '') draft.name = typedName;
    const saved = applyVoiceProfile(saveActiveVoice(current, draft));
    const active = activePresetOf(saved);
    presetHint.textContent = active
      ? '已更新「' + active.name + '」，下一句立即生效'
      : '已保存默认声音，下一句立即生效';
    saveButton.textContent = '已保存';
    cancel(sheetTimer);
    sheetTimer = later(() => {
      sheetTimer = null;
      if (!disposed) saveButton.textContent = activePresetOf(profileNow()) ? '保存修改' : '保存';
    }, SHEET_SAVED_MS);
  };

  // 存为新音色 = 一次完成「命名 + 保存 + 切换」，不覆盖已有预设。
  const handleSaveAs = () => {
    if (disposed) return;
    const current = profileNow();
    const draft = collectVoiceDraft();
    const name = presetNameFromInput() || suggestPresetName(current);
    const before = current.presets.length;
    const next = createVoicePreset(current, { map: draft.map, speed: draft.speed, pitch: draft.pitch, name });
    if (next.presets.length === before) {
      presetHint.textContent = '最多保存 ' + PRESET_LIMIT + ' 个音色，先删掉不用的';
      return;
    }
    const saved = applyVoiceProfile(next);
    const active = activePresetOf(saved);
    if (active) presetNameInput.value = active.name;
    presetHint.textContent = '已保存并切换到「' + (active ? active.name : name) + '」';
    saveAsButton.textContent = '已保存';
    cancel(sheetTimer);
    sheetTimer = later(() => {
      sheetTimer = null;
      if (!disposed) {
        saveAsButton.textContent = '存为新音色';
        saveButton.textContent = activePresetOf(profileNow()) ? '保存修改' : '保存';
      }
    }, SHEET_SAVED_MS);
  };

  // 重置只切回内置默认，不动已保存的音色列表。
  const handleReset = () => {
    if (disposed) return;
    const saved = applyVoiceProfile(activateVoicePreset(profileNow(), DEFAULT_PRESET_ID));
    void saved;
    presetHint.textContent = '已恢复默认声音，已保存的音色仍在';
    saveAsButton.textContent = '存为新音色';
  };
  const handleChangeFace = () => openFacePicker();
  const handleThreeUpload = () => {
    if (!disposed && threeInput && typeof threeInput.click === 'function') threeInput.click();
  };
  const handleRemoveFace = () => removeCustomFace();
  const handleNameKey = (event) => {
    if (!event) return;
    if (event.key === 'Enter' || event.key === 'Return') {
      if (typeof event.preventDefault === 'function') event.preventDefault();
      commitName();
    }
  };
  const handlePresetNameKey = (event) => {
    if (!event) return;
    if (event.key === 'Enter' || event.key === 'Return') {
      if (typeof event.preventDefault === 'function') event.preventDefault();
      handleSaveAs();
    }
  };

  if (typeof gearButton.addEventListener === 'function') {
    gearButton.addEventListener('click', handleGear);
  }
  if (typeof closeButton.addEventListener === 'function') {
    closeButton.addEventListener('click', handleSheetClose);
  }
  if (typeof backdrop.addEventListener === 'function') {
    backdrop.addEventListener('click', handleSheetClose);
  }
  if (typeof speedInput.addEventListener === 'function') {
    speedInput.addEventListener('input', handleSpeedInput);
    speedInput.addEventListener('change', handleSpeedInput);
  }
  if (typeof pitchInput.addEventListener === 'function') {
    pitchInput.addEventListener('input', handlePitchInput);
    pitchInput.addEventListener('change', handlePitchInput);
  }
  if (typeof presetNameInput.addEventListener === 'function') {
    presetNameInput.addEventListener('keydown', handlePresetNameKey);
  }
  if (typeof nameInput.addEventListener === 'function') {
    nameInput.addEventListener('keydown', handleNameKey);
    nameInput.addEventListener('change', commitName);
    nameInput.addEventListener('blur', commitName);
  }
  if (typeof previewButton.addEventListener === 'function') {
    previewButton.addEventListener('click', handlePreview);
  }
  if (typeof saveButton.addEventListener === 'function') {
    saveButton.addEventListener('click', handleSave);
  }
  if (typeof saveAsButton.addEventListener === 'function') {
    saveAsButton.addEventListener('click', handleSaveAs);
  }
  if (typeof resetButton.addEventListener === 'function') {
    resetButton.addEventListener('click', handleReset);
  }
  if (typeof changeFaceButton.addEventListener === 'function') {
    changeFaceButton.addEventListener('click', handleChangeFace);
  }
  if (typeof removeFaceButton.addEventListener === 'function') {
    removeFaceButton.addEventListener('click', handleRemoveFace);
  }
  if (typeof threeViewButton.addEventListener === 'function') {
    threeViewButton.addEventListener('click', handleThreeUpload);
  }
  if (typeof scaleInput.addEventListener === 'function') {
    scaleInput.addEventListener('input', handleScaleInput);
    scaleInput.addEventListener('change', handleScaleInput);
  }
  if (typeof colorInput.addEventListener === 'function') {
    colorInput.addEventListener('input', handleColorInput);
    colorInput.addEventListener('change', handleColorInput);
  }
  if (typeof radiusInput.addEventListener === 'function') {
    radiusInput.addEventListener('input', handleRadiusInput);
    radiusInput.addEventListener('change', handleRadiusInput);
  }
  if (typeof buttonSizeInput.addEventListener === 'function') {
    buttonSizeInput.addEventListener('input', handleButtonSizeInput);
    buttonSizeInput.addEventListener('change', handleButtonSizeInput);
  }
  const handleSheetKeydown = (event) => {
    if (!sheetOpen || !event) return;
    if (event.key === 'Escape' || event.key === 'Esc') {
      if (typeof event.preventDefault === 'function') event.preventDefault();
      setSheetOpen(false);
    }
  };
  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener('keydown', handleSheetKeydown);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopBlink();
    cancel(landedTimer); landedTimer = null;
    if (typeof startButton.removeEventListener === 'function') {
      startButton.removeEventListener('click', handleStart);
    }
    if (typeof endButton.removeEventListener === 'function') {
      endButton.removeEventListener('click', handleEnd);
    }
    unbindDrag();
    if (typeof minButton.removeEventListener === 'function') {
      minButton.removeEventListener('click', handleFold);
    }
    if (typeof head.removeEventListener === 'function') {
      head.removeEventListener('pointerdown', onDragStart);
      head.removeEventListener('mousedown', onDragStart);
    }
    if (win && typeof win.removeEventListener === 'function') {
      win.removeEventListener('resize', onViewportResize);
    }
    if (typeof fileInput.removeEventListener === 'function') {
      fileInput.removeEventListener('change', onFaceChosen);
    }
    if (typeof threeInput.removeEventListener === 'function') {
      threeInput.removeEventListener('change', onThreeChosen);
    }
    if (typeof doc.removeEventListener === 'function') {
      doc.removeEventListener('keydown', handleSheetKeydown);
    }
    const unbind = (node, type, handler) => {
      if (node && typeof node.removeEventListener === 'function') node.removeEventListener(type, handler);
    };
    unbind(gearButton, 'click', handleGear);
    unbind(closeButton, 'click', handleSheetClose);
    unbind(backdrop, 'click', handleSheetClose);
    unbind(speedInput, 'input', handleSpeedInput);
    unbind(speedInput, 'change', handleSpeedInput);
    unbind(pitchInput, 'input', handlePitchInput);
    unbind(pitchInput, 'change', handlePitchInput);
    unbind(presetNameInput, 'keydown', handlePresetNameKey);
    unbind(nameInput, 'keydown', handleNameKey);
    unbind(nameInput, 'change', commitName);
    unbind(nameInput, 'blur', commitName);
    unbind(previewButton, 'click', handlePreview);
    unbind(saveButton, 'click', handleSave);
    unbind(saveAsButton, 'click', handleSaveAs);
    unbind(resetButton, 'click', handleReset);
    unbind(changeFaceButton, 'click', handleChangeFace);
    unbind(removeFaceButton, 'click', handleRemoveFace);
    unbind(threeViewButton, 'click', handleThreeUpload);
    unbind(scaleInput, 'input', handleScaleInput);
    unbind(scaleInput, 'change', handleScaleInput);
    unbind(colorInput, 'input', handleColorInput);
    unbind(colorInput, 'change', handleColorInput);
    unbind(radiusInput, 'input', handleRadiusInput);
    unbind(radiusInput, 'change', handleRadiusInput);
    unbind(buttonSizeInput, 'input', handleButtonSizeInput);
    unbind(buttonSizeInput, 'change', handleButtonSizeInput);
    cancel(sheetTimer);
    sheetTimer = null;
    sheetOpen = false;
    if (core3d) {
      core3d.destroy();
      core3d = null;
    }
    if (fileInput.parentNode && typeof fileInput.parentNode.removeChild === 'function') {
      fileInput.parentNode.removeChild(fileInput);
    }
    if (threeInput.parentNode && typeof threeInput.parentNode.removeChild === 'function') {
      threeInput.parentNode.removeChild(threeInput);
    }
    if (root.parentNode && typeof root.parentNode.removeChild === 'function') {
      root.parentNode.removeChild(root);
    }
  }

  applyCharacter(initial.id, false);
  setAvatarScale(avatarScale, false);
  setButtonStyle(buttonStyle, false);
  setState('idle');
  const savedPos = readStore(POS_KEY);
  if (savedPos) {
    try {
      const box = JSON.parse(savedPos);
      if (box && Number.isFinite(box.left) && Number.isFinite(box.top)) place(box.left, box.top);
    } catch (error) { /* corrupt value: keep the default corner */ }
  }
  setCollapsed(readStore(FOLD_KEY) === '1');

  function setNotice(text, level) {
    if (disposed) return '';
    const value = typeof text === 'string' ? text.trim() : '';
    const kind = level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'info';
    notice.textContent = value;
    notice.setAttribute('data-level', kind);
    notice.setAttribute('data-visible', value === '' ? '0' : '1');
    return value;
  }

  function setHoldFallback(visible) {
    if (disposed) return false;
    const on = !!visible;
    holdRow.setAttribute('data-visible', on ? '1' : '0');
    return on;
  }

  function setMicNote(text) {
    if (disposed) return '';
    const value = typeof text === 'string' && text.trim() !== ''
      ? text.trim()
      : '麦克风仅在本机识别，音频不出机器 · Mic audio stays on this device.';
    micNote.textContent = value;
    return value;
  }

  // 任务视图入口上的小圆点：有在跑的任务就亮着。
  function setTaskBadge(count) {
    const running = Number(count) || 0;
    tasksButton.setAttribute('data-busy', running > 0 ? '1' : '0');
    root.setAttribute('data-working', running > 0 ? '1' : '0');
    tasksButton.setAttribute(
      'aria-label',
      running > 0 ? `任务视图（${running} 个在跑）` : '任务视图',
    );
    tasksButton.setAttribute(
      'title',
      running > 0 ? `任务视图：${running} 个任务正在跑` : '任务视图：语音派出去的活走到哪一步了',
    );
    return running;
  }

  function setVersionBadge(badge) {
    if (disposed) return null;
    const data = badge && typeof badge === 'object' ? badge : null;
    if (!data || typeof data.version !== 'string' || data.version === '') {
      versionLink.setAttribute('data-visible', '0');
      versionLink.setAttribute('aria-hidden', 'true');
      versionLink.setAttribute('tabindex', '-1');
      versionLabel.textContent = '';
      versionNumber.textContent = '';
      return null;
    }
    const label = typeof data.label === 'string' && data.label !== '' ? data.label : '新版本 / Update';
    const tip = typeof data.tip === 'string' ? data.tip : '';
    const href = typeof data.href === 'string' && data.href !== ''
      ? data.href
      : 'https://github.com/Feahter/dsh-plugins';
    versionLink.setAttribute('href', href);
    versionLink.setAttribute('title', tip);
    versionLink.setAttribute('aria-label', tip);
    versionLink.setAttribute('data-visible', '1');
    versionLink.removeAttribute('aria-hidden');
    versionLink.removeAttribute('tabindex');
    versionLabel.textContent = label;
    versionNumber.textContent = '↑ v' + data.version;
    return data.version;
  }

  return {
    root,
    setState,
    setTaskBadge,
    setVersionBadge,
    setNotice,
    setHoldFallback,
    setMicNote,
    setLevel,
    setSubtitle,
    setPartial,
    setScale: (value) => setAvatarScale(value),
    setButtonStyle: (value) => setButtonStyle(value),
    setFaceView: (id) => activateFaceView(id),
    setReceipt,
    setReceiptState,
    setCharacter: (id) => selectCharacter(id, false),
    setCollapsed,
    toggleCollapsed,
    // Where the panel was left, so a caller can re-apply it after a remount.
    get position() {
      return { left: px(root.style.left), top: px(root.style.top) };
    },
    get collapsed() {
      return isCollapsed();
    },
    get scale() {
      return avatarScale;
    },
    get buttonStyle() {
      return Object.assign({}, buttonStyle);
    },
    cycleCharacter,
    // 上下文纠错开关：按钮文字就是当前状态，避免面板和设置里的值分歧。
    setContextCorrection: (value) => {
      const on = value !== false;
      contextToggle.setAttribute('data-on', on ? '1' : '0');
      contextToggle.textContent = on ? '上下文纠错 · 开' : '上下文纠错 · 关';
      return on;
    },
    get contextCorrection() {
      return contextToggle.getAttribute('data-on') === '1';
    },
    // The label switches together with the button so the two never disagree.
    setMode: (mode) => {
      const next = mode === 'dictation' ? 'dictation' : 'call';
      modeButton.setAttribute('data-mode', next);
      modeButton.textContent = next === 'dictation' ? '听写' : '对话';
      return next;
    },
    get character() {
      return characterId();
    },
    get mode() {
      return modeButton.getAttribute('data-mode');
    },
    getCharacter: () => characterId(),
    dispose,
  };
}

// Helpers for offline tests (test/avatar-harness.mjs); not used at runtime.
export const __test = {
  pendingTimers: () => activeTimers.size,
  subtitleMax: SUBTITLE_MAX,
  mouthPathFor: (level, id = 'whale') => mouthPathFor(id, level),
};
