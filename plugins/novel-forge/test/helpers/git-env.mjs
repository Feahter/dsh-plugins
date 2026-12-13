// Test-only Git configuration isolation: temporary repositories must not run user hooks.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const directory = mkdtempSync(join(tmpdir(), 'novel-forge-git-config-'))
const emptyConfig = join(directory, 'empty.gitconfig')
writeFileSync(emptyConfig, '')
process.env.GIT_CONFIG_GLOBAL = emptyConfig
process.env.GIT_CONFIG_SYSTEM = '/dev/null'
process.once('exit', () => rmSync(directory, { recursive: true, force: true }))
