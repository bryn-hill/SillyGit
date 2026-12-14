import { describe, expect, it } from 'vitest'
import { buildPrReviewPrompt } from './prReview'

describe('buildPrReviewPrompt', () => {
  it('gives the labelled diff, the description and file context, and asks for JSON comments', () => {
    const prompt = buildPrReviewPrompt(
      {
        title: 'Add login',
        body: 'Adds the login page',
        headSha: 'abc',
        files: [
          { path: 'src/login.ts', status: 'modified', patch: '@@ -1 +1 @@\n-a\n+b' },
          { path: 'logo.png', status: 'added', patch: null }
        ]
      },
      [{ path: 'src/login.ts', content: 'b\n' }]
    )
    expect(prompt).toContain('Title: Add login')
    expect(prompt).toContain('Adds the login page')
    expect(prompt).toContain('=== src/login.ts (modified)\n@@ -1 +1 @@\nL1\t-a\nR1\t+b')
    expect(prompt).not.toContain('=== logo.png')
    expect(prompt).toContain('```src/login.ts\nb\n\n```')
    expect(prompt).toContain('"comments"')
  })
})
