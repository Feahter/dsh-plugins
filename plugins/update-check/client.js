/**
 * dsh-update-check — Web half.
 *
 * A sidebar panel that answers "am I current?" and, when the Desktop app reports a
 * newer release, offers the one click that actually updates: it hands the version
 * to the Desktop's own updater (`window.dshDesktop.updates.open()`), which owns
 * download, verification, task teardown and restart. Nothing here ever replaces
 * application files itself; source builds are verified by the Host and replaced
 * only by the detached installer after the app has fully quit.
 */
window.__ModuleLoader__.load({
  id: 'dsh-update-check-feahter',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'dsh-update-check'
    const PANEL_KEY = 'dsh-update-check'
    const API_PREFIX = '/api/dsh-update-check'

    // ------------------------------------------------------------------ locale

    const zh = {
      panelTitle: '版本更新',
      panelHint: '检查 DSH Desktop 是否有新版本',
      loading: '正在检查更新…',
      checking: '检查中…',
      refresh: '重新检查',
      updateLabel: '新版本',
      updateTip: '新版本 {version} 已发布，点击前往插件页更新',
      update: '立即更新',
      download: '下载安装包',
      upToDate: '已是最新版本',
      available: '发现新版本 v{version}',
      currentVersion: '当前版本',
      latestVersion: '最新版本',
      unknown: '未知',
      checkFailed: '检查更新失败',
      feedUnreachable: '更新源不可达',
      feedUnconfigured: '更新源未配置',
      manifestInvalid: '更新源返回了无法解析的版本信息',
      versionUnknown: '无法确定已安装版本',
      downloading: '正在下载 {percent}%',
      verifying: '正在校验…',
      ready: '安装包已就绪，重启后安装',
      installing: '正在安装并重启…',
      handedOff: '已交给应用内更新器，请按系统对话框确认',
      openedDownload: '已打开下载页，请按提示安装',
      browserMode: '当前页面不在桌面应用内，只能下载安装包，无法自动安装。',
      nativeHint: '一键更新由桌面应用自带的更新器完成：下载 → 校验 → 确认重启，不会由本页面替换应用文件。',
      feedLabel: '更新源',
      checkedAt: '上次检查',
      nativePhase: '应用内更新器',
      updateFailed: '应用内更新器失败：{reason}',
      updateFailedCheck: '检查更新',
      updateFailedDownload: '下载安装包',
      updateFailedInstall: '安装',
      updateFailedGeneric: '未知原因',
      noAction: '该更新源不属于应用内更新器，无法一键安装',
      sourceTitle: '源码编译更新',
      sourceHint: '从 GitHub 拉取指定 tag 的源码，在非 iCloud 工作目录里用本机 Node/pnpm 编译打包；完成后由你确认安排安装并完全退出应用，独立安装脚本才会替换并重新打开，不会在运行中修改应用文件。',
      sourceAvailable: '发现源码新版本 v{version}（{tag}）',
      sourceRunning: '正在源码构建 v{version}（{stage}，已用 {elapsed} 秒）',
      sourceBuildFailed: '源码构建失败',
      sourceCancelled: '源码构建已取消',
      sourceBuilt: 'v{version} 已构建并校验完成',
      sourceInstallPending: '已安排安装 v{version}：请完全退出 DeepSeek Harness（Command+Q），退出后将自动替换并重新打开',
      sourceCheckFailed: '源码更新检查失败',
      sourceStart: '源码编译更新',
      sourceRebuild: '重新构建',
      sourceInstall: '安排安装更新',
      sourceCancel: '取消构建',
      sourceCancelInstall: '取消已安排的安装',
      sourceRepo: '源码仓库',
      sourceTag: '源码版本',
      sourceWorkDir: '构建工作目录',
      sourceStage: '构建阶段',
      stagePrepare: '准备',
      stageFetch: '拉取源码',
      stageRuntime: '检测运行时',
      stageInstall: '安装依赖',
      stagePackage: '编译并打包',
      stageVerify: '校验产物',
      installConfirm: '将安排安装 v{version}，不会立即退出应用。请完全退出 DeepSeek Harness（Command+Q），应用退出后独立安装脚本才会替换原应用并在完成后重新打开。继续？',
      installScheduled: '已安排安装，请完全退出 DeepSeek Harness 以完成替换',
      installCancelled: '已取消等待中的安装任务',
      sourceStarted: '已开始源码构建，可以在这里查看阶段与日志',
      sourceCancelledNotice: '已请求取消源码构建',
      sourceFailedNotice: '操作失败：{reason}',
      sourceUpToDate: '源码版本已是最新',
      sourceProgress: '构建进度',
      sourceStep: '阶段 {current}/{total}',
      sourceStageElapsed: '当前阶段已用 {seconds} 秒',
      sourceTotalElapsed: '总用时 {seconds} 秒',
      sourceFetching: '正在下载源码…',
      sourceDownloading: '正在下载源码 {percent}%',
      sourceDownloadResolving: '源码已下载，正在解析增量 {percent}%',
      sourceObjects: '对象 {received}/{total}',
      sourceDownloadBytes: '已下载 {bytes}',
      sourceDownloadSpeed: '速度 {speed}',
      sourceDeltas: '增量 {done}/{total}',
      sourcePreparing: '正在准备工作目录…',
      sourceDetecting: '正在检测 Node / pnpm 运行时…',
      sourceInstalling: '正在安装依赖…',
      sourceInstallingPhase: '正在安装依赖 · {phase}',
      sourcePhaseResolving: '解析依赖',
      sourcePhaseDownloading: '下载依赖包',
      sourcePhaseLinking: '写入依赖',
      sourceDependencies: '依赖：解析 {resolved} · 复用 {reused} · 下载 {downloaded} · 写入 {added}',
      sourceDependenciesTotal: '依赖包总数 {total}',
      sourceCompiling: '正在编译并打包（已输出 {lines} 行日志）',
      sourceVerifying: '正在校验产物版本与代码签名…',
      sourceActivity: '最近输出',
      sourceStageTime: '{seconds} 秒',
      sourceDmg: '安装镜像',
      sourceApp: '应用包',
      sourceVerifiedAt: '校验时间',
      sourceInstallLog: '安装日志',
      sourceBackup: '旧版备份',
    }

    const en = {
      panelTitle: 'Version & updates',
      panelHint: 'Check whether DSH Desktop has a newer release',
      loading: 'Checking for updates…',
      checking: 'Checking…',
      refresh: 'Check again',
      updateLabel: 'Update',
      updateTip: 'Update {version} is available — click to update on the plugin page',
      update: 'Update now',
      download: 'Download installer',
      upToDate: 'You are on the latest version',
      available: 'Version v{version} is available',
      currentVersion: 'Installed',
      latestVersion: 'Available',
      unknown: 'unknown',
      checkFailed: 'Update check failed',
      feedUnreachable: 'Update feed unreachable',
      feedUnconfigured: 'No update feed configured',
      manifestInvalid: 'The feed returned no usable version',
      versionUnknown: 'Cannot determine the installed version',
      downloading: 'Downloading {percent}%',
      verifying: 'Verifying…',
      ready: 'Installer ready — restart to install',
      installing: 'Installing and restarting…',
      handedOff: 'Handed to the in-app updater — confirm in the native dialog',
      openedDownload: 'Download page opened — follow its instructions',
      browserMode: 'This page is not inside the Desktop app, so it can only download an installer.',
      nativeHint: 'One-click update runs the Desktop app’s own updater: download → verify → confirmed restart. This page never replaces application files.',
      feedLabel: 'Feed',
      checkedAt: 'Last checked',
      nativePhase: 'In-app updater',
      updateFailed: 'The in-app updater failed: {reason}',
      updateFailedCheck: 'update check',
      updateFailedDownload: 'download',
      updateFailedInstall: 'installation',
      updateFailedGeneric: 'unknown reason',
      noAction: 'That feed is not the app’s own updater feed, so it cannot be installed from here',
      sourceTitle: 'Build from source',
      sourceHint: 'Fetches a DSH release tag from GitHub, compiles and packages it with local Node/pnpm in a non-iCloud work directory, then — only after you confirm and quit the app — a detached installer swaps the bundle and reopens it. Nothing is modified while the app is running.',
      sourceAvailable: 'Source version v{version} is available ({tag})',
      sourceRunning: 'Building v{version} from source ({stage}, {elapsed}s elapsed)',
      sourceBuildFailed: 'Source build failed',
      sourceCancelled: 'Source build cancelled',
      sourceBuilt: 'v{version} was built and verified',
      sourceInstallPending: 'Install of v{version} scheduled: quit DeepSeek Harness completely (Command+Q) to swap and reopen',
      sourceCheckFailed: 'Source update check failed',
      sourceStart: 'Build from source',
      sourceRebuild: 'Rebuild',
      sourceInstall: 'Schedule install',
      sourceCancel: 'Cancel build',
      sourceCancelInstall: 'Cancel scheduled install',
      sourceRepo: 'Source repository',
      sourceTag: 'Source version',
      sourceWorkDir: 'Work directory',
      sourceStage: 'Build stage',
      stagePrepare: 'Prepare',
      stageFetch: 'Fetch source',
      stageRuntime: 'Resolve runtime',
      stageInstall: 'Install dependencies',
      stagePackage: 'Compile and package',
      stageVerify: 'Verify artifacts',
      installConfirm: 'This will schedule v{version} for install; the app will not quit automatically. Quit DeepSeek Harness completely (Command+Q); only after it exits will the detached installer replace the app and reopen it on success. Continue?',
      installScheduled: 'Install scheduled — quit DeepSeek Harness completely to finish the swap',
      installCancelled: 'Cancelled the waiting install job',
      sourceStarted: 'Source build started; stages and logs will appear here',
      sourceCancelledNotice: 'Requested cancellation of the source build',
      sourceFailedNotice: 'Action failed: {reason}',
      sourceUpToDate: 'Source version is up to date',
      sourceProgress: 'Build progress',
      sourceStep: 'Stage {current}/{total}',
      sourceStageElapsed: 'Current stage {seconds}s',
      sourceTotalElapsed: '{seconds}s total',
      sourceFetching: 'Downloading source…',
      sourceDownloading: 'Downloading source {percent}%',
      sourceDownloadResolving: 'Source downloaded; resolving deltas {percent}%',
      sourceObjects: '{received}/{total} objects',
      sourceDownloadBytes: '{bytes} downloaded',
      sourceDownloadSpeed: 'speed {speed}',
      sourceDeltas: 'deltas {done}/{total}',
      sourcePreparing: 'Preparing the work directory…',
      sourceDetecting: 'Detecting Node / pnpm runtime…',
      sourceInstalling: 'Installing dependencies…',
      sourceInstallingPhase: 'Installing dependencies · {phase}',
      sourcePhaseResolving: 'resolving',
      sourcePhaseDownloading: 'downloading packages',
      sourcePhaseLinking: 'linking packages',
      sourceDependencies: 'Dependencies: resolved {resolved} · reused {reused} · downloaded {downloaded} · added {added}',
      sourceDependenciesTotal: '{total} packages total',
      sourceCompiling: 'Compiling and packaging ({lines} log lines)',
      sourceVerifying: 'Verifying artifact version and code signature…',
      sourceActivity: 'Latest output',
      sourceStageTime: '{seconds}s',
      sourceDmg: 'Disk image',
      sourceApp: 'Application bundle',
      sourceVerifiedAt: 'Verified at',
      sourceInstallLog: 'Install log',
      sourceBackup: 'Previous backup',
    }

    const CSS = [
      '.upd-page{display:flex;flex-direction:column;gap:16px;padding:24px;height:100%;overflow:auto;box-sizing:border-box}',
      '.upd-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}',
      '.upd-version{display:inline-flex;align-items:center;gap:5px;flex:none;height:26px;padding:0 10px;border-radius:999px;text-decoration:none;white-space:nowrap;color:#fff;background:var(--dsw-alias-brand-primary);font-size:11.5px;font-weight:600}',
      '.upd-version:hover{filter:brightness(1.08)}',
      '.upd-version-label{opacity:.9;font-weight:500}',
      '.upd-version-number{font-variant-numeric:tabular-nums}',
      '.upd-title{font-size:16px;font-weight:600;color:var(--dsw-alias-label-primary)}',
      '.upd-sub{font-size:12px;color:var(--dsw-alias-label-tertiary);margin-top:2px}',
      '.upd-card{background:var(--dsw-alias-bg-layer-1);border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);padding:16px;display:flex;flex-direction:column;gap:12px}',
      '.upd-row{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:13px}',
      '.upd-key{color:var(--dsw-alias-label-secondary)}',
      '.upd-val{color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}',
      '.upd-status{font-size:14px;font-weight:600}',
      '.upd-status[data-tone=ok]{color:var(--dsw-alias-state-success-primary)}',
      '.upd-status[data-tone=accent]{color:var(--dsw-alias-brand-primary)}',
      '.upd-status[data-tone=error]{color:var(--dsw-alias-state-error-primary)}',
      '.upd-status[data-tone=idle]{color:var(--dsw-alias-label-secondary)}',
      '.upd-detail{font-size:12px;color:var(--dsw-alias-label-tertiary);line-height:1.5;white-space:pre-wrap;word-break:break-word}',
      '.upd-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.upd-btn{appearance:none;cursor:pointer;font-size:13px;line-height:1;padding:9px 14px;border-radius:var(--dsw-radius-sm);border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}',
      '.upd-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}',
      '.upd-btn:disabled{opacity:.5;cursor:default}',
      '.upd-btn[data-kind=primary]{background:var(--dsw-alias-brand-primary);border-color:transparent;color:#fff}',
      '.upd-btn[data-kind=primary]:hover:not(:disabled){filter:brightness(1.06)}',
      '.upd-btn:focus-visible{outline:2px solid var(--dsw-focus-ring-color);outline-offset:2px}',
      '.upd-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:var(--dsw-alias-label-tertiary);word-break:break-all}',
      '.upd-warn{font-size:12px;color:var(--dsw-alias-state-warn-primary);line-height:1.5}',
      '.upd-stages{display:flex;flex-wrap:wrap;gap:6px}',
      '.upd-stage{font-size:11px;line-height:1;padding:5px 8px;border-radius:999px;border:.5px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-tertiary);background:var(--dsw-alias-bg-base)}',
      '.upd-stage[data-status=done]{color:var(--dsw-alias-state-success-primary);border-color:var(--dsw-alias-state-success-primary)}',
      '.upd-stage[data-status=running]{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}',
      '.upd-stage[data-status=failed]{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}',
      '.upd-stage[data-status=cancelled]{color:var(--dsw-alias-state-warn-primary);border-color:var(--dsw-alias-state-warn-primary)}',
      '.upd-stage-time{opacity:.75;margin-left:4px;font-variant-numeric:tabular-nums}',
      '.upd-progress{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-radius:var(--dsw-radius-sm);border:.5px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base)}',
      '.upd-progress-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;font-size:12px}',
      '.upd-progress-label{color:var(--dsw-alias-label-primary);font-weight:600;line-height:1.4}',
      '.upd-progress-meta{color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.upd-progress-track{position:relative;height:6px;border-radius:999px;background:var(--dsw-alias-border-l1);overflow:hidden}',
      '.upd-progress-fill{height:100%;width:0;border-radius:999px;background:var(--dsw-alias-brand-primary);transition:width .3s ease}',
      '.upd-progress-fill.is-indeterminate{width:35%;animation:dsh-upd-indeterminate 1.4s ease-in-out infinite}',
      '@keyframes dsh-upd-indeterminate{0%{transform:translateX(-110%)}100%{transform:translateX(300%)}}',
      '@media (prefers-reduced-motion: reduce){.upd-progress-fill.is-indeterminate{animation:none;width:100%;opacity:.55;transform:none}}',
      '.upd-activity{display:flex;flex-direction:column;align-items:stretch;gap:3px}',
      '.upd-activity-text{overflow-wrap:anywhere}',
      '.upd-log{max-height:180px;overflow:auto;margin:0;padding:10px;border-radius:var(--dsw-radius-sm);border:.5px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:1.45;white-space:pre-wrap;word-break:break-word;color:var(--dsw-alias-label-secondary)}',
      '.upd-error-text{font-size:12px;color:var(--dsw-alias-state-error-primary);line-height:1.5;white-space:pre-wrap;word-break:break-word}',
    ].join('\n')

    // -------------------------------------------------------------------- data

    const STATUS_TIMEOUT_MS = 20_000

    async function requestStatus({ refresh = false } = {}) {
      const controller = typeof AbortController === 'function' ? new AbortController() : null
      const timer = controller === null ? undefined : setTimeout(() => controller.abort(), STATUS_TIMEOUT_MS)
      try {
        const response = await fetch(`${API_PREFIX}/status${refresh ? '?refresh=1' : ''}`, {
          credentials: 'same-origin',
          headers: { accept: 'application/json' },
          ...(controller === null ? {} : { signal: controller.signal }),
        })
        if (!response.ok) throw new Error(`${API_PREFIX}/status: HTTP ${response.status}`)
        return await response.json()
      } finally {
        if (timer !== undefined) clearTimeout(timer)
      }
    }

    async function requestSourceStatus({ refresh = false } = {}) {
      const controller = typeof AbortController === 'function' ? new AbortController() : null
      const timer = controller === null ? undefined : setTimeout(() => controller.abort(), STATUS_TIMEOUT_MS)
      try {
        const response = await fetch(API_PREFIX + '/source/status' + (refresh ? '?refresh=1' : ''), {
          credentials: 'same-origin',
          headers: { accept: 'application/json' },
          ...(controller === null ? {} : { signal: controller.signal }),
        })
        if (!response.ok) return null
        const body = await response.json()
        if (body && body.kind === 'source' && body.source && typeof body.source === 'object') return body
        return null
      } catch (_error) {
        return null
      } finally {
        if (timer !== undefined) clearTimeout(timer)
      }
    }

    async function sourceAction(path, body) {
      const controller = typeof AbortController === 'function' ? new AbortController() : null
      const timer = controller === null ? undefined : setTimeout(() => controller.abort(), STATUS_TIMEOUT_MS)
      try {
        const response = await fetch(API_PREFIX + path, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { accept: 'application/json', 'content-type': 'application/json' },
          body: JSON.stringify(body ?? {}),
          ...(controller === null ? {} : { signal: controller.signal }),
        })
        let parsed = null
        try { parsed = await response.json() } catch (_error) { parsed = null }
        if (!response.ok || parsed === null || parsed.ok === false) {
          const message = parsed?.error?.message ?? parsed?.message ?? ('HTTP ' + response.status)
          throw new Error(message)
        }
        return parsed
      } catch (error) {
        if (error && error.name === 'AbortError') throw new Error('请求超时')
        throw error
      } finally {
        if (timer !== undefined) clearTimeout(timer)
      }
    }

    const STAGE_KEYS = {
      prepare: 'stagePrepare',
      fetch: 'stageFetch',
      runtime: 'stageRuntime',
      install: 'stageInstall',
      package: 'stagePackage',
      verify: 'stageVerify',
    }

    const STAGE_ORDER = ['prepare', 'fetch', 'runtime', 'install', 'package', 'verify']
    const INSTALL_PHASE_KEYS = {
      resolving: 'sourcePhaseResolving',
      downloading: 'sourcePhaseDownloading',
      linking: 'sourcePhaseLinking',
    }

    function clampPercent(value) {
      const number = Number(value)
      if (!Number.isFinite(number)) return null
      return Math.min(100, Math.max(0, Math.round(number)))
    }

    function secondsOf(ms) {
      return Math.max(0, Math.round((Number(ms) || 0) / 1000))
    }

    function stageKey(id) {
      return STAGE_KEYS[id] ?? id ?? ''
    }

    /** Pure: turn a source status payload into what the source card shows. */
    function describeSource(value) {
      if (value === null || value === undefined || typeof value !== 'object') return { tone: 'idle', title: null, detail: '' }
      if (value.installer && typeof value.installer === 'object') {
        return { tone: 'accent', title: 'sourceInstallPending', detail: '', version: value.installer.version ?? '' }
      }
      const job = value.job
      if (job && typeof job === 'object') {
        if (job.status === 'running') {
          return {
            tone: 'accent',
            title: 'sourceRunning',
            detail: '',
            version: job.version ?? '',
            stage: job.stage ?? '',
            elapsed: Math.max(0, Math.round((Number(job.elapsedMs) || 0) / 1000)),
          }
        }
        if (job.status === 'failed') {
          return { tone: 'error', title: 'sourceBuildFailed', detail: job.error?.message ?? '' }
        }
        if (job.status === 'cancelled') return { tone: 'idle', title: 'sourceCancelled', detail: '' }
        if (job.status === 'succeeded') {
          return { tone: 'ok', title: 'sourceBuilt', detail: '', version: job.version ?? job.result?.version ?? '' }
        }
      }
      if (value.error) return { tone: 'error', title: 'sourceCheckFailed', detail: value.error.message ?? '' }
      if (value.updateAvailable === true) {
        return { tone: 'accent', title: 'sourceAvailable', detail: '', version: value.latest?.version ?? '', tag: value.latest?.tag ?? '' }
      }
      return { tone: 'ok', title: 'sourceUpToDate', detail: '' }
    }

    /** The Desktop preload bridge, or null when this page is not the product window. */
    function nativeUpdater() {
      const bridge = window.dshDesktop
      if (bridge === undefined || bridge === null) return null
      const updates = bridge.updates
      if (updates === undefined || updates === null) return null
      if (typeof updates.status !== 'function' || typeof updates.open !== 'function') return null
      if (typeof updates.subscribe !== 'function') return null
      return updates
    }

    /** Native failure kinds → which operation failed (main.js `desktopUpdateFailureKind`). */
    const NATIVE_FAILURE_REASON = {
      check: 'updateFailedCheck',
      'check-network': 'updateFailedCheck',
      download: 'updateFailedDownload',
      'download-network': 'updateFailedDownload',
      install: 'updateFailedInstall',
      'install-network': 'updateFailedInstall',
    }

    /** Pure: turn a status payload + native state into what the panel shows. */
    function describeStatus(status, native) {
      if (native !== null && native.phase !== undefined && native.phase !== 'idle') {
        if (native.phase === 'downloading') {
          return { tone: 'accent', title: 'downloading', detail: '', phase: 'downloading', percent: native.percent ?? 0 }
        }
        if (native.phase === 'error') {
          const kind = typeof native.failure === 'string' ? native.failure : ''
          return {
            tone: 'error',
            title: 'updateFailed',
            detail: '',
            phase: 'error',
            reason: NATIVE_FAILURE_REASON[kind] ?? 'updateFailedGeneric',
          }
        }
        return {
          tone: 'accent',
          title: native.phase,
          detail: '',
          phase: native.phase,
          version: typeof native.version === 'string' ? native.version : '',
        }
      }
      if (status.kind === 'loading') return { tone: 'idle', title: 'loading', detail: '' }
      if (status.kind === 'error') return { tone: 'error', title: 'checkFailed', detail: status.message }
      const value = status.value
      if (value === null || typeof value !== 'object') return { tone: 'error', title: 'checkFailed', detail: '' }
      if (value.error) {
        const key = value.error.kind === 'feed-unreachable' || value.error.kind === 'feed-timeout'
          ? 'feedUnreachable'
          : value.error.kind === 'feed-unconfigured'
            ? 'feedUnconfigured'
            : value.error.kind === 'manifest-invalid'
              ? 'manifestInvalid'
              : value.error.kind === 'version-unknown'
                ? 'versionUnknown'
                : 'checkFailed'
        return { tone: 'error', title: key, detail: value.error.message ?? '', currentVersion: value.currentVersion }
      }
      if (value.updateAvailable === true) {
        return { tone: 'accent', title: 'available', detail: '', version: value.latest?.version ?? '' }
      }
      return { tone: 'ok', title: 'upToDate', detail: '' }
    }

    /** Pure: which button the user gets, and what it does. */
    function resolveAction(status, updater) {
      if (status.kind !== 'ready') return { kind: 'none' }
      const value = status.value
      if (value === null || value.updateAvailable !== true) return { kind: 'none' }
      const ownFeed = value.feed?.source === 'app-update.yml'
      if (updater !== null && ownFeed) return { kind: 'native', version: value.latest?.version ?? '' }
      if (typeof value.latest?.downloadUrl === 'string') {
        return { kind: 'download', url: value.latest.downloadUrl, nativeMismatch: updater !== null && !ownFeed }
      }
      return { kind: 'none', version: value.latest?.version ?? '' }
    }

    // ------------------------------------------------------------------- views

    const VERSION_TIMEOUT_MS = 10_000

    /** This plugin's own release (`/version`), never the Desktop app's. Failure is silent. */
    async function requestVersion() {
      const controller = typeof AbortController === 'function' ? new AbortController() : null
      const timer = controller === null ? undefined : setTimeout(() => controller.abort(), VERSION_TIMEOUT_MS)
      try {
        const response = await fetch(`${API_PREFIX}/version`, {
          credentials: 'same-origin',
          headers: { accept: 'application/json' },
          ...(controller === null ? {} : { signal: controller.signal }),
        })
        if (!response.ok) return null
        const body = await response.json()
        return body && body.ok === true ? body.data : null
      } catch (_error) {
        return null
      } finally {
        if (timer !== undefined) clearTimeout(timer)
      }
    }

    /** 有新版本时显示「↑ vX.Y.Z」，点击打开插件页；检查失败或已最新时什么都不渲染。 */
    function VersionBadge(props) {
      const t = typeof props.t === 'function' ? props.t : (key) => key
      const [version, setVersion] = React.useState(null)
      React.useEffect(() => {
        let alive = true
        requestVersion().then((data) => { if (alive) setVersion(data) })
        return () => { alive = false }
      }, [])
      if (version === null || version.updateAvailable !== true || typeof version.latest !== 'string') return null
      const href = typeof version.homepage === 'string' ? version.homepage : 'https://github.com/Feahter/dsh-plugins'
      const tip = t('updateTip', { version: `v${version.latest}` })
      return h('a', {
        className: 'upd-version',
        href,
        target: '_blank',
        rel: 'noreferrer',
        title: tip,
        'aria-label': tip,
      },
      h('span', { className: 'upd-version-label' }, t('updateLabel')),
      h('span', { className: 'upd-version-number' }, `↑ v${version.latest}`))
    }

    function formatVersion(t, value) {
      return typeof value === 'string' && value !== '' ? `v${value.replace(/^v/, '')}` : t('unknown')
    }

    /** Guards against a second click landing before React commits the disabled state. */
    let handoffLatch = false
    let sourceLatch = false

    function UpdateCheckPage(props) {
      // `t` arrives because the registration declares `locale`; keep a passthrough for safety.
      const t = typeof props.t === 'function' ? props.t : (key) => key
      const [status, setStatus] = React.useState({ kind: 'loading' })
      const [native, setNative] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [handingOff, setHandingOff] = React.useState(false)
      const [notice, setNotice] = React.useState('')
      const [source, setSource] = React.useState({ kind: 'loading', value: null })
      const [sourceBusy, setSourceBusy] = React.useState(false)
      const [sourceError, setSourceError] = React.useState('')

      const releaseHandoff = () => {
        handoffLatch = false
        setHandingOff(false)
      }

      const load = (refresh) => {
        let cancelled = false
        setBusy(true)
        requestStatus({ refresh }).then((value) => {
          if (cancelled) return
          setStatus({ kind: 'ready', value })
          setBusy(false)
          releaseHandoff()
        }, (error) => {
          if (cancelled) return
          setStatus({ kind: 'error', message: String(error?.message ?? error) })
          setBusy(false)
        })
        return () => { cancelled = true }
      }

      const loadSource = (refresh) => {
        let cancelled = false
        setSourceBusy(true)
        requestSourceStatus({ refresh }).then((value) => {
          if (cancelled) return
          setSource({ kind: 'ready', value })
          setSourceBusy(false)
        }, (error) => {
          if (cancelled) return
          setSource({ kind: 'error', message: String(error?.message ?? error), value: null })
          setSourceBusy(false)
        })
        return () => { cancelled = true }
      }

      React.useEffect(() => {
        const updater = nativeUpdater()
        if (updater !== null) {
          let cancelled = false
          updater.status().then((state) => { if (!cancelled) setNative(state) }, () => {})
          const off = updater.subscribe((state) => {
            handoffLatch = false
            setNative(state)
          })
          return () => { cancelled = true; if (typeof off === 'function') off() }
        }
        return undefined
      }, [])

      React.useEffect(() => load(false), [])
      React.useEffect(() => loadSource(false), [])

      const sourceValue = source.kind === 'ready' && source.value !== null && typeof source.value === 'object' ? source.value : null
      const hasSource = sourceValue !== null && sourceValue.source !== null && typeof sourceValue.source === 'object'
      const sourceJob = hasSource ? (sourceValue.job ?? null) : null
      const sourceRunning = sourceJob !== null && sourceJob.status === 'running'

      React.useEffect(() => {
        if (!sourceRunning) return undefined
        let alive = true
        let timer = null
        const poll = () => {
          if (!alive) return
          timer = setTimeout(() => {
            if (!alive) return
            requestSourceStatus({ refresh: false }).then((value) => {
              if (!alive) return
              if (value !== null) setSource({ kind: 'ready', value })
              poll()
            }, () => {
              if (alive) poll()
            })
          }, 1000)
        }
        poll()
        return () => {
          alive = false
          if (timer !== null) clearTimeout(timer)
        }
      }, [sourceRunning])

      const view = describeStatus(status, native)
      const action = resolveAction(status, nativeUpdater())
      const value = status.kind === 'ready' ? status.value : null
      const currentVersion = value?.currentVersion ?? view.currentVersion ?? null
      const latestVersion = value?.latest?.version ?? null

      const sourceView = describeSource(hasSource ? sourceValue : null)
      const sourceStatusText = (() => {
        if (!hasSource || sourceView.title === null) return ''
        if (sourceView.title === 'sourceRunning') {
          return t('sourceRunning', { version: sourceView.version, stage: t(stageKey(sourceView.stage)), elapsed: sourceView.elapsed })
        }
        if (sourceView.title === 'sourceAvailable') {
          return t('sourceAvailable', { version: sourceView.version, tag: sourceView.tag })
        }
        if (sourceView.title === 'sourceBuilt') return t('sourceBuilt', { version: sourceView.version })
        if (sourceView.title === 'sourceInstallPending') return t('sourceInstallPending', { version: sourceView.version })
        return t(sourceView.title)
      })()

      const runSource = (path, body, onSuccess) => {
        if (sourceBusy || sourceLatch) return
        sourceLatch = true
        setSourceBusy(true)
        setSourceError('')
        Promise.resolve()
          .then(() => sourceAction(path, body))
          .then((result) => {
            if (typeof onSuccess === 'function') onSuccess(result)
            loadSource(false)
          }, (error) => {
            setSourceError(t('sourceFailedNotice', { reason: String(error?.message ?? error) }))
          })
          .then(() => {
            sourceLatch = false
            setSourceBusy(false)
          }, () => {
            sourceLatch = false
            setSourceBusy(false)
          })
      }

      const onSourceStart = () => {
        setNotice('sourceStarted')
        runSource('/source/start', {})
      }
      const onSourceCancel = () => {
        setNotice('sourceCancelledNotice')
        runSource('/source/cancel', {})
      }
      const onSourceInstall = () => {
        if (!sourceJob || typeof sourceJob.id !== 'string') return
        const question = t('installConfirm', { version: sourceJob.version })
        if (typeof window.confirm === 'function') {
          let confirmed = false
          try { confirmed = window.confirm(question) === true } catch (_error) { confirmed = false }
          if (!confirmed) return
        }
        runSource('/source/install', { jobId: sourceJob.id, confirm: true }, () => {
          setNotice('installScheduled')
        })
      }
      const onSourceCancelInstall = () => {
        runSource('/source/install/cancel', {}, () => {
          setNotice('installCancelled')
        })
      }

      const onUpdate = () => {
        if (handingOff || handoffLatch) return
        const updater = nativeUpdater()
        if (action.kind === 'native' && updater !== null) {
          handoffLatch = true
          setHandingOff(true)
          setNotice('handedOff')
          Promise.resolve(updater.open()).then(releaseHandoff, releaseHandoff)
          return
        }
        if (action.kind === 'download' && typeof window.open === 'function') {
          handoffLatch = true
          setHandingOff(true)
          window.open(action.url, '_blank', 'noopener')
          setNotice('openedDownload')
          setTimeout(releaseHandoff, 1500)
        }
      }

      const statusText = view.title === 'loading'
        ? t('loading')
        : view.title === 'available'
          ? t('available', { version: view.version })
          : view.title === 'downloading'
            ? t('downloading', { percent: view.percent })
            : view.title === 'verifying'
              ? t('verifying')
              : view.title === 'ready'
                ? t('ready')
                : view.title === 'installing'
                  ? t('installing')
                  : view.title === 'updateFailed'
                    ? t('updateFailed', { reason: t(view.reason ?? 'updateFailedGeneric') })
                    : view.title === 'checkFailed' || view.tone === 'error'
                    ? t(view.title === 'checkFailed' ? 'checkFailed' : view.title)
                    : t('upToDate')

      const rows = []
      rows.push(h('div', { key: 'current', className: 'upd-row' },
        h('span', { className: 'upd-key' }, t('currentVersion')),
        h('span', { className: 'upd-val' }, formatVersion(t, currentVersion))))
      if (latestVersion !== null) {
        rows.push(h('div', { key: 'latest', className: 'upd-row' },
          h('span', { className: 'upd-key' }, t('latestVersion')),
          h('span', { className: 'upd-val' }, formatVersion(t, latestVersion))))
      }
      if (value?.feed?.manifestUrl) {
        rows.push(h('div', { key: 'feed', className: 'upd-row' },
          h('span', { className: 'upd-key' }, t('feedLabel')),
          h('span', { className: 'upd-mono' }, value.feed.manifestUrl)))
      }
      if (value?.checkedAt) {
        rows.push(h('div', { key: 'checked', className: 'upd-row' },
          h('span', { className: 'upd-key' }, t('checkedAt')),
          h('span', { className: 'upd-val' }, new Date(value.checkedAt).toLocaleTimeString())))
      }
      if (native !== null && native.phase !== undefined && native.phase !== 'idle') {
        rows.push(h('div', { key: 'native', className: 'upd-row' },
          h('span', { className: 'upd-key' }, t('nativePhase')),
          h('span', { className: 'upd-val' }, `${native.phase}${native.percent === undefined ? '' : ` ${native.percent}%`}`)))
      }

      const actions = []
      if (action.kind === 'native' || action.kind === 'download') {
        actions.push(h('button', {
          key: 'update',
          type: 'button',
          className: 'upd-btn',
          'data-kind': hasSource ? 'normal' : 'primary',
          disabled: busy || handingOff || view.phase === 'downloading' || view.phase === 'installing',
          onClick: onUpdate,
        }, action.kind === 'native' ? t('update') : t('download')))
      }
      actions.push(h('button', {
        key: 'refresh',
        type: 'button',
        className: 'upd-btn',
        disabled: busy,
        onClick: () => { load(true); loadSource(true) },
      }, busy ? t('checking') : t('refresh')))

      const sourceRows = []
      const sourceActions = []
      const sourceStages = []
      let sourceProgressBlock = null
      let sourceActivityRow = null
      if (hasSource) {
        if (sourceValue.source.repository) {
          sourceRows.push(h('div', { key: 'source-repo', className: 'upd-row' },
            h('span', { className: 'upd-key' }, t('sourceRepo')),
            h('span', { className: 'upd-mono' }, sourceValue.source.repository)))
        }
        if (sourceValue.latest && typeof sourceValue.latest === 'object') {
          sourceRows.push(h('div', { key: 'source-latest', className: 'upd-row' },
            h('span', { className: 'upd-key' }, t('sourceTag')),
            h('span', { className: 'upd-mono' }, (sourceValue.latest.tag ?? formatVersion(t, sourceValue.latest.version)))))
        } else if (sourceJob && typeof sourceJob.tag === 'string') {
          sourceRows.push(h('div', { key: 'source-latest', className: 'upd-row' },
            h('span', { className: 'upd-key' }, t('sourceTag')),
            h('span', { className: 'upd-mono' }, sourceJob.tag)))
        }
        if (sourceValue.source.workDir) {
          sourceRows.push(h('div', { key: 'source-workdir', className: 'upd-row' },
            h('span', { className: 'upd-key' }, t('sourceWorkDir')),
            h('span', { className: 'upd-mono' }, sourceValue.source.workDir)))
        }
        if (sourceJob) {
          sourceRows.push(h('div', { key: 'source-stage', className: 'upd-row' },
            h('span', { className: 'upd-key' }, t('sourceStage')),
            h('span', { className: 'upd-val' }, sourceJob.stage ? t(stageKey(sourceJob.stage)) : sourceJob.status)))
          if (Array.isArray(sourceJob.stages)) {
            for (const stage of sourceJob.stages) {
              const elapsed = typeof stage.elapsedMs === 'number' ? secondsOf(stage.elapsedMs) : null
              sourceStages.push(h('span', {
                key: 'stage-' + String(stage.id),
                className: 'upd-stage',
                'data-status': String(stage.status ?? 'pending'),
              }, t(stageKey(stage.id)),
              elapsed !== null && stage.status !== 'pending'
                ? h('span', { className: 'upd-stage-time' }, t('sourceStageTime', { seconds: elapsed }))
                : null))
            }
          }
          if (sourceJob.status === 'succeeded' && sourceJob.result && typeof sourceJob.result === 'object') {
            if (typeof sourceJob.result.dmgPath === 'string' && sourceJob.result.dmgPath !== '') {
              sourceRows.push(h('div', { key: 'source-dmg', className: 'upd-row' },
                h('span', { className: 'upd-key' }, t('sourceDmg')),
                h('span', { className: 'upd-mono' }, sourceJob.result.dmgPath)))
            }
            if (typeof sourceJob.result.appPath === 'string' && sourceJob.result.appPath !== '') {
              sourceRows.push(h('div', { key: 'source-app', className: 'upd-row' },
                h('span', { className: 'upd-key' }, t('sourceApp')),
                h('span', { className: 'upd-mono' }, sourceJob.result.appPath)))
            }
            if (typeof sourceJob.result.verifiedAt === 'string' && sourceJob.result.verifiedAt !== '') {
              sourceRows.push(h('div', { key: 'source-verified', className: 'upd-row' },
                h('span', { className: 'upd-key' }, t('sourceVerifiedAt')),
                h('span', { className: 'upd-val' }, new Date(sourceJob.result.verifiedAt).toLocaleTimeString())))
            }
          }
          if (typeof sourceJob.activity === 'string' && sourceJob.activity.trim() !== '') {
            sourceActivityRow = h('div', { key: 'source-activity', className: 'upd-row upd-activity' },
              h('span', { className: 'upd-key' }, t('sourceActivity')),
              h('span', { className: 'upd-mono upd-activity-text' }, sourceJob.activity))
          }
          if (sourceRunning) {
            const stageIds = Array.isArray(sourceJob.stages) && sourceJob.stages.length > 0
              ? sourceJob.stages.map((stage) => stage.id)
              : STAGE_ORDER
            const currentStageId = sourceJob.stage ?? null
            const rawIndex = currentStageId === null ? -1 : stageIds.indexOf(currentStageId)
            const currentIndex = rawIndex < 0 ? 0 : rawIndex
            const stageSeconds = secondsOf(sourceJob.stageElapsedMs)
            const totalSeconds = secondsOf(sourceJob.elapsedMs)
            const progress = sourceJob.progress !== null && typeof sourceJob.progress === 'object' && sourceJob.progress.stage === currentStageId
              ? sourceJob.progress
              : null
            const details = []
            let title = ''
            let percent = null
            if (currentStageId === 'fetch') {
              const phase = progress?.phase
              if (phase === 'receiving') {
                percent = clampPercent(progress.percent)
                title = percent === null ? t('sourceFetching') : t('sourceDownloading', { percent })
              } else if (phase === 'resolving') {
                const phasePercent = clampPercent(progress.phasePercent)
                percent = 100
                title = t('sourceDownloadResolving', { percent: phasePercent === null ? 0 : phasePercent })
              } else {
                title = t('sourceFetching')
              }
              if (progress?.objects && typeof progress.objects === 'object') {
                details.push(t('sourceObjects', { received: progress.objects.received ?? '?', total: progress.objects.total ?? '?' }))
              }
              if (typeof progress?.bytes === 'string' && progress.bytes !== '') {
                details.push(t('sourceDownloadBytes', { bytes: progress.bytes }))
              }
              if (typeof progress?.speed === 'string' && progress.speed !== '') {
                details.push(t('sourceDownloadSpeed', { speed: progress.speed }))
              }
              if (progress?.deltas && typeof progress.deltas === 'object') {
                details.push(t('sourceDeltas', { done: progress.deltas.done ?? '?', total: progress.deltas.total ?? '?' }))
              }
            } else if (currentStageId === 'install') {
              const phaseKey = INSTALL_PHASE_KEYS[progress?.phase]
              title = phaseKey ? t('sourceInstallingPhase', { phase: t(phaseKey) }) : t('sourceInstalling')
              if (progress?.packages && typeof progress.packages === 'object') {
                details.push(t('sourceDependencies', {
                  resolved: progress.packages.resolved ?? 0,
                  reused: progress.packages.reused ?? 0,
                  downloaded: progress.packages.downloaded ?? 0,
                  added: progress.packages.added ?? 0,
                }))
              }
              if (Number.isFinite(Number(progress?.totalPackages))) {
                details.push(t('sourceDependenciesTotal', { total: progress.totalPackages }))
              }
            } else if (currentStageId === 'package') {
              title = t('sourceCompiling', { lines: Number(progress?.lines) || 0 })
            } else if (currentStageId === 'runtime') {
              title = t('sourceDetecting')
            } else if (currentStageId === 'verify') {
              title = t('sourceVerifying')
            } else if (currentStageId === 'prepare') {
              title = t('sourcePreparing')
            } else {
              title = t('sourceRunning', {
                version: sourceJob.version ?? '',
                stage: currentStageId ? t(stageKey(currentStageId)) : '',
                elapsed: totalSeconds,
              })
            }
            const determinate = percent !== null
            const barProps = {
              className: 'upd-progress-track',
              role: 'progressbar',
              'aria-label': t('sourceProgress'),
              'aria-valuemin': 0,
              'aria-valuemax': 100,
            }
            if (determinate) barProps['aria-valuenow'] = percent
            sourceProgressBlock = h('div', { className: 'upd-progress', 'data-testid': 'source-progress' },
              h('div', { className: 'upd-progress-head' },
                h('span', { className: 'upd-progress-label' }, title),
                h('span', { className: 'upd-progress-meta' },
                  t('sourceStep', { current: currentIndex + 1, total: stageIds.length }) + ' · ' + t('sourceTotalElapsed', { seconds: totalSeconds }))),
              h('div', barProps,
                h('div', {
                  className: 'upd-progress-fill' + (determinate ? '' : ' is-indeterminate'),
                  style: determinate ? { width: percent + '%' } : undefined,
                })),
              details.length > 0 ? h('div', { className: 'upd-detail' }, details.join(' · ')) : null,
              h('div', { className: 'upd-detail' }, t('sourceStageElapsed', { seconds: stageSeconds })))
          }
        }
        if (sourceValue.installer && typeof sourceValue.installer === 'object') {
          if (typeof sourceValue.installer.logPath === 'string' && sourceValue.installer.logPath !== '') {
            sourceRows.push(h('div', { key: 'installer-log', className: 'upd-row' },
              h('span', { className: 'upd-key' }, t('sourceInstallLog')),
              h('span', { className: 'upd-mono' }, sourceValue.installer.logPath)))
          }
          if (typeof sourceValue.installer.backupPath === 'string' && sourceValue.installer.backupPath !== '') {
            sourceRows.push(h('div', { key: 'installer-backup', className: 'upd-row' },
              h('span', { className: 'upd-key' }, t('sourceBackup')),
              h('span', { className: 'upd-mono' }, sourceValue.installer.backupPath)))
          }
        }
        if (sourceRunning) {
          sourceActions.push(h('button', {
            key: 'source-cancel',
            type: 'button',
            className: 'upd-btn',
            disabled: sourceBusy,
            onClick: onSourceCancel,
          }, t('sourceCancel')))
        } else if (sourceValue.installer && typeof sourceValue.installer === 'object') {
          sourceActions.push(h('button', {
            key: 'source-cancel-install',
            type: 'button',
            className: 'upd-btn',
            disabled: sourceBusy,
            onClick: onSourceCancelInstall,
          }, t('sourceCancelInstall')))
        } else if (sourceJob && sourceJob.status === 'succeeded' && sourceJob.result) {
          sourceActions.push(h('button', {
            key: 'source-install',
            type: 'button',
            className: 'upd-btn',
            'data-kind': 'primary',
            disabled: sourceBusy,
            onClick: onSourceInstall,
          }, t('sourceInstall')))
        } else if (sourceValue.updateAvailable === true && sourceValue.canStart !== false) {
          sourceActions.push(h('button', {
            key: 'source-start',
            type: 'button',
            className: 'upd-btn',
            'data-kind': 'primary',
            disabled: sourceBusy,
            onClick: onSourceStart,
          }, sourceJob ? t('sourceRebuild') : t('sourceStart')))
        }
      }

      const notes = []
      if (notice !== '') notes.push(h('div', { key: 'notice', className: 'upd-detail' }, t(notice)))
      if (nativeUpdater() === null) notes.push(h('div', { key: 'browser', className: 'upd-warn' }, t('browserMode')))
      if (action.kind === 'none' && value?.updateAvailable === true && action.version) {
        notes.push(h('div', { key: 'mismatch', className: 'upd-warn' }, t('noAction')))
      }
      notes.push(h('div', { key: 'hint', className: 'upd-detail' }, t('nativeHint')))

      const sourceCard = hasSource
        ? h('div', { className: 'upd-card', 'data-testid': 'source-card' },
          h('div', { className: 'upd-title' }, t('sourceTitle')),
          h('div', { className: 'upd-detail' }, t('sourceHint')),
          h('div', { className: 'upd-status', 'data-tone': sourceView.tone, role: 'status' }, sourceStatusText),
          sourceView.detail ? h('div', { className: 'upd-detail' }, sourceView.detail) : null,
          sourceRows,
          sourceStages.length > 0 ? h('div', { className: 'upd-stages' }, sourceStages) : null,
          sourceProgressBlock,
          sourceActivityRow,
          sourceJob && Array.isArray(sourceJob.logTail) && sourceJob.logTail.length > 0
            ? h('pre', { className: 'upd-log' }, sourceJob.logTail.slice(-24).join('\n'))
            : null,
          sourceActions.length > 0 ? h('div', { className: 'upd-actions' }, sourceActions) : null,
          sourceError !== '' ? h('div', { className: 'upd-error-text' }, sourceError) : null)
        : null

      return h('div', { className: 'upd-page' },
        h('div', { className: 'upd-head' },
          h('div', null,
            h('div', { className: 'upd-title' }, t('panelTitle')),
            h('div', { className: 'upd-sub' }, t('panelHint'))),
          h(VersionBadge, { t })),
        h('div', { className: 'upd-card' },
          h('div', { className: 'upd-status', 'data-tone': view.tone, role: 'status' }, statusText),
          view.detail ? h('div', { className: 'upd-detail' }, view.detail) : null,
          rows,
          h('div', { className: 'upd-actions' }, actions),
          notes),
        sourceCard,
      )
    }

    function PanelIcon() {
      return h('svg', { width: 18, height: 18, viewBox: '0 0 18 18', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M9 2.5v7.5', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
        h('path', { d: 'M5.5 6.5 9 10l3.5-3.5', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { d: 'M3.5 12.5v1a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5v-1', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
      )
    }

    function insertStyles() {
      const tag = document.createElement('style')
      tag.dataset.plugin = 'dsh-update-check'
      tag.dataset.pluginCss = 'dsh-update-check/client.css'
      tag.textContent = CSS
      document.head.appendChild(tag)
      return () => { tag.remove() }
    }

    // -------------------------------------------------------------------- mount

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }))
      ctx.effect(() => insertStyles())
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_KEY,
        order: 60,
        label: () => (ctx.locale.bind(NS))('panelTitle'),
      }, PanelIcon))
      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_KEY,
        locale: NS,
      }, UpdateCheckPage))
    }

    return {
      inject: ['slots', 'locale'],
      apply,
      // Test seams: pure helpers, no DOM required.
      __test: { describeStatus, resolveAction, requestStatus, requestSourceStatus, sourceAction, describeSource, stageKey, nativeUpdater },
    }
  },
})
