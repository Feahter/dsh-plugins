import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const css = await readFile(new URL('../client-src/style.js', import.meta.url), 'utf8')
const light = css.match(/\.nf-root\{([\s\S]*?)\n\}/)?.[1] ?? ''
const dark = css.match(/@media \(prefers-color-scheme: dark\)\{\s*\.nf-root\{([\s\S]*?)\n  \}/)?.[1] ?? ''

function token(block, name) {
  const value = block.match(new RegExp(`--nf-${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1]
  assert.ok(value, `missing --nf-${name}`)
  return value
}

function luminance(hex) {
  const channels = hex.slice(1).match(/.{2}/g).map(value => parseInt(value, 16) / 255)
  const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
}

function contrast(foreground, background) {
  const [high, low] = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return (high + 0.05) / (low + 0.05)
}

test('design tokens：令牌、可见焦点与 reduced-motion 均存在', () => {
  for (let i = 1; i <= 6; i += 1) assert.match(light, new RegExp(`--nf-space-${i}:`))
  for (const size of ['xs', 'sm', 'md', 'lg', 'xl', '2xl']) assert.match(light, new RegExp(`--nf-text-${size}:`))
  assert.match(css, /button,a,input,textarea,select\):focus-visible/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/)
})

test('design tokens：浅色与暗色正文字色满足 WCAG 对比度门槛', () => {
  assert.ok(contrast(token(light, 'ink'), token(light, 'paper')) >= 7)
  assert.ok(contrast(token(light, 'ink-2'), token(light, 'paper')) >= 4.5)
  assert.ok(contrast(token(dark, 'ink'), token(dark, 'paper')) >= 7)
  assert.ok(contrast(token(dark, 'ink-2'), token(dark, 'paper')) >= 4.5)
})
