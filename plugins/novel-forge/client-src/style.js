// 一套 CSS：宣纸、墨、朱砂。没有渐变仪表盘，只有细线、留白和衬线标题。
// 主题变量挂在 .nf-root 上，暗色跟随 prefers-color-scheme 与宿主 data-ds-dark-theme。
export const CSS = String.raw`
.nf-root{
  --nf-paper: #f7f4ee;
  --nf-paper-2: #fbf9f4;
  --nf-card: #fffdf8;
  --nf-card-2: #f1ece1;
  --nf-ink: #1f1d1a;
  --nf-ink-2: #5c574e;
  --nf-ink-3: #746e62;
  --nf-line: #e2dbcd;
  --nf-line-2: #d2c8b5;
  --nf-cinnabar: #b23a2f;
  --nf-cinnabar-2: #8f2c23;
  --nf-magenta: #a83268;
  --nf-cinnabar-soft: rgba(178, 58, 47, .07);
  --nf-radius-sm: 2px; --nf-radius-md: 4px; --nf-radius-lg: 8px;
  --nf-focus-width: 2px; --nf-focus-offset: 2px;
  --nf-space-1: 4px; --nf-space-2: 8px; --nf-space-3: 12px;
  --nf-space-4: 16px; --nf-space-5: 24px; --nf-space-6: 32px;
  --nf-space-7: 40px; --nf-space-8: 48px;
  --nf-text-xs: 12px; --nf-text-sm: 13px; --nf-text-md: 15px;
  --nf-text-lg: 16px; --nf-text-xl: 20px; --nf-text-2xl: 32px; --nf-text-3xl: 40px;
  --nf-dur-fast: 140ms; --nf-dur-base: 220ms; --nf-dur-slow: 300ms;
  --nf-ease-out: cubic-bezier(.16, 1, .3, 1); --nf-ease-in: cubic-bezier(.7, 0, .84, 0);
  --nf-ok: #3f6b4f;
  --nf-warn: #9a6b1f;
  --nf-note: #5e6b7a;
  --nf-shadow: 0 1px 0 rgba(31, 29, 26, .06);
  --nf-serif: "Songti SC", "Noto Serif SC", "Source Han Serif SC", "STSong", serif;
  --nf-sans: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Helvetica Neue", sans-serif;
  --nf-mono: "SF Mono", ui-monospace, Menlo, Consolas, monospace;
  --nf-ease: cubic-bezier(.2, .8, .2, 1);
  position: absolute; inset: 0; display: flex; flex-direction: column; overflow: hidden;
  background: var(--nf-paper);
  color: var(--nf-ink); font-family: var(--nf-sans); font-size: var(--nf-text-md); line-height: 1.6;
  -webkit-font-smoothing: antialiased;
}
.nf-root *, .nf-root *::before, .nf-root *::after{ box-sizing: border-box; }
.nf-root button{ font-family: inherit; }
.nf-root :is(button,a,input,textarea,select):focus-visible{
  outline: var(--nf-focus-width) solid var(--nf-cinnabar);
  outline-offset: var(--nf-focus-offset);
}
.nf-root ::selection{ background: rgba(178, 58, 47, .16); }

@media (prefers-color-scheme: dark){
  .nf-root{
    --nf-paper: #16150f;
    --nf-paper-2: #1a1913;
    --nf-card: #1e1c16;
    --nf-card-2: #262319;
    --nf-ink: #ece6d8;
    --nf-ink-2: #a9a294;
    --nf-ink-3: #8a8375;
    --nf-line: #302c22;
    --nf-line-2: #413b2d;
    --nf-cinnabar: #d2604f;
    --nf-cinnabar-2: #e07a68;
    --nf-magenta: #d36b9a;
    --nf-cinnabar-soft: rgba(210, 96, 79, .1);
    --nf-dur-fast: 140ms; --nf-dur-base: 220ms; --nf-dur-slow: 300ms;
    --nf-ease-out: cubic-bezier(.16, 1, .3, 1); --nf-ease-in: cubic-bezier(.7, 0, .84, 0);
    --nf-ok: #7fae8d;
    --nf-warn: #c79a4f;
    --nf-note: #93a1b2;
    --nf-shadow: 0 1px 0 rgba(0, 0, 0, .2), 0 16px 40px -28px #000;
    background: var(--nf-paper);
  }
}
body[data-ds-dark-theme] .nf-root{
  --nf-paper: #16150f;
  --nf-paper-2: #1a1913;
  --nf-card: #1e1c16;
  --nf-card-2: #262319;
  --nf-ink: #ece6d8;
  --nf-ink-2: #a9a294;
  --nf-ink-3: #8a8375;
  --nf-line: #302c22;
  --nf-line-2: #413b2d;
  --nf-cinnabar: #d2604f;
  --nf-cinnabar-2: #e07a68;
  --nf-magenta: #d36b9a;
  --nf-cinnabar-soft: rgba(210, 96, 79, .1);
  --nf-dur-fast: 140ms; --nf-dur-base: 220ms; --nf-dur-slow: 300ms;
  --nf-ease-out: cubic-bezier(.16, 1, .3, 1); --nf-ease-in: cubic-bezier(.7, 0, .84, 0);
  --nf-ok: #7fae8d;
  --nf-warn: #c79a4f;
  --nf-note: #93a1b2;
}

/* ------------------------------------------------------------- 顶栏 */
.nf-top{
  border-bottom: 1px solid var(--nf-line); background: var(--nf-paper);
}
.nf-brand b{
  font-family: var(--nf-serif); font-size: 19px; font-weight: 600; letter-spacing: .18em;
}
.nf-brand small{ font-size: 10px; color: var(--nf-ink-3); letter-spacing: .16em; }
.nf-top-rule{ background: var(--nf-line); }
.nf-grow{ flex: 1 1 auto; min-width: 0; }
.nf-version{
  display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 10px;
  border-radius: 999px; text-decoration: none; white-space: nowrap; flex: none;
  color: var(--nf-paper); background: var(--nf-cinnabar); font-size: 11.5px; font-weight: 600;
}
.nf-version:hover{ filter: brightness(1.08); }
.nf-version-label{ opacity: .92; font-weight: 500; }
.nf-version-number{ font-variant-numeric: tabular-nums; }

.nf-icon-btn{
  display: inline-flex; align-items: center; gap: 5px; border: 0; background: transparent;
  color: var(--nf-ink-2); font-size: 12px; padding: 6px 9px; border-radius: 4px; cursor: pointer;
  transition: color .16s var(--nf-ease), background .16s var(--nf-ease);
}
.nf-icon-btn:hover{ color: var(--nf-ink); background: rgba(31, 29, 26, .05); }
.nf-icon-btn:focus-visible{ outline: var(--nf-focus-width) solid var(--nf-cinnabar); outline-offset: var(--nf-focus-offset); }

/* ------------------------------------------------------------- 通用按钮 */
.nf-btn{
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  border: 1px solid var(--nf-line-2); background: transparent; color: var(--nf-ink);
  font-size: 12.5px; padding: 7px 14px; border-radius: 2px; cursor: pointer;
  transition: background .18s var(--nf-ease), border-color .18s var(--nf-ease), color .18s var(--nf-ease), transform .12s var(--nf-ease);
  white-space: nowrap;
}
.nf-btn:hover{ background: rgba(31, 29, 26, .045); border-color: var(--nf-ink-3); }
.nf-btn:active{ transform: translateY(1px); }
.nf-btn:focus-visible{ outline: var(--nf-focus-width) solid var(--nf-cinnabar); outline-offset: var(--nf-focus-offset); }
.nf-btn:disabled{ opacity: .42; cursor: not-allowed; transform: none; }
.nf-btn-sm{ font-size: 11.5px; padding: 4px 10px; }
.nf-btn-primary{
  background: var(--nf-ink); border-color: var(--nf-ink); color: var(--nf-paper);
  letter-spacing: .04em;
}
.nf-btn-primary:hover{ background: var(--nf-ink-2); border-color: var(--nf-ink-2); color: var(--nf-paper); }
.nf-btn-accent{ border-color: var(--nf-cinnabar); color: var(--nf-cinnabar); }
.nf-btn-accent:hover{ background: var(--nf-cinnabar); color: var(--nf-paper); border-color: var(--nf-cinnabar); }
.nf-btn-quiet{ border-color: transparent; color: var(--nf-ink-2); }
.nf-btn-quiet:hover{ color: var(--nf-ink); border-color: transparent; background: rgba(31, 29, 26, .05); }
.nf-btn-danger{ color: var(--nf-cinnabar); border-color: transparent; }
.nf-btn-danger:hover{ background: var(--nf-cinnabar); color: var(--nf-paper); }

.nf-spinner{
  display: inline-block; border: 1.5px solid currentColor; border-right-color: transparent;
  border-radius: 50%; animation: nf-spin .7s linear infinite; vertical-align: -2px;
}
@keyframes nf-spin{ to{ transform: rotate(360deg); } }

/* ------------------------------------------------------------- 书架 */
.nf-body{ flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.nf-scroll{ flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.nf-shelf-head h1{
  margin: 0; font-family: var(--nf-serif); font-size: 27px; font-weight: 600; letter-spacing: .08em;
}
.nf-shelf-head p{ margin: 5px 0 0; color: var(--nf-ink-3); font-size: 12px; letter-spacing: .04em; }
.nf-shelf-head .nf-grow{ flex: 1; }
.nf-hairline{ height: 1px; background: var(--nf-line); margin: 0 0 22px; }


.nf-card{
  background: var(--nf-card); border: 1px solid var(--nf-line); border-radius: 3px;
  box-shadow: var(--nf-shadow);
  transition: border-color .2s var(--nf-ease), transform .2s var(--nf-ease);
}
.nf-card::before{
  content: ''; position: absolute; left: 0; top: 14px; bottom: 14px; width: 2px;
  background: var(--nf-cinnabar); opacity: 0; transition: opacity .2s var(--nf-ease);
}
.nf-card:hover{ border-color: var(--nf-line-2); transform: translateY(-1px); }
.nf-card:hover::before{ opacity: .8; }
.nf-card-top time{ margin-left: auto; color: var(--nf-ink-3); font-size: 10.5px; letter-spacing: .04em; }
.nf-card-title{
  margin: 0 0 6px; font-family: var(--nf-serif); font-size: 20px; font-weight: 600;
  letter-spacing: .03em; line-height: 1.35;
}
.nf-premise{
  margin: 0; color: var(--nf-ink-2); font-size: 12px; line-height: 1.75;
  display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
}
.nf-card-meta{ display: flex; align-items: center; gap: 10px; margin-top: auto; padding-top: 16px; color: var(--nf-ink-3); font-size: 11px; }
.nf-card-meta .nf-grow{ flex: 1; }
.nf-card-nums{ font-size: 10.5px; color: var(--nf-ink-3); letter-spacing: .03em; }
.nf-card-actions{ border-top: 1px dashed var(--nf-line); }
.nf-card-actions .nf-grow{ flex: 1; }

.nf-progress{
  display: block; position: relative; height: 3px; background: var(--nf-line); border-radius: 2px; overflow: hidden;
}
.nf-progress i{ position: absolute; inset: 0 auto 0 0; background: var(--nf-ink); transition: width .5s var(--nf-ease); }
.nf-progress-accent i{ background: var(--nf-cinnabar); }

/* 徽章 */
.nf-badge{
  display: inline-flex; align-items: center; gap: 4px; padding: 1px 7px; font-size: 10px;
  border: 1px solid var(--nf-line-2); border-radius: 2px; color: var(--nf-ink-2);
  letter-spacing: .08em; line-height: 1.7; white-space: nowrap;
}
.nf-badge-accent{ color: var(--nf-cinnabar); border-color: color-mix(in srgb, var(--nf-cinnabar) 34%, transparent); }
.nf-badge-ok{ color: var(--nf-ok); border-color: color-mix(in srgb, var(--nf-ok) 34%, transparent); }
.nf-badge-warn{ color: var(--nf-warn); border-color: color-mix(in srgb, var(--nf-warn) 34%, transparent); }
.nf-badge-muted{ color: var(--nf-ink-3); border-color: var(--nf-line); }
.nf-badge-inverse{ background: var(--nf-ink); color: var(--nf-paper); border-color: var(--nf-ink); }

/* 状态点 */
.nf-dot{ display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: var(--nf-line-2); flex: none; }
.nf-dot.is-done{ background: var(--nf-ink); }
.nf-dot.is-running{ background: var(--nf-cinnabar); box-shadow: 0 0 0 3px var(--nf-cinnabar-soft); animation: nf-pulse 1.6s ease-in-out infinite; }
.nf-dot.is-error{ background: var(--nf-cinnabar); }
.nf-dot.is-partial{ background: linear-gradient(90deg, var(--nf-ink) 50%, var(--nf-line-2) 50%); }
.nf-dot.is-paused{ background: var(--nf-warn); }
.nf-dot.is-idle{ background: transparent; border: 1px solid var(--nf-line-2); }
@keyframes nf-pulse{ 0%, 100%{ opacity: 1; } 50%{ opacity: .45; } }

/* 空态 */
.nf-empty-mark{
  border: 1px solid var(--nf-line-2); border-radius: 50%;
  font-family: var(--nf-serif); font-size: 26px; color: var(--nf-cinnabar);
  background: var(--nf-card); box-shadow: inset 0 0 0 5px var(--nf-paper);
}
.nf-empty h2{ margin: 0 0 10px; font-family: var(--nf-serif); font-size: 24px; font-weight: 600; letter-spacing: .06em; }
.nf-empty p{ margin: 0 0 10px; color: var(--nf-ink-2); font-size: 12.5px; line-height: 1.9; }
.nf-sample{
  margin: 24px 0 22px; padding: 14px 16px; border: 1px dashed var(--nf-line-2); border-radius: 3px;
  color: var(--nf-ink-2); font-size: 12px; line-height: 1.8; text-align: left; background: var(--nf-paper-2);
}
.nf-sample b{ display: block; font-size: 10px; letter-spacing: .14em; color: var(--nf-ink-3); margin-bottom: 6px; font-weight: 500; }

.nf-muted{ color: var(--nf-ink-3); }
.nf-fade{ opacity: .55; }

/* ------------------------------------------------------------- 新建 */
.nf-create{ max-width: 900px; margin: 0 auto; padding: 32px 32px 96px; }
.nf-create-head h1{ margin: 0; font-family: var(--nf-serif); font-size: 26px; font-weight: 600; letter-spacing: .06em; }
.nf-create-head p{ margin: 8px 0 0; color: var(--nf-ink-2); font-size: 12px; }
.nf-create-grid{ display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; align-items: start; }
.nf-create-fields{ min-width: 0; margin: 0; padding: 0; border: 0; display: flex; flex-direction: column; gap: 16px; }
.nf-create .nf-btn, .nf-create .nf-select, .nf-create .nf-input{ min-height: 44px; }
.nf-create .nf-btn-sm{ padding-left: 12px; padding-right: 12px; }
@media (max-width: 940px){ .nf-create{ padding: 24px 16px 80px; } }

.nf-template-bar{
  border: 1px solid var(--nf-line); border-radius: 4px; background: var(--nf-paper-2);
  padding: 12px 16px; display: flex; flex-direction: column; gap: 8px;
}
.nf-template-row .nf-label{ flex: none; }
.nf-template-select{ flex: 1 1 220px; min-width: 0; max-width: 360px; }
.nf-template-save .nf-input{ flex: 1 1 200px; min-width: 0; }
.nf-template-undo{ display: flex; align-items: center; gap: 8px; flex-wrap: wrap; color: var(--nf-ink-2); font-size: 11px; }
.nf-template-manage{ color: var(--nf-ink-2); font-size: 11px; }
.nf-template-manage > summary{ cursor: pointer; min-height: 44px; display: flex; align-items: center; }
.nf-template-manage > .nf-btn{ margin-bottom: 8px; }

.nf-label{
  display: flex; align-items: baseline; gap: 8px; font-size: 11px; letter-spacing: .12em;
  color: var(--nf-ink-2); text-transform: none;
}
.nf-label em{ font-style: normal; color: var(--nf-ink-3); font-size: 10px; letter-spacing: .02em; }
.nf-input, .nf-textarea, .nf-select{
  width: 100%; font-family: var(--nf-sans); font-size: 13px; color: var(--nf-ink);
  background: var(--nf-card); border: 1px solid var(--nf-line); border-radius: 2px;
  padding: 9px 11px; outline: none; transition: border-color .16s var(--nf-ease), box-shadow .16s var(--nf-ease);
}
.nf-input:hover, .nf-textarea:hover, .nf-select:hover{ border-color: var(--nf-line-2); }
.nf-input:focus, .nf-textarea:focus, .nf-select:focus{
  border-color: var(--nf-cinnabar); box-shadow: 0 0 0 3px var(--nf-cinnabar-soft);
}
.nf-textarea{ resize: vertical; min-height: 80px; line-height: 1.85; }
.nf-textarea-launch{
  height: min(52vh, 468px); min-height: 300px; overflow: auto; font-family: var(--nf-serif);
  font-size: 15px; line-height: 1.95; letter-spacing: .02em;
}
.nf-create-wrap{ flex-wrap: wrap; }
.nf-create-wrap .nf-input{ min-width: 0; flex: 1 1 160px; }
.nf-create-actions{ display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.nf-create-actions .nf-muted{ color: var(--nf-ink-2); font-size: 11px; line-height: 1.7; }
.nf-run-settings > summary{ cursor: pointer; color: var(--nf-ink); min-height: 44px; display: flex; align-items: center; }
.nf-run-settings > .nf-form{ margin-top: 16px; }
.nf-estimate-inline{ position: static; margin-top: 16px; box-shadow: none; }
.nf-launch-issues{
  border-left: 2px solid var(--nf-cinnabar); background: var(--nf-cinnabar-soft);
  padding: 12px 16px; color: var(--nf-ink-2); font-size: 12px; line-height: 1.8;
}
.nf-launch-issues b{ display: block; color: var(--nf-ink); font-weight: 600; margin-bottom: 8px; }
.nf-launch-issues ul{ margin: 0; padding-left: 16px; }
.nf-launch-issues li{ margin: 0 0 8px; }
.nf-launch-issues li span{ display: block; color: var(--nf-ink); }
.nf-launch-issues li em{ display: block; font-style: normal; color: var(--nf-ink-2); }
.nf-launch-issues p{ margin: 8px 0 0; color: var(--nf-ink-2); font-size: 11px; }
.nf-select{ appearance: none; cursor: pointer; padding-right: 30px;
  background-image: linear-gradient(45deg, transparent 50%, var(--nf-ink-3) 50%), linear-gradient(135deg, var(--nf-ink-3) 50%, transparent 50%);
  background-position: calc(100% - 15px) 52%, calc(100% - 11px) 52%;
  background-size: 4px 4px, 4px 4px; background-repeat: no-repeat;
}
.nf-row-3{ display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
@media (max-width: 560px){ .nf-row-3{ grid-template-columns: minmax(0, 1fr); } }

.nf-switch-row{
  display: flex; align-items: flex-start; gap: 12px; text-align: left; width: 100%;
  border: 1px solid var(--nf-line); background: var(--nf-card); border-radius: 3px;
  padding: 12px 14px; cursor: pointer; color: var(--nf-ink); font-size: 12.5px;
  transition: border-color .16s var(--nf-ease), background .16s var(--nf-ease);
}
.nf-switch-row:hover{ border-color: var(--nf-line-2); }
.nf-switch-row:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: 2px; }
.nf-switch{ flex: none; width: 30px; height: 17px; border-radius: 9px; background: var(--nf-line-2); position: relative; margin-top: 2px; transition: background .2s var(--nf-ease); }
.nf-switch i{ position: absolute; top: 2px; left: 2px; width: 13px; height: 13px; border-radius: 50%; background: var(--nf-card); transition: transform .2s var(--nf-ease); box-shadow: 0 1px 2px rgba(0,0,0,.2); }
.nf-switch-row.is-on .nf-switch{ background: var(--nf-cinnabar); }
.nf-switch-row.is-on .nf-switch i{ transform: translateX(13px); }
.nf-switch-text{ display: flex; flex-direction: column; gap: 2px; }
.nf-switch-text b{ font-weight: 500; }
.nf-switch-text small{ color: var(--nf-ink-3); font-size: 10.5px; line-height: 1.6; }

.nf-estimate{
  position: sticky; top: 0; background: var(--nf-card); border: 1px solid var(--nf-line);
  border-radius: 3px; padding: 20px; box-shadow: var(--nf-shadow);
}
.nf-estimate h3{
  margin: 0 0 16px; font-family: var(--nf-serif); font-size: 15px; font-weight: 600; letter-spacing: .12em;
  padding-bottom: 12px; border-bottom: 1px solid var(--nf-line);
}
.nf-est-row{ display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 7px 0; font-size: 12px; color: var(--nf-ink-2); }
.nf-est-row b{ font-family: var(--nf-serif); font-size: 15px; font-weight: 600; color: var(--nf-ink); letter-spacing: .02em; }
.nf-est-note{ margin: 14px 0 0; padding-top: 12px; border-top: 1px dashed var(--nf-line); color: var(--nf-ink-3); font-size: 10.5px; line-height: 1.8; }
.nf-est-bar{ margin: 12px 0 2px; }
.nf-actions .nf-grow{ flex: 1; }

/* ------------------------------------------------------------- 工作台 */
.nf-workbench.no-drawer{ grid-template-columns: 252px minmax(0, 1fr); }
/* 窄屏才显示紧凑运行条（宽屏用右侧抽屉）；基础规则须在媒体查询之前，避免同权重覆盖。 */
.nf-runbar{ display: none; }
@media (max-width: 1080px){
  .nf-workbench .nf-drawer{ display: none; }
  .nf-workbench.no-drawer{ grid-template-columns: 216px minmax(0, 1fr); }
  /* 抽屉被隐藏后，顶部紧凑运行条接管进度与取消。 */
  .nf-runbar{
    display: flex; align-items: center; gap: 8px; flex-basis: 100%; order: 10;
    padding: 6px 10px; border: 1px solid var(--nf-line); border-radius: 3px;
    background: var(--nf-paper-2); font-size: 11px; color: var(--nf-ink-2);
  }
  .nf-runbar-label{ min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}

/* 阶段轨 */
.nf-rail{
  border-right: 1px solid var(--nf-line);
  background: var(--nf-paper-2);
}
.nf-rail-head b{ font-size: 10px; letter-spacing: .18em; color: var(--nf-ink-3); font-weight: 500; }
.nf-rail-head span{ font-size: 10px; color: var(--nf-ink-3); }
.nf-rail-item{
  border: 0; background: transparent; color: var(--nf-ink);
  cursor: pointer; font-size: 12.5px;
  transition: background .16s var(--nf-ease);
}
.nf-rail-item:hover{ background: rgba(31, 29, 26, .04); }
.nf-rail-item:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: -2px; }
.nf-rail-item.is-active{ background: var(--nf-card); }
.nf-rail-item.is-active::before{ content: ''; position: absolute; left: 0; top: 8px; bottom: 8px; width: 2px; background: var(--nf-cinnabar); }
.nf-rail-title small{ display: block; color: var(--nf-ink-3); font-size: 9.5px; letter-spacing: .06em; line-height: 1.4; }
.nf-rail-item.is-active .nf-rail-title{ font-weight: 600; }
.nf-rail-count{ font-size: 9.5px; color: var(--nf-ink-3); font-variant-numeric: tabular-nums; }
.nf-rail-overview{
  border: 0; border-bottom: 1px dashed var(--nf-line);
  background: transparent; color: var(--nf-ink-2); font-size: 11px; letter-spacing: .14em; cursor: pointer;
}
.nf-rail-overview:hover{ color: var(--nf-ink); }
.nf-rail-overview.is-active{ color: var(--nf-cinnabar); }

/* 主区 */
.nf-eyebrow{ font-size: 10px; letter-spacing: .2em; color: var(--nf-ink-3); }
.nf-main-title{
  margin: 4px 0 0; font-family: var(--nf-serif); font-size: 30px; font-weight: 600; line-height: 1.3;
  letter-spacing: .04em; word-break: break-word;
}
.nf-main-sub{ margin: 8px 0 0; color: var(--nf-ink-2); font-size: 13px; line-height: 1.8; }
.nf-main-actions{ display: flex; align-items: center; gap: 6px; margin-left: auto; padding-bottom: 6px; }

.nf-section{ margin-top: 30px; padding-top: 22px; border-top: 1px solid var(--nf-line); }
.nf-section:first-of-type{ border-top: 0; padding-top: 0; }
.nf-section-title{ margin: 0 0 14px; font-family: var(--nf-serif); font-size: 15px; font-weight: 600; letter-spacing: .12em; }

/* 总览统计 */
.nf-stats{ background: var(--nf-line); border: 1px solid var(--nf-line); }
.nf-stat{ background: var(--nf-card); padding: 14px 14px 12px; }
.nf-stat b{ display: block; font-family: var(--nf-serif); font-size: 21px; font-weight: 600; line-height: 1.2; letter-spacing: .02em; }
.nf-stat span{ display: block; margin-top: 4px; font-size: 9.5px; letter-spacing: .14em; color: var(--nf-ink-3); }
.nf-stat .nf-stat-sub{ display: block; margin-top: 2px; font-size: 9.5px; letter-spacing: .02em; color: var(--nf-ink-3); }

.nf-quote{
  margin: 24px 0 0; padding: 2px 0 2px 16px; border-left: 2px solid var(--nf-cinnabar);
  font-family: var(--nf-serif); font-size: 16px; line-height: 1.95; color: var(--nf-ink);
}
.nf-quote small{ display: block; margin-top: 8px; font-family: var(--nf-sans); font-size: 10px; letter-spacing: .16em; color: var(--nf-ink-3); }

.nf-flat-row{
  border-bottom: 1px dashed var(--nf-line);
  font-size: 12.5px;
}
.nf-flat-row:last-child{ border-bottom: 0; }
.nf-flat-key{ flex: none; width: 68px; color: var(--nf-ink-3); font-size: 10px; letter-spacing: .12em; }
.nf-flat-val{ flex: 1; min-width: 0; line-height: 1.75; }
.nf-flat-val.serif{ font-family: var(--nf-serif); font-size: 14px; }

/* 大纲 */
.nf-volume-head b{ font-family: var(--nf-serif); font-size: 16px; font-weight: 600; letter-spacing: .06em; }
.nf-volume-head span{ color: var(--nf-ink-3); font-size: 10.5px; }
.nf-chapter-row{
  border: 0; border-bottom: 1px solid var(--nf-line);
  background: transparent; color: var(--nf-ink); cursor: pointer; font: inherit;
  transition: background .14s var(--nf-ease);
}
.nf-chapter-row:hover{ background: rgba(31, 29, 26, .035); }
.nf-chapter-row:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: -2px; }
.nf-chapter-tail{ display: flex; align-items: center; gap: 8px; color: var(--nf-ink-3); }
.nf-chapter-id{ font-family: var(--nf-mono); font-size: 10.5px; color: var(--nf-ink-3); letter-spacing: .02em; }
.nf-chapter-title{ font-family: var(--nf-serif); font-size: 14.5px; letter-spacing: .02em; }
.nf-chapter-title small{ display: block; margin-top: 2px; font-family: var(--nf-sans); font-size: 10.5px; color: var(--nf-ink-3); font-weight: 400; letter-spacing: 0; line-height: 1.6;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nf-chapter-go{ color: var(--nf-ink-3); display: inline-flex; align-items: center; gap: 6px; }

/* 人物卡 */
.nf-person{ background: var(--nf-card); border: 1px solid var(--nf-line); border-radius: 3px; padding: 14px 16px; }
.nf-person-head b{ font-family: var(--nf-serif); font-size: 16px; font-weight: 600; letter-spacing: .04em; }
.nf-person-head span{ font-size: 10px; color: var(--nf-ink-3); letter-spacing: .1em; }
.nf-person dl{ margin: 0; display: grid; grid-template-columns: 44px minmax(0, 1fr); gap: 4px 8px; font-size: 11.5px; line-height: 1.7; }
.nf-person dt{ color: var(--nf-ink-3); font-size: 10px; letter-spacing: .1em; padding-top: 2px; }
.nf-person dd{ margin: 0; color: var(--nf-ink-2); }

/* 审校 findings */
.nf-finding-group{ border: 1px solid var(--nf-line); border-radius: 3px; background: var(--nf-card); overflow: hidden; }
.nf-finding-group > header{
  display: flex; align-items: center; gap: 8px; padding: 9px 14px; font-size: 10.5px;
  letter-spacing: .14em; border-bottom: 1px solid var(--nf-line); background: var(--nf-paper-2);
}
.nf-finding-group.block > header{ color: var(--nf-cinnabar); }
.nf-finding-group.warn > header{ color: var(--nf-warn); }
.nf-finding-group.note > header{ color: var(--nf-note); }
.nf-finding{ padding: 11px 14px; border-top: 1px dashed var(--nf-line); font-size: 12px; line-height: 1.8; }
.nf-finding:first-of-type{ border-top: 0; }
.nf-finding .where{ font-family: var(--nf-mono); font-size: 10px; color: var(--nf-ink-3); margin-right: 8px; }
.nf-finding .issue{ display: block; }
.nf-finding .fix{ display: block; margin-top: 4px; color: var(--nf-ink-2); }
.nf-finding .fix::before{ content: '改法 · '; color: var(--nf-ink-3); font-size: 10px; letter-spacing: .1em; }

/* 账本 */
.nf-ledger h4{ margin: 0 0 8px; font-size: 10.5px; letter-spacing: .16em; color: var(--nf-ink-3); font-weight: 500; }
.nf-ledger ul{ margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 0; }
.nf-ledger li{ padding: 7px 0; border-bottom: 1px dashed var(--nf-line); font-size: 12px; line-height: 1.75; display: flex; gap: 8px; }
.nf-ledger li:last-child{ border-bottom: 0; }
.nf-ledger li time{ flex: none; font-family: var(--nf-mono); font-size: 10px; color: var(--nf-ink-3); padding-top: 2px; }

/* 正典 */
.nf-canon-stats{ background: var(--nf-line); border: 1px solid var(--nf-line); }
.nf-canon-stat{ background: var(--nf-card); padding: 11px 14px; }
.nf-canon-stat b{ display: block; font-family: var(--nf-serif); font-size: 18px; font-weight: 600; line-height: 1.2; }
.nf-canon-stat span{ display: block; margin-top: 2px; font-size: 9.5px; letter-spacing: .14em; color: var(--nf-ink-3); }

/* 正文（markdown） */
.nf-prose{
  font-family: var(--nf-serif); font-size: 15.5px; line-height: 2; color: var(--nf-ink);
  word-break: break-word;
}
.nf-prose > *:first-child{ margin-top: 0; }
.nf-prose h1, .nf-prose h2, .nf-prose h3, .nf-prose h4{
  font-family: var(--nf-serif); font-weight: 600; line-height: 1.45; letter-spacing: .04em;
  margin: 2em 0 .8em;
}
.nf-prose h1{ font-size: 24px; }
.nf-prose h2{ font-size: 20px; padding-bottom: 8px; border-bottom: 1px solid var(--nf-line); }
.nf-prose h3{ font-size: 16.5px; }
.nf-prose h4{ font-size: 14.5px; }
.nf-prose p{ margin: 0 0 1em; }
.nf-prose ul, .nf-prose ol{ padding-left: 1.4em; margin: 0 0 1em; }
.nf-prose li{ margin: .3em 0; }
.nf-prose blockquote{
  margin: 1.4em 0; padding: 4px 0 4px 18px; border-left: 2px solid var(--nf-cinnabar);
  color: var(--nf-ink-2); font-style: normal;
}
.nf-prose hr{ border: 0; border-top: 1px solid var(--nf-line); margin: 2em 0; }
.nf-prose code{ font-family: var(--nf-mono); font-size: .86em; background: var(--nf-card-2); padding: 1px 5px; border-radius: 2px; }
.nf-prose pre{ background: var(--nf-card-2); border: 1px solid var(--nf-line); padding: 14px 16px; overflow-x: auto; border-radius: 2px; }
.nf-prose pre code{ background: transparent; padding: 0; }
.nf-prose table{ width: 100%; border-collapse: collapse; font-family: var(--nf-sans); font-size: 12px; margin: 0 0 1em; }
.nf-prose th, .nf-prose td{ border: 1px solid var(--nf-line); padding: 7px 9px; text-align: left; }
.nf-prose th{ background: var(--nf-paper-2); font-weight: 500; }
.nf-prose a{ color: var(--nf-cinnabar); text-decoration: none; border-bottom: 1px solid currentColor; }
.nf-prose strong{ font-weight: 600; }
.nf-prose img{ max-width: 100%; }
.nf-prose.is-reading{ font-size: 16.5px; line-height: 2.05; }
.nf-prose.is-reading p{ text-indent: 2em; margin: 0 0 .7em; }
.nf-prose.is-reading p:first-of-type{ text-indent: 0; }

/* 章节视图 */
.nf-chapter-head{ display: flex; flex-direction: column; gap: 8px; margin-bottom: 22px; }
.nf-chapter-crumbs{ display: flex; align-items: center; gap: 8px; }
.nf-chapter-code{ font-family: var(--nf-mono); font-size: 10.5px; color: var(--nf-ink-3); }
.nf-chapter-titlerow{ display: flex; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
.nf-chapter-titlerow h2{
  margin: 0; font-family: var(--nf-serif); font-size: 26px; font-weight: 600;
  line-height: 1.3; letter-spacing: .04em; word-break: break-word;
}
.nf-chapter-sub{ display: flex; flex-wrap: wrap; gap: 4px 14px; color: var(--nf-ink-2); font-size: 12px; }
.nf-chapter-titlerow h2:focus{ outline: none; }
.nf-tabs{ border-bottom: 1px solid var(--nf-line); }
.nf-tab{
  border: 0; background: transparent; color: var(--nf-ink-3); font: inherit; font-size: 12px;
  padding: 8px 14px; cursor: pointer; position: relative; letter-spacing: .08em;
}
.nf-tab:hover{ color: var(--nf-ink); }
.nf-tab.is-active{ color: var(--nf-ink); }
.nf-tab.is-active::after{ content: ''; position: absolute; left: 10px; right: 10px; bottom: -1px; height: 1px; background: var(--nf-ink); }
.nf-tab:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: -2px; }
.nf-tab small{ margin-left: 6px; color: var(--nf-ink-3); font-size: 9.5px; }
.nf-chapter-nav{ display: flex; align-items: center; gap: 8px; margin-top: 40px; padding-top: 18px; border-top: 1px solid var(--nf-line); }
.nf-editor{ display: flex; flex-direction: column; gap: 10px; }
.nf-editor textarea{
  width: 100%; min-height: 480px; resize: vertical; font-family: var(--nf-serif);
  font-size: 15.5px; line-height: 2; color: var(--nf-ink); background: var(--nf-card);
  border: 1px solid var(--nf-line); border-radius: 2px; padding: 22px 24px; outline: none;
}
.nf-editor textarea:focus{ border-color: var(--nf-cinnabar); box-shadow: 0 0 0 3px var(--nf-cinnabar-soft); }
.nf-editor-bar{ display: flex; align-items: center; gap: 8px; color: var(--nf-ink-3); font-size: 10.5px; }
.nf-editor-bar .nf-grow{ flex: 1; }

/* 审稿门 */
.nf-banner{
  background: var(--nf-cinnabar-soft); border-bottom: 1px solid color-mix(in srgb, var(--nf-cinnabar) 24%, transparent);
  font-size: 12px; color: var(--nf-ink);
}
.nf-banner b{ font-family: var(--nf-serif); font-size: 13.5px; font-weight: 600; letter-spacing: .04em; }
.nf-banner .nf-grow{ flex: 1; }
.nf-banner-mark{ flex: none; width: 20px; height: 20px; border: 1px solid var(--nf-cinnabar); color: var(--nf-cinnabar); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-family: var(--nf-serif); font-size: 11px; }

/* 书稿快照：路径一行给足信息，动作靠右，说明压到一行 */
.nf-book{
  background: var(--nf-card); border: 1px solid var(--nf-line); border-left: 2px solid var(--nf-cinnabar);
  border-radius: 3px;
}
.nf-book-top{ display: flex; align-items: center; gap: 7px; color: var(--nf-ink-3); font-size: 11px; }
.nf-book-top .nf-grow{ flex: 1; }
.nf-book-title{ font-family: var(--nf-serif); font-size: 12.5px; color: var(--nf-ink); letter-spacing: .04em; }
.nf-book-tag{ font-size: 10px; letter-spacing: .03em; color: var(--nf-ink-3); border: 1px solid var(--nf-line); border-radius: 2px; padding: 1px 5px; }
.nf-book-path{
  font-size: 11px; color: var(--nf-ink-2);
  background: var(--nf-card-2); border: 1px solid var(--nf-line); border-radius: 2px;
  min-width: 0; padding: 3px 8px;
}
.nf-book-hint{ font-size: 10.5px; line-height: 1.65; color: var(--nf-ink-3); }

/* 运行抽屉 */
.nf-drawer{
  border-left: 1px solid var(--nf-line);
  background: var(--nf-paper-2);
}
.nf-drawer-head b{ font-size: 10px; letter-spacing: .18em; color: var(--nf-ink-3); font-weight: 500; }
.nf-drawer-head .nf-grow{ flex: 1; }
.nf-run-card{ background: var(--nf-card); border: 1px solid var(--nf-line); border-radius: 3px; padding: 12px 13px; }
.nf-run-top .nf-grow{ flex: 1; }
.nf-run-current{ font-family: var(--nf-serif); font-size: 13px; letter-spacing: .02em; margin-bottom: 8px; word-break: break-word; }
.nf-run-nums{ font-size: 10px; color: var(--nf-ink-3); }
.nf-event{ display: grid; grid-template-columns: 44px minmax(0, 1fr); gap: 8px; padding: 5px 0; font-size: 11px; line-height: 1.6; color: var(--nf-ink-2); border-bottom: 1px dashed var(--nf-line);
  /* 屏外事件跳过布局与绘制；22px 是单行高度，避免滚动条跳动。 */
  content-visibility: auto; contain-intrinsic-size: 0 22px; }
.nf-new-events{
  position: sticky; top: 0; z-index: 3; align-self: center; flex: none; margin: 2px 0;
  padding: 4px 12px; border: 1px solid var(--nf-cinnabar); border-radius: 999px;
  background: var(--nf-card); color: var(--nf-cinnabar); font: inherit; font-size: 11px;
  cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,.08);
}
.nf-new-events:hover{ background: var(--nf-paper-2); }
.nf-event:last-child{ border-bottom: 0; }
.nf-event time{ color: var(--nf-ink-3); font-family: var(--nf-mono); font-size: 9.5px; padding-top: 1px; }
.nf-event.is-accent span{ color: var(--nf-cinnabar); }
.nf-event.is-warn span{ color: var(--nf-warn); }
.nf-event.is-strong span{ color: var(--nf-ink); }
.nf-run-empty{ padding: 18px 6px; color: var(--nf-ink-3); font-size: 11px; line-height: 1.9; text-align: center; }
.nf-drawer-foot{ flex: none; padding: 10px 16px 14px; border-top: 1px solid var(--nf-line); display: flex; gap: 8px; }
.nf-drawer-foot .nf-btn{ flex: 1; }

/* 菜单 */
.nf-menu{
  position: absolute; right: 0; top: calc(100% + 6px); z-index: 30; min-width: 156px;
  background: var(--nf-card); border: 1px solid var(--nf-line-2); border-radius: 3px;
  box-shadow: 0 18px 40px -22px rgba(31, 29, 26, .55); padding: 4px;
}
.nf-menu button{
  display: flex; width: 100%; align-items: center; gap: 8px; border: 0; background: transparent;
  color: var(--nf-ink); font: inherit; font-size: 12px; padding: 8px 10px; cursor: pointer; text-align: left; border-radius: 2px;
}
.nf-menu button:hover{ background: rgba(31, 29, 26, .06); }
.nf-menu button:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: -2px; }
.nf-menu button small{ margin-left: auto; color: var(--nf-ink-3); font-size: 10px; }

/* 错误 / 加载 */
.nf-chapter-list{ display: flex; flex-direction: column; gap: var(--nf-space-1); }
.nf-chapter-row{ border-radius: var(--nf-radius-sm); padding-block: var(--nf-space-3); }
.nf-empty, .nf-loading, .nf-error{ margin-block: var(--nf-space-4); padding: var(--nf-space-4); border-radius: var(--nf-radius-sm); }
.nf-error{
  border: 1px solid color-mix(in srgb, var(--nf-cinnabar) 30%, transparent);
  background: var(--nf-cinnabar-soft); color: var(--nf-ink); font-size: 12px; line-height: 1.8;
}
.nf-loading{ display: flex; align-items: center; gap: var(--nf-space-3); color: var(--nf-ink-2); font-size: 12px; padding-block: var(--nf-space-6); justify-content: center; }
.nf-loading .nf-spinner{ color: var(--nf-cinnabar); }

/* Toast */
.nf-toast{
  position: absolute; left: 50%; bottom: 26px; transform: translateX(-50%); z-index: 60;
  display: flex; align-items: center; gap: 10px; max-width: min(640px, 88vw);
  background: var(--nf-ink); color: var(--nf-paper); border-radius: 3px;
  padding: 10px 12px 10px 16px; font-size: 12px; line-height: 1.6;
  box-shadow: 0 18px 40px -18px rgba(0, 0, 0, .6); animation: nf-rise .22s var(--nf-ease);
}
.nf-toast-error{ background: var(--nf-cinnabar-2); color: var(--nf-paper); }
.nf-toast-ok{ background: var(--nf-ink); color: var(--nf-paper); }
.nf-toast-close{ border: 0; background: transparent; color: inherit; opacity: .6; cursor: pointer; font-size: 16px; line-height: 1; padding: 0 2px; }
.nf-toast-close:hover{ opacity: 1; }
@keyframes nf-rise{ from{ opacity: 0; transform: translate(-50%, 4px); } to{ opacity: 1; transform: translate(-50%, 0); } }

/* 滚动条：细，安静 */
.nf-root *{ scrollbar-width: thin; scrollbar-color: var(--nf-line-2) transparent; }
.nf-root *::-webkit-scrollbar{ width: 8px; height: 8px; }
.nf-root *::-webkit-scrollbar-thumb{ background: var(--nf-line-2); border-radius: 4px; border: 2px solid transparent; background-clip: content-box; }
.nf-root *::-webkit-scrollbar-track{ background: transparent; }

@media (prefers-reduced-motion: reduce){
  .nf-root *, .nf-root *::before, .nf-root *::after{ animation: none !important; transition: none !important; }
}


/* 阶段轨分组：只是阅读分界，不改流水线 */
.nf-rail-group{
  display: flex; align-items: center; gap: 8px; margin: 12px 18px 2px;
  font-size: 9px; letter-spacing: .2em; color: var(--nf-ink-3);
}
.nf-rail-group:first-of-type{ margin-top: 2px; }
.nf-rail-group::after{ content: ''; flex: 1; border-top: 1px dashed var(--nf-line); }
.nf-rail-item.is-next small,
.nf-rail-item.is-awaiting small{ color: var(--nf-cinnabar); }

/* 总览的下一步提示条 */
.nf-next{
  display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 12px;
  margin-top: 20px; padding: 10px 14px; border: 1px solid var(--nf-line);
  border-left: 2px solid var(--nf-cinnabar); background: var(--nf-card);
}
.nf-next.is-done{ border-left-color: var(--nf-ok); }
.nf-next-tag{ font-size: 9.5px; letter-spacing: .16em; color: var(--nf-cinnabar); }
.nf-next.is-done .nf-next-tag{ color: var(--nf-ok); }
.nf-next b{ font-family: var(--nf-serif); font-size: 14px; font-weight: 600; letter-spacing: .03em; }
.nf-next-detail{ flex: 1 1 240px; color: var(--nf-ink-2); font-size: 11.5px; line-height: 1.7; }
.nf-next-go{
  margin-left: auto; border: 0; background: transparent; color: var(--nf-cinnabar);
  font: inherit; font-size: 11.5px; padding: 3px 2px; cursor: pointer; white-space: nowrap;
}
.nf-next-go:hover{ text-decoration: underline; }
.nf-next-go:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: 2px; }

/* 阶段页底部的上一步 / 下一步 */
.nf-stage-nav{
  display: flex; align-items: flex-start; justify-content: space-between; gap: 16px;
  margin-top: 38px; padding-top: 16px; border-top: 1px solid var(--nf-line);
}
.nf-stage-nav button{
  border: 0; background: transparent; color: var(--nf-ink-2); font: inherit;
  text-align: left; padding: 6px 2px; cursor: pointer; max-width: 46%;
}
.nf-stage-nav button.is-next{ text-align: right; margin-left: auto; }
.nf-stage-nav button:hover span{ color: var(--nf-cinnabar); }
.nf-stage-nav button:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: 2px; }
.nf-stage-nav small{ display: block; font-size: 9px; letter-spacing: .16em; color: var(--nf-ink-3); }
.nf-stage-nav span{ display: block; margin-top: 2px; font-family: var(--nf-serif); font-size: 13.5px; }

/* 章节页底部：上一章 / 下一章 + 快捷键提示 */
.nf-chapter-nav{ justify-content: space-between; }
.nf-chapter-nav button{
  border: 0; background: transparent; color: var(--nf-ink-2); font: inherit;
  text-align: left; padding: 6px 2px; cursor: pointer; max-width: 40%;
}
.nf-chapter-nav button.is-next{ text-align: right; }
.nf-chapter-nav button:hover span{ color: var(--nf-cinnabar); }
.nf-chapter-nav button:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: 2px; }
.nf-chapter-nav small{ display: block; font-size: 9px; letter-spacing: .16em; color: var(--nf-ink-3); }
.nf-chapter-nav span{ display: block; margin-top: 2px; font-family: var(--nf-serif); font-size: 13.5px; }
.nf-chapter-nav .nf-chapter-nav-hint{
  margin: auto 0; flex: none; font-family: var(--nf-sans); font-size: 9.5px;
  letter-spacing: .04em; color: var(--nf-ink-3);
}

/* 重跑确认浮层 */
.nf-confirm{ width: 264px; padding: 12px 12px 10px; }
.nf-confirm b{ display: block; font-family: var(--nf-serif); font-size: 13.5px; letter-spacing: .03em; }
.nf-confirm p{ margin: 8px 0 10px; font-size: 11.5px; line-height: 1.75; color: var(--nf-ink-2); }
.nf-confirm-actions{ display: flex; justify-content: flex-end; gap: 8px; }
.nf-confirm .nf-btn{ width: auto; display: inline-flex; padding: 4px 10px; }

/* 运行失败的常驻错误条（窄屏没有抽屉时也能看见） */
.nf-banner-error{
  border-top: 1px solid color-mix(in srgb, var(--nf-cinnabar) 24%, transparent);
  background: color-mix(in srgb, var(--nf-cinnabar) 6%, var(--nf-card));
  margin: 0 0 18px;
}
.nf-banner-error p{ margin: 3px 0 0; color: var(--nf-ink-2); font-size: 11.5px; line-height: 1.7; }

/* 新建页：参数摘要与规模预览 */
.nf-summary-meta{ margin-left: 10px; font-size: 10px; letter-spacing: .02em; color: var(--nf-ink-3); font-weight: 400; }
.nf-create-scale{
  margin: 0; padding: 10px 12px; border: 1px dashed var(--nf-line-2); border-radius: 2px;
  background: var(--nf-paper-2); color: var(--nf-ink-2); font-size: 11px; line-height: 1.7;
}

/* 正典入口：与 9 段阶段轨隔开，避免被当成第 10 步 */
.nf-rail-sep{ height: 0; margin: 10px 18px; border-top: 1px dashed var(--nf-line); }
.nf-rail-canon .nf-rail-title small{ color: var(--nf-ink-3); }

/* ------------------------------------------------------------- 墨与纸：整页版面重排 */
.nf-root{
  --nf-ease: var(--nf-ease-out);
  font-size: var(--nf-text-md);
}
.nf-top{
  height: 64px !important; min-height: 64px; padding-inline: 32px !important;
  border-bottom: 0; background: var(--nf-paper-2);
  box-shadow: inset 0 -1px 0 var(--nf-line);
}
.nf-brand b{ font-size: 24px; line-height: 1; letter-spacing: .14em; }
.nf-brand small{ font-size: var(--nf-text-xs); letter-spacing: .12em; line-height: 1.6; }
.nf-top-rule{ height: 28px; margin-inline: 8px; }
.nf-version{ height: 32px; padding-inline: 12px; font-size: var(--nf-text-xs); }
.nf-icon-btn, .nf-btn{ transition-duration: var(--nf-dur-fast); }
.nf-btn{ min-height: 44px; padding: 8px 16px; border-radius: var(--nf-radius-sm); font-size: var(--nf-text-sm); }
.nf-top-actions .nf-btn{ box-shadow: none; }
.nf-top-actions .nf-btn:focus-visible{ outline: var(--nf-focus-width) solid var(--nf-cinnabar); outline-offset: var(--nf-focus-offset); }
.nf-btn-sm{ min-height: 44px; padding: 8px 12px; font-size: var(--nf-text-xs); }
.nf-btn-primary{ box-shadow: inset 0 -2px 0 rgba(255,255,255,.12); }
.nf-btn:active{ transform: translateY(1px); }

.nf-shelf{
  max-width: 1120px !important; padding: 48px 48px 96px !important;
}
.nf-shelf-head{ align-items: flex-end; margin-bottom: 32px !important; gap: 24px; }
.nf-shelf-head h1{ font-size: var(--nf-text-3xl); line-height: 1.1; letter-spacing: .06em; }
.nf-shelf-head p{ margin-top: 12px; font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-hairline{ margin-bottom: 32px; background: var(--nf-line-2); }
.nf-shelf > .nf-grid{
  grid-template-columns: repeat(auto-fill, minmax(340px, 420px)) !important;
  justify-content: start;
  gap: 24px !important;
}
.nf-card{
  min-height: 228px; border: 0; border-left: 3px solid transparent; border-radius: var(--nf-radius-md);
  box-shadow: var(--nf-shadow); transition: border-color var(--nf-dur-fast) var(--nf-ease-out), background var(--nf-dur-fast) var(--nf-ease-out), transform var(--nf-dur-fast) var(--nf-ease-out);
}
.nf-card:hover{ border-color: var(--nf-cinnabar); transform: translateY(-2px); }
.nf-card::before{ display: none; }
.nf-card-title{ font-size: var(--nf-text-xl); line-height: 1.3; }
.nf-premise{ font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-card-top time, .nf-card-nums, .nf-card-meta{ font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-card-actions{ border-top: 0; padding-top: 16px !important; }
.nf-badge{ min-height: 24px; padding: 2px 8px; font-size: var(--nf-text-xs); line-height: 1.5; }
.nf-empty{ max-width: 560px; margin-top: 12vh; }
.nf-empty h2{ font-size: var(--nf-text-2xl); line-height: 1.15; }
.nf-empty p, .nf-sample{ font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-sample{ margin-block: 32px; padding: 16px 20px; border: 0; background: var(--nf-card-2); }
.nf-sample b{ margin-bottom: 8px; font-size: var(--nf-text-xs); }

/* 工作台：rail / canvas / inspector 三个明确纸层 */
.nf-workbench{
  grid-template-columns: 240px minmax(0, 1fr) 300px !important;
  background: var(--nf-paper);
}
.nf-workbench.no-drawer{ grid-template-columns: 240px minmax(0, 1fr) !important; }
.nf-rail{
  border-right: 0; background: var(--nf-paper-2); padding-block: 24px 40px !important;
  box-shadow: inset -1px 0 var(--nf-line);
}
.nf-rail-head{ padding-inline: 24px !important; padding-bottom: 16px !important; }
.nf-rail-head b, .nf-rail-head span, .nf-rail-group{ font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-rail-overview{ margin-inline: 16px !important; width: calc(100% - 32px) !important; min-height: 44px; padding: 10px 12px !important; font-size: var(--nf-text-sm); }
.nf-rail-item{
  grid-template-columns: 14px 24px minmax(0, 1fr) auto !important;
}
.nf-rail-index{
  color: var(--nf-ink-3); font-family: var(--nf-mono); font-size: var(--nf-text-xs);
  line-height: 1; text-align: center; font-variant-numeric: tabular-nums;
}
.nf-rail-title{ min-width: 0; align-self: center; white-space: nowrap; }
.nf-rail-title > span:first-child{ display: block; line-height: 1.35; }
.nf-rail-title small{
  display: block; margin-top: 2px; color: var(--nf-ink-3); font-size: var(--nf-text-xs);
  font-weight: 500; line-height: 1.35; letter-spacing: .02em;
}
.nf-rail-item.is-next .nf-rail-title small,
.nf-rail-item.is-awaiting .nf-rail-title small{ color: var(--nf-cinnabar); font-weight: 600; }
.nf-rail-count{ align-self: center; }
.nf-rail-group{ margin: 16px 24px 4px; letter-spacing: .14em; }
.nf-rail-sep{ margin: 16px 24px; border-top: 0; height: 1px; background: var(--nf-line); }
.nf-main{ background: var(--nf-paper); }
.nf-main-inner{
  max-width: 900px !important; padding: 48px 48px 96px !important;
}
.nf-main-top{ min-height: 44px !important; margin-bottom: 32px !important; gap: 8px; }
.nf-main-title{ font-size: var(--nf-text-2xl); line-height: 1.1; letter-spacing: .02em; }
.nf-main-sub{ margin-top: 12px; font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-main-sub .nf-badge{ margin-right: 8px; }
.nf-section{ margin-top: 48px; padding-top: 32px; border-top: 0; }
.nf-section-title{ margin-bottom: 16px; font-size: var(--nf-text-lg); line-height: 1.3; letter-spacing: .08em; }
.nf-next{
  display: flex; align-items: center; flex-wrap: nowrap; gap: 8px 12px;
  margin-top: 24px; padding: 12px 16px; border: 0; background: var(--nf-card); box-shadow: var(--nf-shadow);
}
.nf-next-tag, .nf-next b, .nf-next-go{ flex: none; white-space: nowrap; }
.nf-next-detail{ min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nf-book{ margin-top: 24px !important; padding: 12px 16px !important; border: 0; background: var(--nf-card-2); }
.nf-book-top, .nf-book-path, .nf-book-hint{ font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-stats{ margin-top: 32px !important; background: var(--nf-line); border: 0; gap: 1px !important; }
.nf-stat{ padding: 20px !important; background: var(--nf-card); }
.nf-stat b{ font-size: var(--nf-text-xl); line-height: 1.2; }
.nf-stat span, .nf-stat .nf-stat-sub{ font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-quote{ max-width: 70ch; margin-top: 32px; padding: 4px 0;
  border-left: 0; font-family: var(--nf-serif); font-size: var(--nf-text-lg);
  line-height: 1.7; color: var(--nf-magenta); }
.nf-quote small{ font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-flat-row{ padding-block: 16px !important; font-size: var(--nf-text-md); }
.nf-flat-key{ width: 72px; font-size: var(--nf-text-xs); }
.nf-flat-val{ line-height: 1.7; }
.nf-chapter-list{ gap: 0; }
.nf-chapter-row{ min-height: 52px; padding: 12px 4px !important; border-bottom: 1px solid var(--nf-line); transition: background var(--nf-dur-fast) var(--nf-ease-out); }
.nf-chapter-row:hover{ background: var(--nf-card-2); }
.nf-chapter-id{ font-size: var(--nf-text-xs); }
.nf-chapter-title{ font-size: var(--nf-text-md); line-height: 1.5; }
.nf-chapter-title small{ margin-top: 4px; font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-chapter-tail{ gap: 8px; }

/* 阅读区：正文严格收进书刊行宽，编辑与阅读共用同一把尺 */
.nf-prose, .nf-editor textarea{ max-width: 70ch; font-size: var(--nf-text-lg); line-height: 1.65; }
.nf-prose.is-reading{ font-size: var(--nf-text-lg); line-height: 1.7; }
.nf-prose h1{ font-size: var(--nf-text-2xl); line-height: 1.1; }
.nf-prose h2{ font-size: var(--nf-text-xl); line-height: 1.15; }
.nf-prose h3{ font-size: var(--nf-text-lg); line-height: 1.25; }
.nf-prose h4{ font-size: var(--nf-text-md); line-height: 1.35; }
.nf-prose p{ margin-bottom: 16px; }
.nf-chapter-head{ gap: 12px; margin-bottom: 32px; }
.nf-chapter-titlerow h2{ font-size: var(--nf-text-2xl); line-height: 1.1; }
.nf-chapter-code, .nf-chapter-sub{ font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-tabs{ margin-bottom: 32px !important; }
.nf-tab{ min-height: 44px; padding: 10px 16px; font-size: var(--nf-text-sm); }
.nf-tab small{ font-size: var(--nf-text-xs); }
.nf-editor{ gap: 16px; }
.nf-editor textarea{ min-height: 560px; padding: 24px; border: 0; border-radius: var(--nf-radius-md); background: var(--nf-card); box-shadow: inset 0 0 0 1px var(--nf-line); }
.nf-editor-bar{ min-height: 44px; font-size: var(--nf-text-xs); }
.nf-chapter-nav, .nf-stage-nav{ margin-top: 48px; padding-top: 24px; border-top: 1px solid var(--nf-line); }
.nf-chapter-nav small, .nf-stage-nav small, .nf-chapter-nav-hint{ font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-chapter-nav span, .nf-stage-nav span{ font-size: var(--nf-text-md); line-height: 1.5; }

/* 检视栏靠纸色分层，不用双边框包住 */
.nf-drawer{ border-left: 0; background: var(--nf-paper-2); padding-top: 8px; box-shadow: inset 1px 0 var(--nf-line); }
.nf-drawer-head{ padding: 16px 20px 12px !important; }
.nf-drawer-head b{ font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-drawer-body{ padding-inline: 20px !important; gap: 16px !important; }
.nf-run-card, .nf-finding-group, .nf-person{ border: 0; border-radius: var(--nf-radius-md); background: var(--nf-card); box-shadow: var(--nf-shadow); }
.nf-run-card{ padding: 16px; }
.nf-run-current{ font-size: var(--nf-text-md); line-height: 1.5; }
.nf-run-nums, .nf-event, .nf-event time, .nf-run-empty{ font-size: var(--nf-text-xs); line-height: 1.7; }
.nf-event{ padding-block: 8px; border-bottom: 0; }
.nf-finding-group > header{ padding: 12px 16px; border-bottom: 0; font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-finding{ padding: 12px 16px; border-top: 0; font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-finding + .nf-finding{ padding-top: 4px; }
.nf-ledger li{ padding-block: 12px; border-bottom: 0; font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-person{ padding: 20px; }
.nf-person-head b{ font-size: var(--nf-text-lg); }
.nf-person-head span, .nf-person dt{ font-size: var(--nf-text-xs); }
.nf-person dl{ gap: 8px; font-size: var(--nf-text-sm); line-height: 1.7; }

/* 状态不是只有颜色：重音、字重和形状同时变化 */
.nf-dot.is-running{ animation: nf-pulse 1.6s var(--nf-ease-in) infinite; box-shadow: 0 0 0 3px var(--nf-cinnabar-soft); }
.nf-dot.is-done{ box-shadow: inset 0 0 0 2px var(--nf-paper); }
.nf-rail-item.is-next .nf-rail-title, .nf-rail-item.is-awaiting .nf-rail-title{ font-weight: 700; }
.nf-rail-item.is-next .nf-dot, .nf-rail-item.is-awaiting .nf-dot{ outline: 2px solid var(--nf-cinnabar); outline-offset: 2px; }
.nf-banner{ padding: 16px 20px !important; background: var(--nf-cinnabar-soft); border: 0; border-left: 3px solid var(--nf-cinnabar); animation: nf-content-in var(--nf-dur-base) var(--nf-ease-out) both; }
.nf-banner b{ font-size: var(--nf-text-md); line-height: 1.4; }
.nf-banner p{ font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-error, .nf-loading{ font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-toast{ padding: 12px 16px; font-size: var(--nf-text-sm); animation: nf-content-in var(--nf-dur-base) var(--nf-ease-out) both; box-shadow: var(--nf-shadow); }
.nf-menu{ box-shadow: var(--nf-shadow); }

@keyframes nf-page-in{ from{ opacity: 0; transform: translateY(4px); } to{ opacity: 1; transform: translateY(0); } }
@keyframes nf-content-in{ from{ opacity: 0; transform: translateY(4px); } to{ opacity: 1; transform: translateY(0); } }

.nf-shelf-head, .nf-shelf > .nf-grid, .nf-empty,
.nf-main-inner > *{ animation: nf-content-in var(--nf-dur-base) var(--nf-ease-out) both; }

@media (max-width: 1080px){
  .nf-workbench.no-drawer{ grid-template-columns: 216px minmax(0, 1fr) !important; }
  .nf-main-inner{ padding-inline: 32px !important; }
}
@media (max-width: 720px){
  .nf-top{ height: 56px !important; min-height: 56px; padding-inline: 16px !important; }
  .nf-top-rule, .nf-top > .nf-brand small, .nf-top > span[style]{ display: none; }
  .nf-brand b{ font-size: 20px; }
  .nf-top-actions{ gap: 4px !important; }
  .nf-top-actions .nf-btn{ min-width: 44px; padding-inline: 8px; font-size: var(--nf-text-xs); }
  .nf-top-actions .nf-btn svg, .nf-top-actions .nf-icon-btn svg{ margin: 0; }
  .nf-top-actions .nf-icon-btn{ min-height: 44px; padding: 8px; font-size: var(--nf-text-xs); white-space: nowrap; }
  .nf-workbench, .nf-workbench.no-drawer{ grid-template-columns: 1fr !important; grid-template-rows: 68px minmax(0, 1fr); }
  .nf-rail{ display: flex; overflow-x: auto; overflow-y: hidden; gap: 8px; padding: 8px 12px !important; box-shadow: inset 0 -1px var(--nf-line); }
  .nf-root .nf-rail-head, .nf-root .nf-rail-group, .nf-root .nf-rail-sep{ display: none !important; }
  .nf-rail-overview, .nf-rail-item{ flex: 0 0 auto; width: auto !important; min-height: 52px; margin: 0 !important; padding: 8px 12px !important; grid-template-columns: 14px 24px auto !important; border-radius: var(--nf-radius-sm); }
  .nf-rail-item .nf-rail-title small, .nf-rail-item .nf-rail-count{ display: none; }
  .nf-rail-item .nf-rail-title{ white-space: nowrap; }
  .nf-main-inner{ max-width: none !important; padding: 32px 20px 80px !important; }
  .nf-main-top{ margin-bottom: 24px !important; }
  .nf-main-top > .nf-btn{ min-width: 44px; }
  .nf-main-title{ font-size: var(--nf-text-xl); }
  .nf-shelf{ padding: 32px 20px 80px !important; }
  .nf-shelf-head{ align-items: flex-start; flex-direction: column; gap: 16px; }
  .nf-shelf-head .nf-btn{ width: 100%; }
  .nf-shelf-head h1{ font-size: var(--nf-text-2xl); }
  .nf-next{ align-items: center; flex-direction: row; gap: 6px; padding: 10px 12px; }
  .nf-next b{ max-width: 34%; overflow: hidden; text-overflow: ellipsis; }
  .nf-next-detail{ flex: 1 1 auto; }
  .nf-next-go{ margin-left: 0; }
  .nf-stats{ grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
  .nf-stat{ padding: 16px !important; }
  .nf-quote{ font-size: var(--nf-text-md); }
  .nf-prose, .nf-editor textarea{ max-width: none; }
  .nf-editor textarea{ min-height: 480px; padding: 20px; }
  .nf-chapter-titlerow{ align-items: flex-start; gap: 16px; }
  .nf-chapter-titlerow h2{ font-size: var(--nf-text-xl); }
  .nf-chapter-titlerow .nf-btn{ width: 100%; }
  .nf-tabs{ overflow-x: auto; }
  .nf-tab{ flex: 0 0 auto; }
  .nf-chapter-nav .nf-chapter-nav-hint{ display: none; }
}
@media (max-width: 480px){
  .nf-shelf > .nf-grid{ grid-template-columns: 1fr !important; }
  .nf-card{ min-height: 212px; }
  .nf-book{ align-items: flex-start !important; flex-wrap: wrap; }
  .nf-book-path{ flex-basis: 100%; order: 5; }
  .nf-banner{ align-items: flex-start !important; flex-wrap: wrap; }
}

@media (prefers-reduced-motion: reduce){
  .nf-root *, .nf-root *::before, .nf-root *::after{ animation: none !important; transition: none !important; }
}

/* Lead 收口：rail 右侧计数归一到 12px 可读档 */
.nf-rail-count{ font-size: var(--nf-text-xs); }
`

/** 只注入一次，组件规则在前，Tailwind utilities 在后。 */
export function injectStylesOnce(doc = document) {
  if (doc.getElementById('nf-query')) return
  const node = doc.createElement('style')
  node.id = 'nf-query'
  node.textContent = `${CSS}\n${__NF_TAILWIND_CSS__}`
  doc.head.appendChild(node)
}
