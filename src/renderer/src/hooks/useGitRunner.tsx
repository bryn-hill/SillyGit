import { useState } from 'react'
import type { IpcResult } from '../lib/ipc'

/**
 * Runs git commands on the open repo one at a time: `busy` is up while one
 * runs (the toolbar greys out), the error and notice banners are cleared when
 * it starts, failures are reported, and the repo is refreshed afterwards.
 * The last failure is remembered with a way to run that command again, so
 * the app can offer to retry it once the cause is fixed (a new token, say).
 */
export function useGitRunner({
  repoPath,
  refresh,
  showError,
  setNotice
}: {
  repoPath: string | null
  refresh: (path: string) => Promise<void>
  showError: (message: string | null) => void
  setNotice: (message: string | null) => void
}) {
  const [busy, setBusy] = useState(false)
  // The error the last failed command showed, and how to run it again.
  const [failed, setFailed] = useState<{ error: string; retry: () => void } | null>(null)

  /** Shows `error`, remembering `retry` as the way to run the failed command again. */
  const fail = (error: string, retry: () => void): void => {
    showError(error)
    setFailed({ error, retry })
  }

  /** How to run again the command that showed `error`, when it's the one on screen. */
  const retryFor = (error: string | null): (() => void) | null =>
    error && failed?.error === error ? failed.retry : null

  const withBusy = async <T,>(fn: () => Promise<T>): Promise<T> => {
    setBusy(true)
    showError(null)
    setNotice(null)
    try {
      return await fn()
    } finally {
      setBusy(false)
    }
  }

  /** Runs `call` on the open repo, reports a failure (or hands the result to `onDone`), then refreshes. */
  const runGit = <T,>(call: (path: string) => Promise<IpcResult<T>>, onDone?: (data: T, path: string) => void): void => {
    if (!repoPath) return
    withBusy(async () => {
      const res = await call(repoPath)
      if (!res.ok) fail(res.error, () => runGit(call, onDone))
      else onDone?.(res.data, repoPath)
      await refresh(repoPath)
    })
  }

  /** Like runGit, but `after` runs once the refresh is done (so new rows exist to select). */
  const runGitThen = <T,>(call: (path: string) => Promise<IpcResult<T>>, after: (data: T) => void): void => {
    if (!repoPath) return
    withBusy(async () => {
      const res = await call(repoPath)
      if (!res.ok) fail(res.error, () => runGitThen(call, after))
      await refresh(repoPath)
      if (res.ok) after(res.data)
    })
  }

  return { busy, withBusy, runGit, runGitThen, fail, retryFor }
}

export type GitRunner = ReturnType<typeof useGitRunner>
