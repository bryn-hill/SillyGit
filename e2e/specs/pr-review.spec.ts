import type { ElectronApplication } from '@playwright/test'
import { expect, test } from '../fixtures'
import { stubIpc } from '../support/ipc'
import type { PullRequestDetail } from '../../src/shared/prReview'
import type { LaunchpadData } from '../../src/shared/types'

const REPO = '/work/app'

const launchpad: LaunchpadData = {
  connected: true,
  login: 'bryn',
  pullRequests: [
    {
      number: 7,
      title: 'Add login page',
      url: 'https://github.com/bryn/app/pull/7',
      author: 'junior',
      isMine: false,
      isDraft: false,
      headRefName: 'junior/login',
      baseRefName: 'main',
      updatedAt: '2026-10-27T09:00:00Z',
      additions: 5,
      deletions: 1,
      bucket: 'needsMyReview',
      repoPath: REPO,
      repoName: 'app'
    }
  ]
}

const detail: PullRequestDetail = {
  repoPath: REPO,
  number: 7,
  title: 'Add login page',
  body: 'Adds the login page.\n\nCloses #3',
  url: 'https://github.com/bryn/app/pull/7',
  author: 'junior',
  state: 'OPEN',
  isDraft: false,
  headRefName: 'junior/login',
  baseRefName: 'main',
  headSha: 'abc123',
  mergeable: 'MERGEABLE',
  reviewDecision: 'REVIEW_REQUIRED',
  additions: 5,
  deletions: 1,
  createdAt: '2026-10-27T09:00:00Z',
  viewer: 'bryn',
  checks: [
    { name: 'unit tests', state: 'failure', description: '2 failed', url: 'https://ci.example/1' },
    { name: 'lint', state: 'success' }
  ],
  reviews: [{ id: 'R1', author: 'carol', state: 'COMMENTED', body: 'Looks close to me', submittedAt: '2026-10-27T10:00:00Z' }],
  comments: [{ id: 'C1', author: 'junior', body: 'Ready for another look', createdAt: '2026-10-27T11:00:00Z' }],
  threads: [
    {
      id: 'T1',
      path: 'src/login.ts',
      line: 2,
      startLine: null,
      side: 'RIGHT',
      isResolved: false,
      isOutdated: false,
      comments: [{ id: 'TC1', author: 'carol', body: 'Rename this to submitLogin', createdAt: '2026-10-27T10:00:00Z' }]
    }
  ],
  files: [
    {
      path: 'src/login.ts',
      status: 'modified',
      additions: 4,
      deletions: 1,
      patch: '@@ -1,3 +1,6 @@\n import { api } from "./api"\n-export function login() {}\n+export function login(user: string) {\n+  return api.post("/login", { user })\n+}\n+export const TIMEOUT = 5\n const x = 1'
    },
    { path: 'logo.png', status: 'added', additions: 0, deletions: 0, patch: null }
  ]
}

/** Replaces a channel with a handler that records each call's arguments and succeeds. */
async function recordIpc(app: ElectronApplication, channel: string): Promise<void> {
  await app.evaluate(({ ipcMain }, channel) => {
    const g = globalThis as unknown as { ipcCalls?: Record<string, unknown[][]> }
    g.ipcCalls ??= {}
    g.ipcCalls[channel] = []
    ipcMain.removeHandler(channel)
    ipcMain.handle(channel, (_e, ...args) => {
      g.ipcCalls![channel].push(args)
      return { ok: true, data: undefined }
    })
  }, channel)
}

function recorded(app: ElectronApplication, channel: string): Promise<unknown[][]> {
  return app.evaluate((_electron, channel) => (globalThis as unknown as { ipcCalls: Record<string, unknown[][]> }).ipcCalls[channel], channel)
}

test.beforeEach(async ({ electronApp }) => {
  await stubIpc(electronApp, 'launchpad:get-data', { ok: true, data: launchpad })
  await stubIpc(electronApp, 'pr:get-detail', { ok: true, data: detail })
  for (const channel of ['pr:submit-review', 'pr:add-comment', 'pr:reply-to-thread', 'pr:set-thread-resolved'])
    await recordIpc(electronApp, channel)
})

test('a pull request opens from Launchpad with its description, checks and conversation', async ({ sillygit }) => {
  await sillygit.tabs.launchpad.click()
  await sillygit.page.getByRole('button', { name: 'Review', exact: true }).click()

  const pr = sillygit.pullRequest
  await expect(pr.root).toContainText('Add login page #7')
  await expect(pr.root).toContainText('junior wants to merge junior/login into main')
  await expect(pr.root).toContainText('Closes #3')
  await expect(pr.checks).toContainText('1 failing, 1 passed')
  await expect(pr.checks).toContainText('unit tests')
  await expect(pr.root).toContainText('Looks close to me')
  await expect(pr.root).toContainText('Ready for another look')
  await expect(pr.root).toContainText('1 unresolved conversation')

  await pr.backButton.click()
  await expect(sillygit.page.getByText('Needs my review')).toBeVisible()
})

test('line comments are drafted on the diff and sent with the review', async ({ sillygit, electronApp }) => {
  // Many clicks, and with the window hidden (a local run) each one waits for frames.
  test.slow()
  await sillygit.tabs.launchpad.click()
  await sillygit.page.getByText('Add login page').click()
  const pr = sillygit.pullRequest
  await pr.filesTab.click()

  await expect(pr.file('src/login.ts')).toHaveAttribute('aria-selected', 'true')
  await expect(pr.threads).toContainText('Rename this to submitLogin')
  await expect(pr.file('src/login.ts')).toContainText('1')

  // Asking for changes needs a reason first.
  await pr.verdict('Request changes').click()
  await expect(pr.reviewBar).toContainText('Say what needs changing')
  await expect(pr.summary).toBeFocused()

  await pr.commentOnLine('LEFT', 2, 'Why drop the old signature?')
  await pr.commentOnLine('RIGHT', 4, 'Handle the error here', 3)
  await expect(pr.drafts).toHaveCount(2)
  await expect(pr.drafts.nth(1)).toContainText('lines 3–4')
  await expect(pr.reviewBar).toContainText('2 line comments will be sent with your review.')
  await expect(pr.verdict('Comment')).toHaveText('Comment (2)')

  // A binary file has no diff to comment on.
  await pr.file('logo.png').click()
  await expect(pr.diff).toContainText('No diff for this file')
  await pr.file('src/login.ts').click()

  await pr.summary.fill('A couple of things before this goes in.')
  await pr.verdict('Request changes').click()
  await expect(pr.banner).toContainText('Review sent: Request changes with 2 line comments.')
  await expect(pr.drafts).toHaveCount(0)

  const [[repoPath, number, input]] = await recorded(electronApp, 'pr:submit-review')
  expect(repoPath).toBe(REPO)
  expect(number).toBe(7)
  expect(input).toMatchObject({
    headSha: 'abc123',
    event: 'REQUEST_CHANGES',
    body: 'A couple of things before this goes in.',
    comments: [
      { path: 'src/login.ts', side: 'LEFT', line: 2, body: 'Why drop the old signature?' },
      { path: 'src/login.ts', side: 'RIGHT', line: 4, startLine: 3, body: 'Handle the error here' }
    ]
  })
})

test('threads can be replied to and resolved, and the conversation commented on', async ({ sillygit, electronApp }) => {
  await sillygit.tabs.launchpad.click()
  await sillygit.page.getByRole('button', { name: 'Review', exact: true }).click()
  const pr = sillygit.pullRequest

  await pr.root.getByPlaceholder('Add a comment to the conversation').fill('Thanks, looking now')
  await pr.root.getByRole('button', { name: 'Comment', exact: true }).first().click()
  await expect(pr.banner).toContainText('Comment added.')
  expect(await recorded(electronApp, 'pr:add-comment')).toEqual([[REPO, 7, 'Thanks, looking now']])

  await pr.filesTab.click()
  await pr.threads.getByRole('button', { name: 'Reply…' }).click()
  await pr.threads.getByPlaceholder('Reply…').fill('Agreed')
  await pr.threads.getByRole('button', { name: 'Reply', exact: true }).click()
  await pr.threads.getByRole('button', { name: 'Resolve' }).click()
  await expect.poll(() => recorded(electronApp, 'pr:set-thread-resolved')).toEqual([[REPO, 'T1', true]])
  expect(await recorded(electronApp, 'pr:reply-to-thread')).toEqual([[REPO, 'T1', 'Agreed']])
})

test("only commenting is offered on the viewer's own pull request", async ({ sillygit, electronApp }) => {
  await stubIpc(electronApp, 'pr:get-detail', { ok: true, data: { ...detail, author: 'bryn' } })
  await sillygit.tabs.launchpad.click()
  await sillygit.page.getByRole('button', { name: 'Review', exact: true }).click()
  const pr = sillygit.pullRequest
  await expect(pr.verdict('Comment')).toBeVisible()
  await expect(pr.verdict('Approve')).toHaveCount(0)
  await expect(pr.verdict('Request changes')).toHaveCount(0)
  await expect(pr.root.getByRole('button', { name: /Approve/ })).toHaveCount(0)
  await expect(pr.reviewBar).toContainText("It's your pull request")
})

test('approving takes one click, from the header or the review bar', async ({ sillygit, electronApp }) => {
  await sillygit.tabs.launchpad.click()
  await sillygit.page.getByRole('button', { name: 'Review', exact: true }).click()
  const pr = sillygit.pullRequest
  await pr.root.getByRole('button', { name: '✓ Approve' }).first().click()
  await expect(pr.banner).toContainText('Review sent: Approve.')
  expect(await recorded(electronApp, 'pr:submit-review')).toMatchObject([[REPO, 7, { event: 'APPROVE', body: '', comments: [] }]])
})

test('an approved pull request says so in the header', async ({ sillygit, electronApp }) => {
  await stubIpc(electronApp, 'pr:get-detail', {
    ok: true,
    data: { ...detail, reviews: [{ id: 'R2', author: 'bryn', state: 'APPROVED', body: '', submittedAt: '2026-10-27T12:00:00Z' }] }
  })
  await sillygit.tabs.launchpad.click()
  await sillygit.page.getByRole('button', { name: 'Review', exact: true }).click()
  const pr = sillygit.pullRequest
  await expect(pr.root.getByTestId('pr-my-verdict')).toHaveText('✓ You approved')
})

test('descriptions and comments render Markdown, with images fetched by the app', async ({ sillygit, electronApp }) => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  await stubIpc(electronApp, 'pr:image', { ok: true, data: png })
  await stubIpc(electronApp, 'pr:get-detail', {
    ok: true,
    data: {
      ...detail,
      provider: 'azure',
      body: '## Overview of Changes\n\n![screenshot](https://dev.azure.com/org/p/_apis/git/repositories/r/pullRequests/7/attachments/s.png)\n\n## Did you write unit tests?\n      - [x] Yes\n      - [ ] No',
      comments: [{ id: 'C1', author: 'junior', body: 'Fixed in `login.ts`, **thanks**', createdAt: '2026-10-27T11:00:00Z' }]
    }
  })
  await sillygit.tabs.launchpad.click()
  await sillygit.page.getByRole('button', { name: 'Review', exact: true }).click()
  const pr = sillygit.pullRequest
  await expect(pr.description.getByRole('heading', { name: 'Overview of Changes' })).toBeVisible()
  await expect(pr.description.getByRole('checkbox')).toHaveCount(2)
  await expect(pr.description.getByRole('img', { name: 'screenshot' })).toHaveAttribute('src', png)
  await expect(pr.root.locator('strong', { hasText: 'thanks' })).toBeVisible()
  // Azure DevOps votes: Reject and Wait for author as well as Approve.
  await expect(pr.verdict('Reject')).toBeVisible()
  await expect(pr.verdict('Wait for author')).toBeVisible()
})

test('the changed files list moves with the arrow keys and the diff has the full viewer tools', async ({ sillygit, electronApp }) => {
  await stubIpc(electronApp, 'pr:file-at-head', { ok: true, data: 'import { api } from "./api"\nexport function login(user: string) {}\n' })
  await sillygit.tabs.launchpad.click()
  await sillygit.page.getByText('Add login page').click()
  const pr = sillygit.pullRequest
  await pr.filesTab.click()
  await pr.file('src/login.ts').click()
  await sillygit.page.keyboard.press('ArrowDown')
  await expect(pr.file('logo.png')).toHaveAttribute('aria-selected', 'true')
  await sillygit.page.keyboard.press('ArrowUp')
  await expect(pr.file('src/login.ts')).toHaveAttribute('aria-selected', 'true')

  // Side by side keeps line comments.
  await pr.diff.getByRole('button', { name: 'Side by side' }).click()
  await expect(pr.root.getByTestId('split-diff')).toBeVisible()
  await expect(pr.threads).toContainText('Rename this to submitLogin')
  await pr.commentOnLine('RIGHT', 3, 'Split view comment')
  await expect(pr.drafts).toHaveCount(1)
  await pr.diff.getByRole('button', { name: 'Unified' }).click()

  // The whole file at the pull request's head.
  await pr.diff.getByRole('button', { name: 'File View' }).click()
  await expect(pr.diff).toContainText('export function login(user: string) {}')
})

test('AI review suggests comments that are accepted, edited or dismissed before the review goes out', async ({ sillygit, electronApp }) => {
  test.slow()
  await recordIpc(electronApp, 'ai:review-pull-request')
  await electronApp.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('ai:review-pull-request')
    ipcMain.handle('ai:review-pull-request', () => ({
      ok: true,
      data: {
        summary: 'Login works but errors are swallowed.',
        suggestions: [
          { id: 'a1', path: 'src/login.ts', line: 3, side: 'RIGHT', severity: 'high', body: 'Handle a failed `api.post`.' },
          { id: 'a2', path: 'src/login.ts', line: 5, side: 'RIGHT', severity: 'low', body: 'Name the unit: `TIMEOUT_MS`.' },
          { id: 'a3', path: 'src/login.ts', line: 2, side: 'LEFT', severity: 'info', body: 'Was the old export used elsewhere?' },
          { id: 'a4', severity: 'medium', body: 'Add a test for the login call.' }
        ]
      }
    }))
  })
  await sillygit.tabs.launchpad.click()
  await sillygit.page.getByRole('button', { name: 'Review', exact: true }).click()
  const pr = sillygit.pullRequest
  await pr.root.getByRole('button', { name: '✨ AI review' }).click()

  const card = pr.root.getByTestId('pr-ai-review')
  await expect(card).toContainText('Login works but errors are swallowed.')
  await expect(card).toContainText('3 suggested line comments in Files changed')
  await card.getByRole('button', { name: 'Add to summary' }).click()
  await expect(pr.summary).toHaveValue('Add a test for the login call.')

  await pr.filesTab.click()
  await expect(pr.file('src/login.ts')).toContainText('✨3')
  const suggestions = pr.root.getByTestId('pr-ai-suggestion')
  await expect(suggestions).toHaveCount(3)
  // Dismiss the removed-line one, edit one, accept the other.
  await suggestions.filter({ hasText: 'Was the old export' }).getByRole('button', { name: 'Dismiss' }).click()
  await suggestions.filter({ hasText: 'TIMEOUT_MS' }).getByRole('button', { name: 'Edit' }).click()
  const editing = suggestions.filter({ has: sillygit.page.getByPlaceholder('Edit the suggestion') })
  await editing.getByRole('textbox').fill('Call it `TIMEOUT_MS`, please.')
  await editing.getByRole('button', { name: 'Accept', exact: true }).click()
  await suggestions.filter({ hasText: 'Handle a failed' }).getByRole('button', { name: 'Accept', exact: true }).click()
  await expect(suggestions).toHaveCount(0)
  await expect(pr.drafts).toHaveCount(2)

  await pr.verdict('Request changes').click()
  await expect(pr.banner).toContainText('Review sent: Request changes with 2 line comments.')
  const [[, , input]] = await recorded(electronApp, 'pr:submit-review')
  expect(input).toMatchObject({
    event: 'REQUEST_CHANGES',
    body: 'Add a test for the login call.',
    comments: [
      { path: 'src/login.ts', side: 'RIGHT', line: 5, body: 'Call it `TIMEOUT_MS`, please.' },
      { path: 'src/login.ts', side: 'RIGHT', line: 3, body: 'Handle a failed `api.post`.' }
    ]
  })
})
