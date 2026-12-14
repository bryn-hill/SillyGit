import { describe, expect, it } from 'vitest'
import { labelPatch, parseAiReview } from './prAiReview'

const patch = '@@ -1,3 +1,4 @@\n import a\n-old()\n+next()\n+more()\n end'

describe('labelPatch', () => {
  it('labels new-file lines R and removed lines L, with their numbers', () => {
    const { text, anchors } = labelPatch(patch)
    expect(text.split('\n')).toEqual(['@@ -1,3 +1,4 @@', 'R1\t import a', 'L2\t-old()', 'R2\t+next()', 'R3\t+more()', 'R4\t end'])
    expect([...anchors].sort()).toEqual(['LEFT:2', 'RIGHT:1', 'RIGHT:2', 'RIGHT:3', 'RIGHT:4'])
  })
})

describe('parseAiReview', () => {
  const files = [{ path: 'src/a.ts', status: 'modified' as const, patch }]

  it('keeps comments on lines in the diff and turns the rest into general ones', () => {
    const text = `Here you go: ${JSON.stringify({
      summary: 'Mostly fine',
      comments: [
        { file: 'src/a.ts', line: 3, side: 'RIGHT', severity: 'high', comment: 'This throws on `null`.' },
        { file: 'src/a.ts', line: 'L2', side: 'LEFT', severity: 'low', comment: 'Was this used?' },
        { file: 'src/a.ts', line: 40, side: 'RIGHT', severity: 'bogus', comment: 'Off the diff' },
        { severity: 'medium', comment: 'Add tests' },
        { file: 'src/a.ts', line: 1, comment: '' }
      ]
    })}`
    const review = parseAiReview(text, files, 'x')
    expect(review.summary).toBe('Mostly fine')
    expect(review.suggestions).toEqual([
      { id: 'x-0', path: 'src/a.ts', line: 3, side: 'RIGHT', severity: 'high', body: 'This throws on `null`.' },
      { id: 'x-1', path: 'src/a.ts', line: 2, side: 'LEFT', severity: 'low', body: 'Was this used?' },
      { id: 'x-2', severity: 'info', body: '`src/a.ts`: Off the diff' },
      { id: 'x-3', severity: 'medium', body: 'Add tests' }
    ])
  })

  it('says so when the answer is not JSON', () => {
    expect(() => parseAiReview('no idea', files)).toThrow(/JSON/)
  })
})
