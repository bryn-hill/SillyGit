import { azureCredentialsFor, credentialsFor } from './accounts'
import { downloadAsDataUrl } from './avatars'
import { authorization } from './azure'

// Images in pull request descriptions and comments. The window's CSP only
// lets it show data: images, so the main process downloads them, with the
// signed-in account's token where the host keeps them private (Azure DevOps
// attachments need the PAT; GitHub's rendered bodies carry signed links).

const MAX_BYTES = 20 * 1024 * 1024

/** The Azure DevOps organization an https URL belongs to, if it's on Azure DevOps. */
export function azureOrganizationOf(url: URL): string | null {
  const host = url.hostname.toLowerCase()
  if (host === 'dev.azure.com') return decodeURIComponent(url.pathname.split('/')[1] ?? '') || null
  if (host.endsWith('.visualstudio.com')) return host.slice(0, -'.visualstudio.com'.length) || null
  return null
}

/** The headers that let a signed-in account see an image; none for hosts it has no account on. */
export async function imageHeaders(url: URL): Promise<Record<string, string>> {
  const org = azureOrganizationOf(url)
  if (org) {
    const found = await azureCredentialsFor(org)
    return found ? { Authorization: authorization(found.creds.token) } : {}
  }
  // A GitHub account's token goes to its own host only (github.com or an Enterprise server).
  const found = await credentialsFor(url.hostname.toLowerCase(), 'github')
  return found ? { Authorization: `Bearer ${found.creds.token}` } : {}
}

/** Downloads an image as a data: URL; null when it isn't an https image or can't be fetched. */
export async function fetchPrImage(src: string): Promise<string | null> {
  let url: URL
  try {
    url = new URL(src)
  } catch {
    return null
  }
  if (url.protocol !== 'https:') return null
  try {
    return await downloadAsDataUrl(url.toString(), await imageHeaders(url), MAX_BYTES)
  } catch {
    return null
  }
}
