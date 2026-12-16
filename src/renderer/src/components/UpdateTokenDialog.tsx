import { useEffect, useState, type JSX } from 'react'
import {
  PROVIDERS,
  PROVIDER_ORDER,
  guessProvider,
  normalizeOrganization,
  type GitProvider,
  type ProviderAccount
} from '../../../shared/accounts'
import type { AuthFailure } from '../../../shared/authFailure'

/** Git hosts, not issue trackers, for when the host doesn't say which service it is. */
const GIT_PROVIDERS = PROVIDER_ORDER.filter((p) => !PROVIDERS[p].issueTracker)

/** The signed-in account git used for the host, matching the organization on Azure DevOps. */
function accountFor(accounts: ProviderAccount[], failure: AuthFailure): ProviderAccount | null {
  return (
    accounts.find(
      (a) =>
        a.host === failure.host &&
        !PROVIDERS[a.provider].issueTracker &&
        (!failure.organization || (a.organization ?? '').toLowerCase() === failure.organization.toLowerCase())
    ) ?? null
  )
}

/** What went wrong, in a sentence, for the top of the dialog. */
function explain(failure: AuthFailure, account: ProviderAccount | null): string {
  if (failure.kind === 'missing') {
    return `Git has no token to sign in to ${failure.host} with. Add one here and SillyGit will send it to ${failure.host} from now on.`
  }
  if (account) {
    return `${failure.host} turned down the token SillyGit has for ${account.username}. It has most likely expired or been revoked. Create a new one and paste it here; it replaces the old one.`
  }
  return `${failure.host} turned down the token git sent, most likely an expired one saved by git or your keychain. Paste a new token here and SillyGit will send it to ${failure.host} from now on.`
}

/**
 * Shown when a pull, push or fetch fails because the host won't take the
 * token: says so plainly, links to the page that makes a new token, saves the
 * pasted one in place of the old (checking it with the service first), and
 * runs the failed command again when there is one to run.
 */
export default function UpdateTokenDialog({
  failure,
  canRetry,
  onSaved,
  onClose
}: {
  failure: AuthFailure
  /** Whether the failed command can run again once the token is saved. */
  canRetry: boolean
  onSaved: (account: ProviderAccount) => void
  onClose: () => void
}): JSX.Element {
  // undefined while the signed-in accounts load.
  const [account, setAccount] = useState<ProviderAccount | null | undefined>(undefined)
  const [picked, setPicked] = useState<GitProvider | null>(null)
  const [username, setUsername] = useState('')
  const [organization, setOrganization] = useState(failure.organization ?? '')
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    void window.api.listAccounts().then((res) => {
      if (live) setAccount(res.ok ? accountFor(res.data, failure) : null)
    })
    return () => {
      live = false
    }
  }, [failure])

  const provider: GitProvider = account?.provider ?? picked ?? guessProvider(failure.host) ?? 'github'
  const known = !!account || !!guessProvider(failure.host)
  const info = PROVIDERS[provider]
  const cleanOrganization = info.needsOrganization ? normalizeOrganization(organization || account?.organization || '') : ''
  const ready =
    account !== undefined &&
    !!token.trim() &&
    (!info.needsUsername || !!username.trim()) &&
    (!info.needsOrganization || !!cleanOrganization)

  const submit = async (): Promise<void> => {
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    const res = await window.api.addAccount({
      provider,
      host: failure.host,
      username: username.trim(),
      ...(info.needsOrganization ? { organization: cleanOrganization } : {}),
      token: token.trim(),
      ...(account ? { replaces: account.id } : {})
    })
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    setToken('')
    onSaved(res.data)
  }

  const title = failure.kind === 'missing' ? `Sign in to ${failure.host}` : `Your ${info.label} token stopped working`

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>{title}</span>
          <button className="icon-button" onClick={onClose} title="Close">
            ✕
          </button>
        </div>
        <form
          aria-label="New token"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <div className="modal-body">
            <div className="modal-hint">{account === undefined ? 'Checking your accounts…' : explain(failure, account)}</div>
            {account === null && !known && (
              <div className="account-provider-tabs" role="radiogroup" aria-label="Service">
                {GIT_PROVIDERS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={p === provider}
                    className={p === provider ? 'active' : ''}
                    onClick={() => setPicked(p)}
                  >
                    {PROVIDERS[p].label}
                  </button>
                ))}
              </div>
            )}
            {info.needsUsername && (
              <>
                <label className="modal-label" htmlFor="token-username">
                  Atlassian account email
                </label>
                <input
                  id="token-username"
                  type="email"
                  placeholder="you@example.com"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </>
            )}
            {info.needsOrganization && !failure.organization && !account?.organization && (
              <>
                <label className="modal-label" htmlFor="token-organization">
                  Organization
                </label>
                <input
                  id="token-organization"
                  placeholder="contoso, or https://dev.azure.com/contoso"
                  spellCheck={false}
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                />
              </>
            )}
            <label className="modal-label" htmlFor="token-value">
              New personal access token
            </label>
            <input
              id="token-value"
              type="password"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
            <div className="modal-hint">
              {info.scopesHint}{' '}
              <button
                type="button"
                className="link-button"
                onClick={() =>
                  void window.api.openExternal(
                    info.tokenUrl(failure.host, cleanOrganization || undefined)
                  )
                }
              >
                Create a new token on {info.label}
              </button>
            </div>
            {error && (
              <div className="modal-error" role="alert">
                {error}
              </div>
            )}
          </div>
          <div className="modal-footer">
            <button type="button" className="subtle" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="commit-button" disabled={!ready || busy}>
              {busy ? 'Checking…' : canRetry ? 'Save and try again' : 'Save token'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
