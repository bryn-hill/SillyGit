import { describe, expect, it } from 'vitest'
import { authFailure } from './authFailure'

describe('authFailure', () => {
  it('spots GitHub turning down an expired or revoked token', () => {
    const message = [
      'remote: Invalid username or token. Password authentication is not supported for Git operations.',
      "fatal: Authentication failed for 'https://github.com/bryn-hill/sillygit.git/'"
    ].join('\n')
    expect(authFailure(message)).toEqual({ kind: 'rejected', host: 'github.com' })
  })

  it('spots GitLab and self-hosted servers, with any port or user in the URL', () => {
    const gitlab = "remote: HTTP Basic: Access denied.\nfatal: Authentication failed for 'https://oauth2@gitlab.example.com:8443/team/app.git/'"
    expect(authFailure(gitlab)).toEqual({ kind: 'rejected', host: 'gitlab.example.com' })
  })

  it('keeps the Azure DevOps organization, from either style of URL', () => {
    expect(authFailure("fatal: Authentication failed for 'https://dev.azure.com/Contoso/Web/_git/site'")).toEqual({
      kind: 'rejected',
      host: 'dev.azure.com',
      organization: 'Contoso'
    })
    expect(authFailure("fatal: Authentication failed for 'https://contoso.visualstudio.com/Web/_git/site'")).toEqual({
      kind: 'rejected',
      host: 'dev.azure.com',
      organization: 'contoso'
    })
  })

  it('tells a missing token from a rejected one', () => {
    const message = "fatal: could not read Username for 'https://github.com': terminal prompts disabled"
    expect(authFailure(message)).toEqual({ kind: 'missing', host: 'github.com' })
  })

  it('ignores SSH key problems and every other failure', () => {
    expect(authFailure('git@github.com: Permission denied (publickey).\nfatal: Could not read from remote repository.')).toBeNull()
    expect(authFailure("fatal: unable to access 'https://github.com/a/b.git/': Could not resolve host: github.com")).toBeNull()
    expect(authFailure('error: Your local changes would be overwritten by merge')).toBeNull()
    expect(authFailure(null)).toBeNull()
  })

  it('needs to know the host to offer anything', () => {
    expect(authFailure('remote: Invalid username or token.')).toBeNull()
  })
})
