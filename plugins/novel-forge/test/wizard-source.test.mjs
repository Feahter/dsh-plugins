import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = relative => readFileSync(new URL(relative, import.meta.url), 'utf8')
const wizard = read('../client-src/components/CreateWizard.jsx')
const projectData = read('../client-src/data/create-project.js')

const keys = block => [...block.matchAll(/^\s*(\w+):/gm)].map(match => match[1]).sort()

test('新建只提交开书正文与运行参数', () => {
  assert.match(wizard, /className="nf-textarea nf-textarea-launch" aria-label="开书 prompt"/)
  assert.match(wizard, /validateLaunchPrompt\(launchPrompt\)/)
  assert.match(wizard, /startRun\(project\.id, \{ from: 'premise', autoApprove: !form\.reviewGate, window: 10 \}\)/)
  const params = wizard.match(/params: \{\n([\s\S]*?)\n\s*\},/)[1]
  assert.deepEqual(keys(params), ['title', 'launchPrompt', 'chapters', 'wordsPerChapter', 'chaptersPerVolume',
    'contextBudget', 'pov', 'protagonistGender', 'autoReview', 'reviewGate', 'language'].sort())
})

test('默认单栏：一个模板选择、一个正文编辑面、一个整份正文润色入口，没有快捷墙与起名', () => {
  assert.match(wizard, /<select[^>]*aria-label="选择模板"/)
  assert.match(wizard, /aria-label="检查并开书"/)
  assert.match(wizard, /<summary>运行设置<span className="nf-summary-meta">/)
  for (const removed of ['LAUNCH_SHORTCUTS', 'appendShortcut', 'insertShortcut', 'randomLaunchPrompt',
    'runAssist', '模板库', '随机生成', '润色种子', '起三个', '开始炼']) {
    assert.equal(wizard.includes(removed), false, `开书页不应再出现 ${removed}`)
  }
})

test('一键润色：整份正文交给 polish-launch，可撤销，超限与改稿分支不应用', () => {
  assert.match(wizard, /aria-label="一键润色提示词"/)
  assert.match(wizard, /Icon\.pen/)
  assert.doesNotMatch(wizard, /aria-label="一键润色提示词"[\s\S]{0,200}?variant="quiet"/)
  assert.match(wizard, /task: 'polish-launch'/)
  assert.match(wizard, /text: started/)
  assert.match(wizard, /撤销润色/)
  assert.match(wizard, /result\.length > MAX_LAUNCH_PROMPT/)
  assert.match(wizard, /超过 \$\{MAX_LAUNCH_PROMPT\}/)
  assert.match(wizard, /正文在润色期间被修改/)
  assert.match(wizard, /disabled=\{busy \|\| polishing\}/)
  assert.match(wizard, /<TemplateBar[^>]*busy=\{busy \|\| polishing\}/)
  assert.match(wizard, /const \[polishUndo, setPolishUndo\] = React\.useState\(null\)/)
  assert.match(wizard, /<div[^>]*role="status"[^>]*>[\s\S]*?已润色，可撤销/)
  assert.match(wizard, /setPolishUndo\(\{ text: started \}\)/)
})

test('模板保存当前正文，选中用户模板可更新/另存，换模板提供一次就地撤销', () => {
  assert.match(wizard, /saveTemplate\(name, launchPrompt\)/)
  assert.match(wizard, /updateTemplate\(selected\.id, name, launchPrompt\)/)
  assert.match(wizard, /updateTemplate[^]*?另存副本/)
  assert.match(wizard, /撤销替换/)
  assert.match(wizard, /undoReplace/)
  assert.doesNotMatch(wizard, /替换当前开书 prompt/)
  assert.doesNotMatch(wizard, /editing\.text/)
})

test('运行设置与估算默认折叠，只展开后才请求', () => {
  const [, params, deps] = wizard.match(/const estimateParams = React\.useMemo\(\(\) => \(\{([\s\S]*?)\}\), \[([^\]]+)\]\)/)
  assert.deepEqual(keys(params), ['autoReview', 'chapters', 'chaptersPerVolume', 'contextBudget', 'wordsPerChapter'])
  assert.deepEqual(deps.split(', '), ['form.chapters', 'form.wordsPerChapter', 'form.chaptersPerVolume', 'form.contextBudget'])
  assert.match(wizard, /const \[showSettings, setShowSettings\] = React\.useState\(false\)/)
  assert.match(wizard, /open=\{showSettings\}/)
  assert.match(wizard, /\{showSettings && <Estimate params=\{estimateParams\}/)
  assert.match(wizard, /const current = useEstimate\(params\)/)
  assert.match(projectData, /estimateNew\(params\)/)
  assert.doesNotMatch(wizard, /<aside className="nf-estimate">/)
})

test('服务端不足显示问题与改法；编辑清除旧建议；忙碌冻结正文模板与提交', () => {
  assert.match(wizard, /caught\?\.code === 'LAUNCH_NOT_READY'/)
  assert.match(wizard, /caught\?\.detail\?\.readiness\?\.issues/)
  assert.match(wizard, /怎么改：\{issue\.suggestion\}/)
  assert.match(wizard, /function editPrompt\(value\)[\s\S]*?setIssues\(\[\]\)/)
  assert.match(wizard, /<fieldset className="nf-create-fields" disabled=\{busy\}>/)
  assert.match(wizard, /disabled=\{busy\}/)
})
