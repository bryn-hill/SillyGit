import { basename, join } from 'path'
import { expect, test } from '../fixtures'

test.describe('tags, worktrees and submodules in the side bar', () => {
  test('lists tags; clicking one selects its commit and its menu deletes it', async ({ sillygit, repo }) => {
    repo.git('tag', '-a', 'v1.0', '-m', 'First release', 'HEAD~1')
    repo.commitFile('later.txt', 'later\n', 'Later work')
    await sillygit.openRepository(repo.path)

    const tags = sillygit.page.getByRole('list', { name: 'Tags' })
    await expect(tags).toContainText('v1.0')
    await tags.getByRole('button', { name: /v1\.0/ }).click()
    await sillygit.graph.expectSelected('Initial commit')

    sillygit.page.on('dialog', (dialog) => dialog.accept())
    await tags.getByRole('button', { name: /v1\.0/ }).click({ button: 'right' })
    await sillygit.page.getByRole('menuitem', { name: 'Delete v1.0', exact: true }).click()
    await expect(tags).toContainText('No tags')
    expect(repo.git('tag')).toBe('')
  })

  test('shows the newest 10 tags until asked for more, and every match when filtered', async ({ sillygit, repo }) => {
    for (let i = 1; i <= 13; i++) repo.git('tag', `t${String(i).padStart(2, '0')}`)
    await sillygit.openRepository(repo.path)
    const page = sillygit.page

    const tags = page.getByRole('list', { name: 'Tags' })
    const rows = tags.getByRole('button', { name: /^t\d\d$/ })
    await expect(rows).toHaveCount(10)
    await tags.getByRole('button', { name: 'Show 3 more' }).click()
    await expect(rows).toHaveCount(13)
    await tags.getByRole('button', { name: 'Show fewer' }).click()
    await expect(rows).toHaveCount(10)

    await page.getByPlaceholder('Filter branches').fill('t')
    await expect(rows).toHaveCount(13)
    await expect(tags.getByRole('button', { name: /Show \d+ more/ })).toHaveCount(0)
  })

  test('lists linked worktrees and removes one', async ({ sillygit, repo }) => {
    const linked = join(repo.path, '..', `${basename(repo.path)}-feature`)
    repo.git('worktree', 'add', '-q', '-b', 'feature', linked)
    await sillygit.openRepository(repo.path)

    const worktrees = sillygit.page.getByRole('list', { name: 'Worktrees' })
    await expect(worktrees.getByRole('button')).toHaveCount(2)
    await expect(worktrees).toContainText('main')
    await expect(worktrees).toContainText('feature')

    sillygit.page.on('dialog', (dialog) => dialog.accept())
    await worktrees.getByRole('button', { name: /feature/ }).click({ button: 'right' })
    await sillygit.page.getByRole('menuitem', { name: 'Remove worktree…' }).click()
    await expect(worktrees).toHaveCount(0)
    expect(repo.git('worktree', 'list')).not.toContain('feature')
  })

  test('hides worktrees and submodules when there are none', async ({ sillygit, repo }) => {
    await sillygit.openRepository(repo.path)
    await expect(sillygit.page.getByRole('list', { name: 'Tags' })).toContainText('No tags')
    await expect(sillygit.page.getByRole('list', { name: 'Worktrees' })).toHaveCount(0)
    await expect(sillygit.page.getByRole('list', { name: 'Submodules' })).toHaveCount(0)
  })

  test('adds, fetches, renames and removes a remote', async ({ sillygit, repo }) => {
    repo.addPullRequestRemote(1, 'feature')
    await sillygit.openRepository(repo.path)
    const page = sillygit.page
    const remotes = page.getByRole('list', { name: 'Remotes' })
    await expect(remotes.getByRole('button', { name: /^origin/ })).toBeVisible()

    await remotes.getByRole('button', { name: 'Add remote…' }).click()
    const name = page.getByRole('dialog', { name: 'Add remote' })
    await expect(name.getByRole('textbox')).toHaveValue('upstream')
    await name.getByRole('button', { name: 'Next' }).click()
    const url = page.getByRole('dialog', { name: 'Add remote upstream' })
    await url.getByRole('textbox').fill(`${repo.path}.origin.git`)
    await url.getByRole('button', { name: 'Add and fetch' }).click()
    await expect(page.getByText('Added and fetched upstream.')).toBeVisible()
    await expect(remotes.getByRole('button', { name: /^upstream/ })).toBeVisible()
    expect(repo.git('rev-parse', '--verify', 'refs/remotes/upstream/feature').trim()).toMatch(/^[0-9a-f]{40}$/)

    await remotes.getByRole('button', { name: /^upstream/ }).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Rename…' }).click()
    const rename = page.getByRole('dialog', { name: 'Rename upstream' })
    await rename.getByRole('textbox').fill('theirs')
    await rename.getByRole('button', { name: 'Rename' }).click()
    await expect(remotes.getByRole('button', { name: /^theirs/ })).toBeVisible()
    expect(repo.git('remote').trim().split('\n').sort()).toEqual(['origin', 'theirs'])

    page.on('dialog', (dialog) => dialog.accept())
    await remotes.getByRole('button', { name: /^theirs/ }).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Remove theirs…' }).click()
    await expect(remotes.getByRole('button', { name: /^theirs/ })).toHaveCount(0)
    expect(repo.git('remote').trim()).toBe('origin')
  })
})
