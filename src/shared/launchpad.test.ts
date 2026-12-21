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

  it('shows only pull requests in the picked group’s repos, with others’ titled after the group', () => {
    const sections = launchpadSections(prs, { name: 'Work', repos: ['/web'], colorVar: '--pink' })
    expect(sections.map((s) => [s.id, s.label, s.items.map((p) => p.number)])).toEqual([
      ['needsMyReview', 'Needs my review', [2]],
      ['group', 'Open pull requests in Work', [1]]
    ])
    expect(sections[1].colorVar).toBe('--pink')
  })

  it('keeps every bucket for a group spanning several repos', () => {
    const sections = launchpadSections(prs, { name: 'All', repos: ['/web', '/api'], colorVar: '--pink' })
    expect(sections.map((s) => [s.id, s.items.map((p) => p.number)])).toEqual([
      ['readyToMerge', [4]],
      ['needsMyReview', [2]],
      ['group', [1, 3]]
    ])
  })

  it('shows nothing for a group whose repos have no open pull requests', () => {
    expect(launchpadSections(prs, { name: 'Empty', repos: ['/none'], colorVar: '--red' })).toEqual([])
  })
})
