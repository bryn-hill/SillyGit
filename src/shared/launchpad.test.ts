import { describe, expect, it } from 'vitest'
import { launchpadSections } from './launchpad'
import type { LaunchpadBucketId, LaunchpadPullRequest } from './types'

const pr = (number: number, bucket: LaunchpadBucketId, repoPath: string): LaunchpadPullRequest => ({
  number,
  title: `PR ${number}`,
  url: '',
  author: 'grace',
  isMine: false,
  isDraft: false,
  headRefName: 'feature',
  baseRefName: 'main',
  updatedAt: '',
  additions: 0,
  deletions: 0,
  bucket,
  repoPath,
  repoName: repoPath.slice(1)
})

describe('launchpadSections', () => {
  const prs = [pr(1, 'other', '/web'), pr(2, 'needsMyReview', '/web'), pr(3, 'other', '/api'), pr(4, 'readyToMerge', '/api')]

  it('groups by bucket in priority order without a repo group', () => {
    expect(launchpadSections(prs, null).map((s) => [s.id, s.items.map((p) => p.number)])).toEqual([
      ['readyToMerge', [4]],
      ['needsMyReview', [2]],
      ['other', [1, 3]]
    ])
  })

  it('puts others’ pull requests in the picked group’s repos in their own section before Other', () => {
    const sections = launchpadSections(prs, { name: 'Work', repos: ['/web'], colorVar: '--pink' })
    expect(sections.map((s) => [s.id, s.label, s.items.map((p) => p.number)])).toEqual([
      ['readyToMerge', 'Ready to merge', [4]],
      ['needsMyReview', 'Needs my review', [2]],
      ['group', 'Open pull requests in Work', [1]],
      ['other', 'Other open pull requests', [3]]
    ])
    expect(sections[2].colorVar).toBe('--pink')
  })

  it('leaves out a group section with nothing in it', () => {
    expect(launchpadSections(prs, { name: 'Empty', repos: ['/none'], colorVar: '--red' }).map((s) => s.id)).not.toContain('group')
  })
})
