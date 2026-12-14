import type { LaunchpadBucketId, LaunchpadPullRequest } from './types'

// Priority order a PR is sorted into exactly one of, modeled on GitKraken's
// Launchpad bucket hierarchy (readyToMerge shown first, catch-alls last).
export const LAUNCHPAD_BUCKET_ORDER: LaunchpadBucketId[] = [
  'readyToMerge',
  'needsMyReview',
  'changesRequested',
  'failingCI',
  'conflicts',
  'unassignedReviewers',
  'reviewerCommented',
  'waitingForReview',
  'draft',
  'other'
]

/** GitHub search for open pull requests that are neither the user's nor waiting on their review: Launchpad's "Other" group. */
export const OTHERS_SEARCH = '-author:@me -review-requested:@me'

export const LAUNCHPAD_BUCKET_LABELS: Record<LaunchpadBucketId, string> = {
  readyToMerge: 'Ready to merge',
  needsMyReview: 'Needs my review',
  changesRequested: 'Changes requested',
  failingCI: 'Failing CI',
  conflicts: 'Has conflicts',
  unassignedReviewers: 'No reviewers assigned',
  reviewerCommented: 'Reviewer commented',
  waitingForReview: 'Waiting for review',
  draft: 'Draft',
  other: 'Other open pull requests'
}

export const LAUNCHPAD_BUCKET_COLOR_VAR: Record<LaunchpadBucketId, string> = {
  readyToMerge: '--green',
  needsMyReview: '--orange',
  changesRequested: '--orange',
  failingCI: '--red',
  conflicts: '--red',
  unassignedReviewers: '--red',
  reviewerCommented: '--cyan',
  waitingForReview: '--text-dim',
  draft: '--text-dim',
  other: '--text-dim'
}

/** One titled list of pull requests in Launchpad: a bucket, or the selected repo group's. */
export interface LaunchpadSection {
  id: LaunchpadBucketId | 'group'
  label: string
  /** A theme colour token, e.g. --green. */
  colorVar: string
  items: LaunchpadPullRequest[]
}

/**
 * Launchpad's sections in order: the buckets that need the user, then, when a
 * repo group is picked, everyone else's open pull requests in that group's
 * repos, then the rest under Other. Empty sections are left out.
 */
export function launchpadSections(
  prs: LaunchpadPullRequest[],
  group: { name: string; repos: string[]; colorVar: string } | null
): LaunchpadSection[] {
  const inGroup = (pr: LaunchpadPullRequest): boolean => !!group && group.repos.includes(pr.repoPath)
  const sections: LaunchpadSection[] = []
  for (const bucket of LAUNCHPAD_BUCKET_ORDER) {
    if (bucket === 'other' && group) {
      sections.push({
        id: 'group',
        label: `Open pull requests in ${group.name}`,
        colorVar: group.colorVar,
        items: prs.filter((pr) => pr.bucket === 'other' && inGroup(pr))
      })
    }
    sections.push({
      id: bucket,
      label: LAUNCHPAD_BUCKET_LABELS[bucket],
      colorVar: LAUNCHPAD_BUCKET_COLOR_VAR[bucket],
      items: prs.filter((pr) => pr.bucket === bucket && !(bucket === 'other' && inGroup(pr)))
    })
  }
  return sections.filter((s) => s.items.length > 0)
}
