#!/usr/bin/env node
// 演示：实时听写的「基于上下文的纠错」改前 / 改后。
//
//   node scripts/demo-context.mjs            固定对话 + 真实转录抽样
//   node scripts/demo-context.mjs --no-real  只跑固定对话
//
// 固定对话是确定性的（同样的输入永远同样的输出），用来做回归对照；
// 真实转录那一节只读最近一个 Session 的本地日志，只打印统计和词表，不打印原文。

import { execFile } from 'node:child_process'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { promisify } from 'node:util'

import { buildGlossary, correctWithContext, describeChanges } from '../src/client/context.js'
import { polish } from '../src/client/polish.js'
import { recentTurns } from '../host/context.js'

const run = promisify(execFile)
// Escape codes only when a person is watching: piping to a file or CI keeps it plain.
const COLOR = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR
const paint = (code, text) => (COLOR ? code + text + '\u001b[0m' : text)
const dim = (text) => paint('\u001b[2m', text)
const bold = (text) => paint('\u001b[1m', text)
const green = (text) => paint('\u001b[32m', text)
const yellow = (text) => paint('\u001b[33m', text)

// ---------------------------------------------------------------- fixture
const CONVERSATION = [
  { role: 'user', text: '我们下周三和飞书的何书宇对一下灵犀项目的迁移方案，重点是他上次提到的版本兼容问题。' },
  { role: 'assistant', text: '好的，我会准备飞书文档，把灵犀 2.0 到 3.0 的接口差异整理出来，并约何书宇周三上午十点过一遍。' },
  { role: 'user', text: '另外提醒一下，何书宇那边还需要 DeepSeek 的转录日志。' },
]

// 真实听写里最常见的三类错：同音字（雨/宇）、产品名（灵西/灵犀、飞输/飞书）、
// 英文名的大小写与空格（deepseek / deep seek）。最后两条是对照组，必须原样。
const UTTERANCES = [
  '帮我把和何书雨的会议改到周四。',
  '灵西二点零的接口文档发给他。',
  '记得用飞输发给他，抄送非书的负责人。',
  '让他看一下 deepseek 的转录日志。',
  '周三上午的会照旧。',
  '今天的会推迟到下午。',
]

function pad(text, width) {
  let visual = 0
  for (const char of text) visual += /[\u4e00-\u9fff\uff00-\uffef]/.test(char) ? 2 : 1
  return text + ' '.repeat(Math.max(0, width - visual))
}

function section(title) {
  console.log('\n' + bold(title))
  console.log(dim('─'.repeat(76)))
}

section('1. 最近几轮对话（纠错的“上下文”）')
for (const turn of CONVERSATION) {
  console.log('  ' + (turn.role === 'user' ? '你 ' : '助手') + '  ' + dim(turn.text))
}

const glossary = buildGlossary(CONVERSATION)
section('2. 从对话里抽出的纠错词表')
// 只打印真正会触发替换的两类：中文同音候选（byKey）与英文名规范写法（latin）。
const cjkTerms = new Map()
for (const list of glossary.byKey.values()) for (const term of list) cjkTerms.set(term.term, term)
for (const term of [...cjkTerms.values()].sort((a, b) => b.score - a.score)) {
  console.log('  ' + pad(term.term, 14) + dim('权重 ' + term.score + '  同音改写'))
}
for (const term of glossary.latin.values()) {
  console.log('  ' + pad(term.term, 14) + dim('权重 ' + term.score + '  英文名规范写法'))
}
console.log('  ' + dim('（“我们/这个/方案”这类功能词不进词表，避免误改）'))

section('3. 听写结果：改前（只做本地润色） vs 改后（叠加对话上下文）')
console.log('  ' + pad('识别原文', 34) + pad('改前（润色）', 34) + '改后（+上下文）')
for (const raw of UTTERANCES) {
  const before = polish(raw)
  const result = correctWithContext(before, glossary)
  const mark = result.changes.length > 0 ? green('  ✓') : dim('  ·')
  console.log('  ' + pad(raw, 34) + pad(before, 34) + (result.changes.length > 0 ? yellow(result.text) : result.text) + mark)
  if (result.changes.length > 0) {
    console.log('  ' + ' '.repeat(34) + dim('  ' + describeChanges(result.changes)))
  }
}

section('4. 真实转录（只读本机会话日志，验证同一套抽取在真实数据上成立）')
if (process.argv.includes('--no-real')) {
  console.log('  ' + dim('跳过（--no-real）'))
} else {
  try {
    const session = await pickSession()
    if (!session) throw new Error('没有找到带中文对话的会话日志')
    const realGlossary = buildGlossary(session.turns)
    console.log('  会话：' + dim(session.file.split('/').slice(-2, -1)[0]))
    console.log('  可读事件：' + session.events.length + ' 条，最近几轮取到：' + session.turns.length + ' 轮（中文 ' + session.cjk + ' 字）')
    const names = [...new Set([...realGlossary.byKey.values()].flat().map((term) => term.term))]
    console.log('  可替换词：' + (names.length + realGlossary.latin.size) + ' 条（中文 ' + names.length + ' / 英文名 ' + realGlossary.latin.size + '）')
    console.log('  例如：' + names.slice(0, 10).map((term) => dim(term)).join(' '))
  } catch (error) {
    console.log('  ' + dim('真实转录不可用：' + (error && error.message)))
  }
}

/** Newest session logs, newest first. */
function newestSessionFiles(limit = 8) {
  const root = join(homedir(), '.dsh', 'sessions')
  const found = []
  let workspaces = []
  try {
    workspaces = readdirSync(root)
  } catch {
    return found
  }
  for (const workspace of workspaces) {
    const dir = join(root, workspace)
    let sessions = []
    try {
      if (!statSync(dir).isDirectory()) continue
      sessions = readdirSync(dir)
    } catch {
      continue
    }
    for (const session of sessions) {
      const file = join(dir, session, 'session.v4.jsonl.zstd')
      try {
        found.push({ file, mtime: statSync(file).mtimeMs })
      } catch {
        /* not a session directory */
      }
    }
  }
  return found.sort((a, b) => b.mtime - a.mtime).slice(0, limit).map((entry) => entry.file)
}

/**
 * Pick the recent session that actually holds Chinese conversation: the newest
 * log is often the one running this script, whose turns are tool chatter.
 */
async function pickSession() {
  let best = null
  for (const file of newestSessionFiles(8)) {
    let events
    try {
      events = await readSessionEvents(file)
    } catch {
      continue
    }
    const turns = recentTurns(events, { turns: 6, chars: 200 })
    const cjk = turns.reduce((total, turn) => total + (turn.text.match(/[\u4e00-\u9fff]/g) || []).length, 0)
    if (!best || cjk > best.cjk) best = { file, events, turns, cjk }
  }
  return best && best.cjk > 0 ? best : null
}

async function readSessionEvents(file) {
  // zstd frames are concatenated; the CLI is the simplest correct reader.
  const { stdout } = await run('zstd', ['-dc', file], { maxBuffer: 64 * 1024 * 1024 })
  const events = []
  for (const line of stdout.split('\n')) {
    if (!line) continue
    try {
      events.push(JSON.parse(line))
    } catch {
      /* truncated tail after a crash */
    }
  }
  return events
}