// 颜色全部走宿主 DSH 语义 token，明暗主题由宿主负责；这里只管排版和手感。
export const CSS = String.raw`
/* 每个颜色都是「主题变量 --mc-* 优先，否则退回宿主 DSH token」：
   theme.js 只产出 --mc-* 覆盖，preset=auto 时一个都不给，于是完全跟随宿主明暗主题。 */
.mc-root{
  --ink: var(--mc-text, var(--dsw-alias-label-primary));
  --ink2: var(--mc-text-dim, var(--dsw-alias-label-secondary));
  --ink3: color-mix(in srgb, var(--ink2) 72%, transparent);
  --bg: var(--mc-bg, var(--dsw-alias-bg-base));
  --card: var(--mc-card, var(--dsw-alias-bg-layer-2));
  --layer1: var(--mc-card, var(--dsw-alias-bg-layer-1));
  --line: var(--mc-line, var(--dsw-alias-border-l1));
  --line-strong: var(--mc-edge, var(--dsw-alias-border-l2));
  --hover: color-mix(in srgb, var(--ink) 7%, transparent);
  --active: color-mix(in srgb, var(--ink) 12%, transparent);
  --accent: var(--mc-accent, var(--dsw-alias-brand-primary));
  --danger: var(--dsw-alias-state-error-primary);
  --warn: var(--dsw-alias-state-warning-primary, #b1661b);
  --tone-a: var(--mc-tone-a, #3a5bd9);
  --tone-b: var(--mc-tone-b, #0f8f6d);
  --tone-c: var(--mc-tone-c, #b1661b);
  --tone-d: var(--mc-tone-d, #a03a86);
  --tone-e: var(--mc-tone-e, #2f7fa8);
  --tone-f: var(--mc-tone-f, #6b5bd0);
  --ease: cubic-bezier(.2,.8,.2,1);
  --r-lg: var(--dsw-radius-lg, 16px);
  --r-md: var(--dsw-radius-md, 12px);
  --r-sm: var(--dsw-radius-sm, 8px);
  position: absolute; inset: 0; display: flex; flex-direction: column; overflow: hidden;
  background: var(--bg); color: var(--ink); font-size: 13px; line-height: 1.5;
  container-type: inline-size;
}
body[data-ds-dark-theme] .mc-root{ color-scheme: dark; }

/* ---------------------------------------------------------------- 顶栏 */
.mc-bar{
  flex: none; display: flex; align-items: center; gap: 8px; padding: 10px 14px;
  border-bottom: .5px solid var(--line); background: color-mix(in srgb, var(--bg) 86%, transparent);
  backdrop-filter: blur(20px) saturate(160%); position: relative; z-index: 6; min-height: 52px; flex-wrap: wrap;
}
/* macOS 桌面端隐藏了标题栏，红绿灯压在窗口顶部那一条上。和其他入口页一样，
   把本页的主导航行让到它下面，否则「返回对话」会被盖住、点不到。 */
html[data-platform='darwin'] .mc-bar{
  padding-top: calc(10px + var(--dsh-frame-top-clearance, 0px));
}
.mc-bar > .mc-btn, .mc-bar > .mc-anchor, .mc-bar > .mc-split, .mc-bar > .mc-doc, .mc-bar > .mc-brand, .mc-bar > .mc-version{ flex: none; }
.mc-back{ flex: none; padding-left: 7px; color: var(--ink2); }
.mc-back:hover{ color: var(--ink); }
.mc-brand{ display: flex; align-items: center; gap: 8px; min-width: 0; margin-right: 2px; }
.mc-logo{
  width: 28px; height: 28px; flex: none; display: grid; place-items: center; border-radius: 9px; color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, transparent); border: .5px solid color-mix(in srgb, var(--accent) 24%, transparent);
}
.mc-brand-text{ display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.mc-brand b{ font-size: 13.5px; font-weight: 650; letter-spacing: .2px; white-space: nowrap; }
.mc-brand small{ font-size: 10.5px; color: var(--ink3); white-space: nowrap; }
.mc-doc{
  display: inline-flex; align-items: center; gap: 2px; padding: 3px; border-radius: 999px;
  background: color-mix(in srgb, var(--ink) 4%, transparent); border: .5px solid var(--line);
}
.mc-doc .mc-select{ border: 0; background: transparent; padding: 4px 6px; height: 28px; max-width: 210px; }
.mc-doc .mc-select:focus-visible{ box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 26%, transparent); }
.mc-doc .mc-btn{ border-color: transparent; }
.mc-doc .mc-btn:hover{ background: var(--hover); border-color: transparent; }
.mc-bar-end{ display: inline-flex; align-items: center; gap: 2px; flex: none; }
.mc-grow{ flex: 1; min-width: 0; }
.mc-version{
  display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 10px;
  border-radius: 999px; text-decoration: none; white-space: nowrap; flex: none;
  color: var(--dsw-alias-label-primary-foreground, #fff); background: var(--accent);
  font-size: 11.5px; font-weight: 600;
}
.mc-version:hover{ filter: brightness(1.08); }
.mc-version-label{ opacity: .9; font-weight: 500; }
.mc-version-number{ font-variant-numeric: tabular-nums; }

.mc-select, .mc-input, .mc-textarea{
  font: inherit; color: var(--ink); background: var(--card); border: .5px solid var(--line);
  border-radius: var(--r-sm); padding: 5px 8px; outline: none;
}
.mc-select:hover, .mc-input:hover{ border-color: var(--line-strong); }
.mc-select:focus-visible, .mc-input:focus-visible, .mc-textarea:focus-visible{
  border-color: var(--accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 22%, transparent);
}
.mc-select{ max-width: 240px; cursor: pointer; }

.mc-btn{
  display: inline-flex; align-items: center; gap: 5px; font: inherit; font-size: 12px; cursor: pointer;
  padding: 5px 10px; border-radius: 999px; border: .5px solid var(--line); background: transparent; color: var(--ink);
  transition: background .16s var(--ease), border-color .16s var(--ease), transform .12s var(--ease);
  white-space: nowrap;
}
.mc-btn:hover{ background: var(--hover); border-color: var(--line-strong); }
.mc-btn:active{ transform: scale(.97); }
.mc-btn[disabled]{ opacity: .45; cursor: not-allowed; }
.mc-btn.is-primary{ background: var(--accent); border-color: transparent; color: var(--dsw-alias-label-primary-foreground, #fff); }
.mc-btn.is-primary:hover{ filter: brightness(1.06); background: var(--accent); }
.mc-btn.is-danger{ color: var(--danger); border-color: color-mix(in srgb, var(--danger) 40%, transparent); }
.mc-btn.is-danger:hover{ background: color-mix(in srgb, var(--danger) 12%, transparent); }
.mc-icon{ width: 28px; height: 28px; padding: 0; justify-content: center; border-radius: 8px; }
.mc-btn svg{ flex: none; }
.mc-btn:focus-visible, .mc-chip:focus-visible, .mc-root-remove:focus-visible, .mc-menu-item:focus-visible{
  outline: 2px solid color-mix(in srgb, var(--accent) 65%, transparent); outline-offset: 1px;
}
.mc-btn.is-on{ background: color-mix(in srgb, var(--accent) 13%, transparent); border-color: color-mix(in srgb, var(--accent) 42%, transparent); color: var(--ink); }
.mc-btn-sm{ padding: 3px 9px; font-size: 11.5px; min-height: 24px; }
.mc-icon-sm{ width: 24px; height: 24px; padding: 0; border-radius: 7px; }
.mc-btn.mc-link{ align-self: center; border-color: transparent; color: var(--ink2); font-size: 11.5px; padding: 4px 9px; }
.mc-btn.mc-link:hover{ color: var(--accent); background: transparent; }
.mc-count-badge{
  display: inline-flex; align-items: center; justify-content: center; min-width: 17px; height: 17px; padding: 0 5px;
  border-radius: 999px; font-size: 10px; font-weight: 650; font-variant-numeric: tabular-nums;
  color: var(--ink2); background: color-mix(in srgb, var(--ink) 10%, transparent);
}
.mc-btn.mc-local{ border-color: color-mix(in srgb, var(--accent) 28%, var(--line)); }
.mc-btn.mc-local:hover{ border-color: color-mix(in srgb, var(--accent) 55%, var(--line)); }

.mc-split{ display: inline-flex; align-items: center; border: .5px solid var(--line); border-radius: 999px; overflow: hidden; }
.mc-split .mc-btn{ border: 0; border-radius: 0; }
.mc-split .mc-btn + .mc-btn{ border-left: .5px solid var(--line); }

/* ---------------------------------------------------------------- 画布 */
.mc-stage{ position: absolute; inset: 0; overflow: hidden; }
.mc-stage .react-flow{ background: transparent; }
.mc-stage .react-flow__pane{ cursor: grab; }
.mc-stage .react-flow__pane.dragging{ cursor: grabbing; }
.mc-stage .react-flow__attribution{ font-size: 9px; opacity: .4; }
.mc-stage .react-flow__attribution a{ color: var(--ink3); }
.mc-stage .react-flow__controls{
  border-radius: var(--r-md); overflow: hidden; box-shadow: var(--dsw-elevation-soft, 0 6px 20px rgb(0 0 0 / .12));
  border: .5px solid var(--line); background: var(--card);
}
.mc-stage .react-flow__controls-button{
  background: var(--card); border-bottom: .5px solid var(--line); color: var(--ink);
}
.mc-stage .react-flow__controls-button:hover{ background: var(--hover); }
.mc-stage .react-flow__controls-button svg{ fill: currentColor; }
.mc-stage .react-flow__minimap{
  background: color-mix(in srgb, var(--card) 82%, transparent); border-radius: var(--r-md);
  border: .5px solid var(--line); overflow: hidden;
}
.mc-stage .react-flow__minimap-mask{ fill: color-mix(in srgb, var(--bg) 62%, transparent); }

/* 点阵底纹：跟随缩放自己画，不参与世界变换 */
.mc-grid{
  position: absolute; inset: 0; pointer-events: none; z-index: 0;
  background-image: radial-gradient(circle, color-mix(in srgb, var(--ink) 10%, transparent) 1px, transparent 1.2px);
  background-size: 26px 26px;
}

/* ---------------------------------------------------------------- 节点卡片 */
.mc-node{ width: 208px; }
.mc-card{
  --tone: var(--accent);
  position: relative; width: 100%; box-sizing: border-box; text-align: left;
  border: .5px solid var(--line-strong); border-left: 3px solid var(--tone);
  border-radius: var(--r-md); padding: 9px 11px 10px;
  background: color-mix(in srgb, var(--tone) 8%, var(--card));
  color: var(--ink);
  box-shadow: 0 1px 2px rgb(0 0 0 / .06), 0 8px 20px -14px rgb(0 0 0 / .4);
  transition: box-shadow .18s var(--ease), border-color .18s var(--ease), transform .18s var(--ease);
  cursor: grab;
}
.mc-node[data-tone="a"] .mc-card{ --tone: var(--tone-a) }
.mc-node[data-tone="b"] .mc-card{ --tone: var(--tone-b) }
.mc-node[data-tone="c"] .mc-card{ --tone: var(--tone-c) }
.mc-node[data-tone="d"] .mc-card{ --tone: var(--tone-d) }
.mc-node[data-tone="e"] .mc-card{ --tone: var(--tone-e) }
.mc-node[data-tone="f"] .mc-card{ --tone: var(--tone-f) }
.mc-node:hover .mc-card{ box-shadow: 0 1px 2px rgb(0 0 0 / .07), 0 14px 30px -16px rgb(0 0 0 / .5); }
.mc-node.is-selected .mc-card{
  border-color: color-mix(in srgb, var(--tone) 62%, var(--line-strong));
  box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--tone) 50%, transparent), 0 14px 30px -16px rgb(0 0 0 / .45);
}
.mc-node.is-root .mc-card{ border-left-width: 5px; }
.mc-card-text{
  display: block; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 12.5px; line-height: 1.55;
  max-height: 96px; overflow: hidden;
}
.mc-card-text.is-empty{ color: var(--ink3); }
.mc-card-badge{
  display: inline-flex; align-items: center; gap: 3px; margin-top: 5px; font-size: 9.5px;
  color: var(--ink3); letter-spacing: .3px; text-transform: uppercase;
}
.mc-card-edit{
  width: 100%; box-sizing: border-box; font: inherit; font-size: 12.5px; line-height: 1.55; color: var(--ink);
  background: color-mix(in srgb, var(--bg) 55%, transparent); border: .5px solid var(--line-strong);
  border-radius: var(--r-sm); padding: 5px 6px; resize: vertical; min-height: 56px; outline: none;
}
.mc-card-edit:focus{ border-color: var(--accent); }
.mc-card-editing{ position: relative; }
.mc-card-editing .mc-voice{ position: absolute; right: 4px; bottom: 4px; }

/* ---------------------------------------------------------------- 语音按钮 */
.mc-voice{
  display: inline-flex; align-items: center; justify-content: center; gap: 2px;
  width: 26px; height: 26px; padding: 0; border-radius: 999px; cursor: pointer;
  color: var(--ink3); background: color-mix(in srgb, var(--bg) 70%, transparent);
  border: .5px solid var(--line-strong); transition: color .15s var(--ease), background .15s var(--ease);
  flex: none;
}
.mc-voice:hover{ color: var(--ink); background: var(--card); }
.mc-voice.is-live{ color: #fff; background: var(--accent); border-color: transparent; animation: mc-voice-pulse 1.6s var(--ease) infinite; }
.mc-voice.is-waiting{ color: var(--accent); }
.mc-voice.is-error{ color: var(--danger); border-color: color-mix(in srgb, var(--danger) 45%, var(--line-strong)); }
.mc-voice-dots{ font-size: 11px; line-height: 1; }
@keyframes mc-voice-pulse{
  0%, 100%{ box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 55%, transparent); }
  50%{ box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 0%, transparent); }
}
.mc-node .react-flow__handle{
  width: 7px; height: 7px; background: var(--card); border: 1px solid color-mix(in srgb, var(--tone) 70%, var(--line-strong));
  opacity: 0; transition: opacity .15s var(--ease);
}
.mc-node:hover .react-flow__handle, .mc-node.is-selected .react-flow__handle{ opacity: .9; }

.mc-collapse{
  position: absolute; right: -11px; top: 50%; transform: translateY(-50%); z-index: 3;
  width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; cursor: pointer;
  background: var(--card); border: .5px solid var(--line-strong); color: var(--ink2);
  font-size: 10px; line-height: 1; box-shadow: 0 2px 6px rgb(0 0 0 / .12);
}
.mc-collapse:hover{ background: var(--hover); color: var(--ink); }
.mc-collapse[data-hidden="true"]{ right: auto; left: -11px; color: var(--accent); border-color: color-mix(in srgb, var(--accent) 55%, var(--line-strong)); }

/* ---------------------------------------------------------------- 菜单 / 色板 / 主题 */
.mc-anchor{ position: relative; display: inline-flex; }
.mc-menu{
  position: absolute; top: calc(100% + 6px); right: 0; z-index: 20; min-width: 200px;
  padding: 5px; border-radius: var(--r-md); background: var(--card); border: .5px solid var(--line-strong);
  box-shadow: var(--dsw-elevation-prominent, 0 18px 44px rgb(0 0 0 / .22));
  display: flex; flex-direction: column; gap: 1px; animation: mc-pop .14s var(--ease);
}
.mc-menu-title{ padding: 5px 9px 3px; font-size: 10.5px; color: var(--ink3); letter-spacing: .3px; }
.mc-menu-item{
  display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; font: inherit; font-size: 12px;
  padding: 6px 9px; border: 0; border-radius: var(--r-sm); background: transparent; color: var(--ink); cursor: pointer;
}
.mc-menu-item:hover{ background: var(--hover); }
.mc-menu-item[data-on="true"]{ color: var(--accent); }
.mc-menu-item small{ margin-left: auto; color: var(--ink3); font-size: 10px; }
.mc-menu-item .mc-dot{ width: 10px; height: 10px; border-radius: 50%; flex: none; box-shadow: inset 0 0 0 1px rgb(0 0 0 / .18); }
.mc-menu-sep{ height: .5px; margin: 3px 6px; background: var(--line); }
.mc-menu-check{ margin-left: auto; color: var(--accent); }

.mc-swatches{
  position: absolute; top: 58px; left: 50%; transform: translateX(-50%); z-index: 20;
  display: flex; gap: 6px; padding: 7px 9px; border-radius: 999px; background: var(--card);
  border: .5px solid var(--line-strong); box-shadow: var(--dsw-elevation-prominent, 0 18px 44px rgb(0 0 0 / .22));
  animation: mc-pop .14s var(--ease);
}
.mc-swatch{
  width: 20px; height: 20px; padding: 0; border-radius: 50%; cursor: pointer; border: .5px solid rgb(0 0 0 / .18);
  transition: transform .12s var(--ease);
}
.mc-swatch:hover{ transform: scale(1.12); }
.mc-swatch[data-on="true"]{ box-shadow: 0 0 0 2px var(--bg), 0 0 0 3.5px var(--ink); }
.mc-swatch.is-auto{ background: conic-gradient(from 210deg, #3a5bd9, #0f8f6d, #b1661b, #a03a86, #3a5bd9); }

.mc-theme-grid{ display: flex; flex-direction: column; gap: 6px; }
.mc-theme-row{ display: grid; grid-template-columns: 1fr auto 76px; align-items: center; gap: 8px; font-size: 11.5px; color: var(--ink2); }
.mc-theme-row input[type="color"]{
  width: 28px; height: 24px; padding: 0; border: .5px solid var(--line-strong); border-radius: 6px;
  background: transparent; cursor: pointer;
}
.mc-theme-row code{ font-family: var(--dsh-font-family-code, ui-monospace, Menlo, monospace); font-size: 10.5px; color: var(--ink3); }
.mc-preset-row{ display: flex; flex-wrap: wrap; gap: 6px; }

/* ---------------------------------------------------------------- 空态 */
.mc-empty{
  position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 14px; pointer-events: none; z-index: 2; padding: 24px; text-align: center;
}
.mc-empty-card{
  pointer-events: auto; width: min(440px, 100%); display: flex; flex-direction: column; gap: 10px;
  padding: 22px; border-radius: var(--r-lg); border: .5px solid var(--line); background: color-mix(in srgb, var(--card) 90%, transparent);
  box-shadow: var(--dsw-elevation-soft, 0 10px 30px rgb(0 0 0 / .1)); backdrop-filter: blur(18px);
}
.mc-empty-card h2{ margin: 0; font-size: 15px; font-weight: 620; }
.mc-empty-mark{
  align-self: center; width: 34px; height: 34px; display: grid; place-items: center; border-radius: 11px;
  color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent);
  border: .5px solid color-mix(in srgb, var(--accent) 22%, transparent);
}
.mc-empty-kicker{ align-self: center; font-size: 10.5px; letter-spacing: 1.2px; text-transform: uppercase; color: var(--ink3); margin-top: -4px; }
.mc-empty-row{ display: flex; gap: 8px; }
.mc-empty-row .mc-input{ flex: 1; min-width: 0; }
.mc-empty-hint{ font-size: 11px; color: var(--ink3); }

/* ---------------------------------------------------------------- 浮动工具条 */
.mc-toolbar{
  position: absolute; top: 12px; left: 50%; transform: translateX(-50%); z-index: 5;
  display: flex; align-items: center; gap: 6px; padding: 6px 8px; border-radius: 999px;
  background: color-mix(in srgb, var(--card) 92%, transparent); border: .5px solid var(--line-strong);
  box-shadow: var(--dsw-elevation-soft, 0 8px 24px rgb(0 0 0 / .12)); backdrop-filter: blur(18px);
  max-width: min(94cqw, 760px); overflow-x: auto; scrollbar-width: none;
}
.mc-toolbar::-webkit-scrollbar{ display: none; }
.mc-toolbar-hint{ font-size: 11px; color: var(--ink3); padding: 0 6px; white-space: nowrap; }

.mc-corner{
  /* 放左下、缩放控件右侧：右下角留给 MiniMap，避免互相压住 */
  position: absolute; left: 58px; bottom: 14px; z-index: 5; display: flex; align-items: center; gap: 6px;
  font-size: 11px; color: var(--ink3); padding: 5px 9px; border-radius: 999px;
  background: color-mix(in srgb, var(--card) 88%, transparent); border: .5px solid var(--line);
  backdrop-filter: blur(14px); pointer-events: none;
}

/* ---------------------------------------------------------------- 弹层 */
.mc-scrim{
  position: absolute; inset: 0; z-index: 30; display: grid; place-items: center; padding: 20px;
  background: color-mix(in srgb, var(--bg) 55%, transparent); backdrop-filter: blur(3px);
  animation: mc-fade .16s var(--ease);
}
.mc-dialog{
  width: min(520px, 100%); max-height: min(88%, 620px); display: flex; flex-direction: column; overflow: hidden;
  border-radius: var(--r-lg); border: .5px solid var(--line-strong); background: var(--card);
  box-shadow: var(--dsw-elevation-prominent, 0 24px 60px rgb(0 0 0 / .3));
  animation: mc-pop .2s var(--ease);
}
.mc-dialog header{ display: flex; align-items: center; gap: 8px; padding: 14px 16px 10px; }
.mc-dialog header h3{ margin: 0; font-size: 14px; font-weight: 640; flex: 1; }
.mc-dialog .mc-body{ padding: 0 16px 12px; overflow: auto; display: flex; flex-direction: column; gap: 10px; }
.mc-dialog footer{ display: flex; justify-content: flex-end; gap: 8px; padding: 12px 16px; border-top: .5px solid var(--line); }
.mc-dialog p{ margin: 0; font-size: 12px; color: var(--ink2); }
.mc-label{ display: flex; flex-direction: column; gap: 4px; font-size: 11.5px; color: var(--ink2); }
.mc-textarea{ resize: vertical; min-height: 62px; font-family: inherit; }
.mc-count{ display: flex; gap: 6px; flex-wrap: wrap; }
.mc-count .mc-btn{ min-width: 36px; justify-content: center; }
.mc-count .mc-btn.is-on{ background: color-mix(in srgb, var(--accent) 16%, transparent); border-color: var(--accent); color: var(--ink); }

.mc-picks{ display: flex; flex-direction: column; gap: 4px; }
.mc-pick{
  display: flex; align-items: flex-start; gap: 8px; padding: 7px 9px; border-radius: var(--r-sm);
  border: .5px solid transparent; cursor: pointer; font-size: 12px; line-height: 1.5;
}
.mc-pick:hover{ background: var(--hover); }
.mc-pick.is-on{ background: color-mix(in srgb, var(--accent) 12%, transparent); border-color: color-mix(in srgb, var(--accent) 40%, transparent); }
.mc-pick input{ margin: 3px 0 0; flex: none; accent-color: var(--accent); }
.mc-pick span{ min-width: 0; overflow-wrap: anywhere; }
.mc-pick small{ display: block; color: var(--ink3); font-size: 10.5px; }

.mc-toast{
  position: absolute; left: 50%; bottom: 18px; transform: translateX(-50%); z-index: 40;
  padding: 7px 14px; border-radius: 999px; font-size: 12px; max-width: 80%;
  background: var(--dsw-alias-bg-overlay, var(--card)); color: var(--ink);
  border: .5px solid var(--line-strong); box-shadow: var(--dsw-elevation-soft, 0 8px 24px rgb(0 0 0 / .16));
  animation: mc-rise .2s var(--ease);
}
.mc-toast[data-kind="error"]{ color: var(--danger); border-color: color-mix(in srgb, var(--danger) 45%, transparent); }

.mc-center{ flex: 1; display: grid; place-items: center; padding: 30px; color: var(--ink2); font-size: 12.5px; }


/* ---------------------------------------------------------------- 本地文件抽屉 */
.mc-drawer-wrap{
  position: absolute; inset: 0; z-index: 25; display: flex; justify-content: flex-end;
  background: color-mix(in srgb, var(--ink) 12%, transparent); animation: mc-fade .16s var(--ease);
}
.mc-drawer{
  width: min(430px, 94%); height: 100%; display: flex; flex-direction: column; overflow: hidden;
  background: color-mix(in srgb, var(--card) 96%, var(--bg)); border-left: .5px solid var(--line-strong);
  box-shadow: -18px 0 50px rgb(0 0 0 / .18); animation: mc-slide-in .22s var(--ease);
}
.mc-drawer-head{ flex: none; display: flex; align-items: flex-start; gap: 10px; padding: 16px 16px 12px; border-bottom: .5px solid var(--line); }
.mc-drawer-title{ display: flex; gap: 10px; flex: 1; min-width: 0; align-items: flex-start; }
.mc-drawer-icon{
  width: 32px; height: 32px; flex: none; display: grid; place-items: center; border-radius: 10px;
  color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent);
}
.mc-drawer-head h3{ margin: 0; font-size: 14px; font-weight: 650; }
.mc-drawer-head p{ margin: 2px 0 0; font-size: 11px; color: var(--ink3); line-height: 1.45; }
.mc-drawer-toolbar{ flex: none; display: flex; gap: 8px; padding: 12px 16px; align-items: center; }
.mc-search{
  flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; padding: 0 9px;
  border-radius: 999px; background: color-mix(in srgb, var(--ink) 5%, transparent);
  border: .5px solid var(--line); color: var(--ink3);
}
.mc-search:focus-within{ border-color: var(--accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 18%, transparent); }
.mc-search .mc-input{ flex: 1; min-width: 0; border: 0; background: transparent; padding: 6px 0; box-shadow: none; }
.mc-search .mc-input::-webkit-search-cancel-button{ -webkit-appearance: none; }
.mc-drawer-toolbar .mc-btn{ flex: none; }
.mc-drawer-scroll{ flex: 1; min-height: 0; overflow-y: auto; padding: 0 16px 20px; display: flex; flex-direction: column; gap: 12px; }
/* 抽屉内容是滚动容器：不让各区块在纵向 flex 里被压缩（否则展开的根目录会被裁掉）。 */
.mc-drawer-scroll > *{ flex: none; }
.mc-banner{
  display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: var(--r-sm); font-size: 11.5px;
  background: color-mix(in srgb, var(--danger) 10%, transparent);
  border: .5px solid color-mix(in srgb, var(--danger) 35%, transparent); color: var(--danger);
}
.mc-banner span{ flex: 1; min-width: 0; }
.mc-banner .mc-btn{ flex: none; }
.mc-roots{
  border: .5px solid var(--line); border-radius: var(--r-md);
  background: color-mix(in srgb, var(--bg) 55%, transparent); overflow: hidden;
}
.mc-roots summary{
  list-style: none; cursor: pointer; display: flex; align-items: center; gap: 8px; padding: 9px 11px;
  font-size: 12px; font-weight: 600; color: var(--ink); user-select: none;
}
.mc-roots summary::-webkit-details-marker{ display: none; }
.mc-roots summary::before{
  content: ''; width: 5px; height: 5px; border-right: 1.3px solid var(--ink3); border-bottom: 1.3px solid var(--ink3);
  transform: rotate(-45deg); transition: transform .16s var(--ease); margin-right: 2px;
}
.mc-roots[open] summary::before{ transform: rotate(45deg); }
.mc-roots-count{ margin-left: auto; font-size: 10.5px; color: var(--ink3); font-weight: 500; }
.mc-drawer-hint{ margin: 0 11px 8px; font-size: 11px; color: var(--ink3); line-height: 1.5; }
.mc-root-list{ display: flex; flex-direction: column; gap: 2px; margin: 0 7px 8px; }
.mc-root-row{ display: flex; align-items: center; gap: 6px; padding: 4px 5px; font-size: 11px; color: var(--ink2); border-radius: 6px; }
.mc-root-row:hover{ background: var(--hover); }
.mc-root-row > span{ flex: none; display: inline-flex; color: var(--ink3); }
.mc-root-row > .mc-root-path{ flex: 1; min-width: 0; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mc-root-row.is-missing .mc-root-path{ color: var(--danger); text-decoration: line-through; text-decoration-color: color-mix(in srgb, var(--danger) 50%, transparent); }
.mc-root-row > .mc-root-missing{ font-size: 10px; color: var(--danger); white-space: nowrap; }
.mc-root-remove{
  flex: none; display: grid; place-items: center; width: 22px; height: 22px; padding: 0; border: 0;
  border-radius: 6px; background: transparent; color: var(--ink3); cursor: pointer;
}
.mc-root-remove:hover{ color: var(--danger); background: color-mix(in srgb, var(--danger) 10%, transparent); }
.mc-root-remove[disabled]{ opacity: .4; cursor: not-allowed; }
.mc-root-add{ display: flex; gap: 6px; margin: 0 11px 11px; }
.mc-root-add .mc-input{ flex: 1; min-width: 0; font-size: 11.5px; padding: 5px 7px; }
.mc-root-add .mc-btn{ flex: none; font-size: 11.5px; padding: 5px 9px; }
.mc-filter-row{ display: flex; flex-wrap: wrap; gap: 5px; }
.mc-chip{
  display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 999px;
  border: .5px solid var(--line); background: transparent; color: var(--ink2); font: inherit; font-size: 11px; cursor: pointer;
}
.mc-chip:hover{ background: var(--hover); color: var(--ink); }
.mc-chip.is-on{ background: color-mix(in srgb, var(--accent) 13%, transparent); border-color: color-mix(in srgb, var(--accent) 45%, transparent); color: var(--ink); }
.mc-chip-count{ font-size: 10px; color: var(--ink3); font-variant-numeric: tabular-nums; }
.mc-drawer-note{ margin: 0; font-size: 10.5px; color: var(--warn); }
.mc-file-list{ display: flex; flex-direction: column; gap: 8px; }
.mc-file{
  display: flex; flex-direction: column; gap: 7px; padding: 10px 11px; border-radius: var(--r-md);
  border: .5px solid var(--line); background: color-mix(in srgb, var(--bg) 55%, transparent);
  transition: border-color .16s var(--ease), background .16s var(--ease);
}
.mc-file:hover{ border-color: var(--line-strong); background: var(--card); }
.mc-file.is-managed{ border-color: color-mix(in srgb, var(--accent) 24%, var(--line)); }
.mc-file-head{ display: flex; align-items: flex-start; gap: 8px; }
.mc-file-icon{
  flex: none; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 8px;
  color: var(--ink2); background: color-mix(in srgb, var(--ink) 6%, transparent);
}
.mc-file-names{ flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.mc-file-name{ font-size: 12px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mc-file-path{ font-size: 10.5px; color: var(--ink3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mc-file-ext{
  flex: none; font-size: 9px; font-weight: 700; letter-spacing: .4px; padding: 2px 6px; border-radius: 5px;
  color: var(--ink2); background: color-mix(in srgb, var(--ink) 7%, transparent); border: .5px solid var(--line);
}
.mc-file-ext[data-format="json-canvas"]{ color: var(--tone-a); }
.mc-file-ext[data-format="freemind"]{ color: var(--tone-b); }
.mc-file-ext[data-format="opml"]{ color: var(--tone-c); }
.mc-file-ext[data-format="xmind"]{ color: var(--tone-d); }
.mc-file-ext[data-format="ithoughts"]{ color: var(--tone-e); }
.mc-file-ext[data-format="json"]{ color: var(--tone-f); }
.mc-file-meta{ display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 10.5px; color: var(--ink3); }
.mc-file-badge{
  display: inline-flex; align-items: center; gap: 4px; padding: 1px 6px; border-radius: 999px;
  font-size: 10px; border: .5px solid var(--line); color: var(--ink2);
}
.mc-file-badge::before{ content: ''; width: 5px; height: 5px; border-radius: 50%; background: var(--accent); }
.mc-file-badge.is-stale{ color: var(--warn); border-color: color-mix(in srgb, var(--warn) 40%, transparent); }
.mc-file-badge.is-stale::before{ background: var(--warn); }
.mc-file-actions{ display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
.mc-file-actions .mc-btn[data-action="reveal"]{ margin-left: auto; color: var(--ink2); }
.mc-file-skeletons{ display: flex; flex-direction: column; gap: 8px; }
.mc-file-skeleton{
  height: 74px; border-radius: var(--r-md); border: .5px solid var(--line);
  background: linear-gradient(100deg, color-mix(in srgb, var(--ink) 5%, transparent) 30%, color-mix(in srgb, var(--ink) 9%, transparent) 50%, color-mix(in srgb, var(--ink) 5%, transparent) 70%);
  background-size: 200% 100%; animation: mc-shimmer 1.2s linear infinite;
}
.mc-drawer-empty{
  display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; padding: 26px 14px;
  color: var(--ink2); border: .5px dashed var(--line-strong); border-radius: var(--r-md);
  background: color-mix(in srgb, var(--bg) 40%, transparent);
}
.mc-drawer-empty-icon{
  display: grid; place-items: center; width: 38px; height: 38px; border-radius: 12px;
  color: var(--ink3); background: color-mix(in srgb, var(--ink) 6%, transparent);
}
.mc-drawer-empty b{ font-size: 12.5px; font-weight: 600; color: var(--ink); }
.mc-drawer-empty p{ margin: 0; font-size: 11px; color: var(--ink3); line-height: 1.55; max-width: 280px; }
@keyframes mc-slide-in{ from{ opacity: 0; transform: translateX(18px) } }
@keyframes mc-shimmer{ from{ background-position: 200% 0 } to{ background-position: -200% 0 } }

@keyframes mc-fade{ from{ opacity: 0 } }
@keyframes mc-pop{ from{ opacity: 0; transform: translateY(8px) scale(.985) } }
@keyframes mc-rise{ from{ opacity: 0; transform: translate(-50%, 8px) } }

@media (prefers-reduced-motion: reduce){
  .mc-root *{ animation-duration: .001ms !important; transition-duration: .001ms !important; }
}
@container (max-width: 1180px){
  .mc-brand small{ display: none; }
  .mc-import .mc-btn-label, .mc-split .mc-btn-label{ display: none; }
  .mc-select{ max-width: 170px; }
}
@container (max-width: 980px){
  .mc-brand-text{ display: none; }
  .mc-theme-btn .mc-btn-label, .mc-export-btn .mc-btn-label{ display: none; }
  .mc-doc .mc-select{ max-width: 140px; }
}
@container (max-width: 760px){
  .mc-back .mc-btn-label{ display: none; }
  .mc-local .mc-btn-label{ display: none; }
  .mc-bar{ row-gap: 6px; }
  .mc-select{ max-width: 120px; }
}
@container (max-width: 620px){
  .mc-bar{ padding-left: 10px; padding-right: 10px; padding-bottom: 8px; gap: 6px; }
  .mc-select{ max-width: 110px; }
  .mc-toolbar-hint{ display: none; }
}
`
