import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { findRepos } from './findRepos'

describe('findRepos', () => {
  let root: string
  const repo = (...parts: string[]): string => {
    const dir = join(root, ...parts)
    mkdirSync(join(dir, '.git'), { recursive: true })
    return dir
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'sillygit-find-repos-'))
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  it('finds repos up to two levels down, not inside repos, hidden or dependency folders', async () => {
    const b = repo('b')
    const a = repo('a')
    const nested = repo('clients', 'acme')
    repo('a', 'inner')
    repo('.hidden', 'x')
    repo('node_modules', 'pkg')
    repo('one', 'two', 'three')
    // A worktree's .git is a file.
    mkdirSync(join(root, 'wt'))
    writeFileSync(join(root, 'wt', '.git'), 'gitdir: /elsewhere\n')
    expect(await findRepos([root])).toEqual([a, b, nested, join(root, 'wt')])
  })

  it('takes a picked folder that is a repo as it is, and lists each repo once', async () => {
    const a = repo('a')
    expect(await findRepos([a, root, join(root, 'missing')])).toEqual([a])
  })
})
