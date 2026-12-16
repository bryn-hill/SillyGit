import { AZURE_HOST } from './azure'

/**
 * Why git couldn't sign in to a remote over HTTPS:
 * - `rejected`: it sent a token or password and the server turned it down,
 *   which is what an expired or revoked personal access token looks like.
 * - `missing`: it had nothing to send (no account here, no credential helper).
 */
export type AuthFailureKind = 'rejected' | 'missing'

export interface AuthFailure {
  kind: AuthFailureKind
  /** The server git was talking to, e.g. "github.com"; dev.azure.com for every Azure DevOps organization. */
  host: string
  /** Azure DevOps only: the organization in the remote's URL, when it has one. */
  organization?: string
}

// What git and the big hosts print when the credentials they were sent don't
// work. GitHub: "Invalid username or token. Password authentication is not
// supported for Git operations." GitLab: "HTTP Basic: Access denied". Every
// host then gets git's own "Authentication failed for '<url>'".
const REJECTED = [
  /Authentication failed for '([^']+)'/i,
  /Invalid username or (?:token|password)/i,
  /Password authentication is not supported/i,
  /HTTP Basic: Access denied/i,
  /The requested URL returned error: 401/i
]

// With GIT_TERMINAL_PROMPT=0 git gives up when it has nothing to send.
const MISSING = /could not read (?:Username|Password) for '([^']+)'/i

/** The first https:// URL quoted or named in git's message. */
const QUOTED_URL = /'(https?:\/\/[^']+)'/i
const BARE_URL = /(https?:\/\/[^\s'"]+)/i

function locate(message: string): { host: string; organization?: string } | null {
  const url = QUOTED_URL.exec(message)?.[1] ?? BARE_URL.exec(message)?.[1]
  if (!url) return null
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  const host = parsed.hostname.toLowerCase()
  if (!host) return null
  const parts = parsed.pathname.split('/').filter(Boolean)
  if (host === AZURE_HOST && parts[0]) return { host, organization: decodeURIComponent(parts[0]) }
  if (host.endsWith('.visualstudio.com')) {
    return { host: AZURE_HOST, organization: host.slice(0, -'.visualstudio.com'.length) }
  }
  return { host }
}

/**
 * Reads a failed git command's message and says whether it failed because
 * the server wouldn't take (or never got) a token, and for which host.
 * Returns null for every other failure, SSH key problems included, since a
 * new token wouldn't fix those.
 */
export function authFailure(message: string | null | undefined): AuthFailure | null {
  if (!message) return null
  if (/Permission denied \(publickey/i.test(message)) return null
  const missing = MISSING.exec(message)
  if (missing) {
    const where = locate(`'${missing[1]}'`)
    return where ? { kind: 'missing', ...where } : null
  }
  if (!REJECTED.some((pattern) => pattern.test(message))) return null
  const where = locate(message)
  return where ? { kind: 'rejected', ...where } : null
}
