// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NewAccountInput, ProviderAccount } from '../../../shared/accounts'
import UpdateTokenDialog from './UpdateTokenDialog'
import StatusBanners from './StatusBanners'

const ada: ProviderAccount = {
  id: 'old-ada',
  provider: 'github',
  host: 'github.com',
  username: 'ada',
  displayName: 'Ada',
  avatar: null,
  emails: [],
  addedAt: '2026-01-01T00:00:00.000Z'
}

let saved: ProviderAccount[]
let addAccount: ReturnType<typeof vi.fn>
let openExternal: ReturnType<typeof vi.fn>

beforeEach(() => {
  saved = [ada]
  addAccount = vi.fn(async (input: NewAccountInput) =>
    input.token === 'bad'
      ? { ok: false, error: "GitHub didn't accept the token (401 Bad credentials)." }
      : { ok: true, data: { ...ada, id: 'new-ada' } }
  )
  openExternal = vi.fn(async () => ({ ok: true, data: undefined }))
  Object.assign(window, {
    api: { listAccounts: async () => ({ ok: true, data: saved }), addAccount, openExternal }
  })
})

afterEach(cleanup)

const failure = { kind: 'rejected' as const, host: 'github.com' }

describe('UpdateTokenDialog', () => {
  it('says the saved token stopped working and replaces it with the new one', async () => {
    const onSaved = vi.fn()
    render(<UpdateTokenDialog failure={failure} canRetry onSaved={onSaved} onClose={() => {}} />)
    await screen.findByText(/turned down the token SillyGit has for ada/)

    fireEvent.change(screen.getByLabelText('New personal access token'), { target: { value: ' ghp_new ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and try again' }))

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ ...ada, id: 'new-ada' }))
    expect(addAccount).toHaveBeenCalledWith({ provider: 'github', host: 'github.com', username: '', token: 'ghp_new', replaces: 'old-ada' })
  })

  it('opens the page for a new token on the right host', async () => {
    render(<UpdateTokenDialog failure={failure} canRetry={false} onSaved={() => {}} onClose={() => {}} />)
    await screen.findByText(/turned down the token/)
    fireEvent.click(screen.getByRole('button', { name: 'Create a new token on GitHub' }))
    expect(openExternal).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/github\.com\/settings\/tokens\/new\?/))
    expect(screen.getByRole('button', { name: 'Save token' })).toBeTruthy()
  })

  it('keeps the dialog open with the reason when the new token is turned down too', async () => {
    const onSaved = vi.fn()
    render(<UpdateTokenDialog failure={failure} canRetry onSaved={onSaved} onClose={() => {}} />)
    await screen.findByText(/turned down the token/)
    fireEvent.change(screen.getByLabelText('New personal access token'), { target: { value: 'bad' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and try again' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/401 Bad credentials/)
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('adds an account, replacing nothing, when git used a token SillyGit never had', async () => {
    saved = []
    render(<UpdateTokenDialog failure={failure} canRetry onSaved={() => {}} onClose={() => {}} />)
    await screen.findByText(/most likely an expired one saved by git or your keychain/)
    fireEvent.change(screen.getByLabelText('New personal access token'), { target: { value: 'ghp_new' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and try again' }))
    await waitFor(() => expect(addAccount).toHaveBeenCalled())
    expect(addAccount.mock.calls[0][0]).not.toHaveProperty('replaces')
  })
})

describe('StatusBanners sign-in offer', () => {
  const props = {
    onDismissError: () => {},
    notice: null,
    onDismissNotice: () => {},
    undoMessage: null,
    onUndo: () => {},
    onDismissUndo: () => {},
    restoreMessage: null,
    onRestore: () => {},
    onDismissRestore: () => {},
    bisect: null,
    lfsMissing: false,
    onInstallLfs: () => {},
    onDismissLfsMissing: () => {}
  }

  it('turns GitHub’s expired token error into an offer to update the token', () => {
    const onFixSignIn = vi.fn()
    const error =
      'remote: Invalid username or token. Password authentication is not supported for Git operations.\n' +
      "fatal: Authentication failed for 'https://github.com/bryn-hill/sillygit.git/'"
    render(<StatusBanners {...props} error={error} onFixSignIn={onFixSignIn} />)
    expect(screen.getByRole('alert').textContent).toMatch(/github\.com didn’t accept your token/)
    fireEvent.click(screen.getByRole('button', { name: 'Update token…' }))
    expect(onFixSignIn).toHaveBeenCalled()
  })

  it('shows any other error as it is', () => {
    render(<StatusBanners {...props} error="Your local changes would be overwritten" onFixSignIn={() => {}} />)
    expect(screen.getByRole('alert').textContent).toBe('Your local changes would be overwritten')
    expect(screen.queryByRole('button', { name: 'Update token…' })).toBeNull()
  })
})
