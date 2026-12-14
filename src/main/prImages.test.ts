import { describe, expect, it } from 'vitest'
import { azureOrganizationOf } from './prImages'

describe('azureOrganizationOf', () => {
  it('finds the organization in both Azure DevOps URL styles', () => {
    expect(azureOrganizationOf(new URL('https://dev.azure.com/my-org/proj/_apis/git/repositories/r/pullRequests/1/attachments/a.png'))).toBe('my-org')
    expect(azureOrganizationOf(new URL('https://myorg.visualstudio.com/proj/_apis/x'))).toBe('myorg')
    expect(azureOrganizationOf(new URL('https://github.com/user-attachments/assets/x'))).toBeNull()
  })
})
