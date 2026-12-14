import { useEffect, useEffectEvent, useRef, useState, type JSX, type KeyboardEvent } from 'react'
import {
  checksSummary,
  reviewEventLabel,
  reviewEventsFor,
  reviewProblem,
  viewerVerdict,
  type DraftReviewComment,
  type PrCheck,
  type PrReviewThread,
  type PullRequestDetail,
  type ReviewEvent
} from '../../../shared/prReview'
import { stepRow } from '../lib/fileListNav'
import { timeAgo } from '../lib/timeAgo'
import Avatar from './Avatar'
import FileDiff, { type Composer } from './prReview/FileDiff'
import { Body, CommentBox, CommentView, SuggestionView } from './prReview/comments'
import type { PrAiReview, PrAiSuggestion } from '../../../shared/prAiReview'
import RichText from './RichText'

interface Props {
  repoPath: string
  number: number
  /** Shown while the pull request loads. */
  title: string
  /** Checks the pull request out as a local branch; resolves when that's done or has failed. */
  onCheckout: () => Promise<void>
  onBack: () => void
}

type Tab = 'conversation' | 'files'

// Unsent line comments and the review summary outlive leaving the screen (until the app quits).
const draftsByPr = new Map<string, { comments: DraftReviewComment[]; body: string; ai: PrAiReview | null }>()

const VERDICT_ICON: Record<ReviewEvent, string> = { COMMENT: '', APPROVE: '✓', REQUEST_CHANGES: '✎', REJECT: '✕' }

function checkIcon(state: PrCheck['state']): string {
  switch (state) {
    case 'success':
      return '✓'
    case 'failure':
      return '✕'
    case 'pending':
      return '●'
    default:
      return '–'
  }
}

const REVIEW_STATE_TEXT: Record<string, string> = {
  APPROVED: 'approved',
  CHANGES_REQUESTED: 'requested changes',
  COMMENTED: 'reviewed',
  DISMISSED: 'reviewed (dismissed)'
}

export default function PullRequestReview({ repoPath, number, title, onCheckout, onBack }: Props): JSX.Element {
  const key = `${repoPath}#${number}`
  const saved = draftsByPr.get(key)
  const [detail, setDetail] = useState<PullRequestDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('conversation')
  const [checkingOut, setCheckingOut] = useState(false)
  const [filePath, setFilePath] = useState<string | null>(null)
  const [composer, setComposer] = useState<Composer | null>(null)
  const [drafts, setDrafts] = useState<DraftReviewComment[]>(saved?.comments ?? [])
  const [reviewBody, setReviewBody] = useState(saved?.body ?? '')
  // The AI review's suggestions still waiting for Accept or Dismiss.
  const [aiReview, setAiReview] = useState<PrAiReview | null>(saved?.ai ?? null)
  const [aiRunning, setAiRunning] = useState(false)
  // You can only comment on your own pull request.
  const isOwn = !!detail && detail.author === detail.viewer
  const [submitting, setSubmitting] = useState<ReviewEvent | null>(null)
  const [hint, setHint] = useState<string | null>(null)
  const summaryRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    draftsByPr.set(key, { comments: drafts, body: reviewBody, ai: aiReview })
  }, [key, drafts, reviewBody, aiReview])

  const showDetail = (res: Awaited<ReturnType<typeof window.api.prGetDetail>>): void => {
    setLoading(false)
    if (res.ok) {
      setDetail(res.data)
      setError(null)
    } else setError(res.error)
  }
  const showFirstDetail = useEffectEvent(showDetail)

  const load = async (): Promise<void> => {
    setLoading(true)
    showDetail(await window.api.prGetDetail(repoPath, number))
  }

  // Launchpad keys this view by pull request, so this loads once; Refresh and actions reload.
  useEffect(() => {
    let cancelled = false
    window.api.prGetDetail(repoPath, number).then((res) => !cancelled && showFirstDetail(res))
    return () => {
      cancelled = true
    }
  }, [repoPath, number])

  const files = detail?.files ?? []
  const currentFile = files.find((f) => f.path === filePath) ?? files[0]
  const unresolved = detail?.threads.filter((t) => !t.isResolved).length ?? 0

  /** Runs a write to GitHub, then reloads so the screen shows what GitHub now has. */
  const act = async (run: () => ReturnType<typeof window.api.prAddComment>, done?: string): Promise<boolean> => {
    setActionError(null)
    const res = await run()
    if (!res.ok) {
      setActionError(res.error)
      return false
    }
    if (done) setNotice(done)
    await load()
    return true
  }

  const onReply = (thread: PrReviewThread, body: string): Promise<boolean> =>
    act(() => window.api.prReplyToThread(repoPath, thread.id, body))
  const onResolve = (thread: PrReviewThread, resolved: boolean): void =>
    void act(() => window.api.prSetThreadResolved(repoPath, thread.id, resolved))

  const startComment = (anchor: Composer, extend: boolean): void => {
    if (extend && composer && composer.path === anchor.path && composer.side === anchor.side) {
      const lines = [composer.startLine ?? composer.line, composer.line, anchor.line]
      setComposer({ ...anchor, line: Math.max(...lines), startLine: Math.min(...lines) })
    } else setComposer(anchor)
  }

  const addDraft = (body: string): void => {
    if (!composer) return
    setDrafts((d) => [...d, { id: `draft-${Date.now()}-${d.length}`, ...composer, body }])
    setComposer(null)
    setHint(null)
  }

  const provider = detail?.provider
  const verdicts = isOwn ? (['COMMENT'] as ReviewEvent[]) : reviewEventsFor(provider)
  const myVerdict = detail ? viewerVerdict(detail) : null

  /** Sends the summary and every drafted line comment with the verdict on the button pressed. */
  const submitReview = async (event: ReviewEvent): Promise<void> => {
    if (!detail || submitting) return
    const problem = reviewProblem({ event, body: reviewBody, comments: drafts }, isOwn, provider)
    setHint(problem)
    if (problem) {
      summaryRef.current?.focus()
      return
    }
    setSubmitting(event)
    const ok = await act(
      () => window.api.prSubmitReview(repoPath, number, { headSha: detail.headSha, event, body: reviewBody, comments: drafts }),
      `Review sent: ${reviewEventLabel(event, provider)}${drafts.length ? ` with ${drafts.length} line comment${drafts.length > 1 ? 's' : ''}` : ''}.`
    )
    setSubmitting(null)
    if (ok) {
      setDrafts([])
      setReviewBody('')
    }
  }

  /** Up and Down move through the changed files; the paging keys scroll the open diff. */
  const onFileListKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (e.shiftKey) return
      e.preventDefault()
      const next = stepRow(currentFile ? files.indexOf(currentFile) : -1, files.length, e.key)
      if (next === null) return
      setFilePath(files[next].path)
      setComposer(null)
      e.currentTarget.querySelectorAll<HTMLElement>('[role="option"]')[next]?.scrollIntoView({ block: 'nearest' })
      return
    }
    const diff = document.querySelector<HTMLElement>('.pr-file-pane .diff-body')
    if (!diff) return
    const page = diff.clientHeight * 0.9
    const by: Record<string, number | 'top' | 'bottom'> = {
      PageDown: page,
      PageUp: -page,
      ' ': e.shiftKey ? -page : page,
      Home: 'top',
      End: 'bottom'
    }
    const move = by[e.key]
    if (move === undefined) return
    e.preventDefault()
    if (move === 'top' || move === 'bottom') diff.scrollTo({ top: move === 'top' ? 0 : diff.scrollHeight })
    else diff.scrollBy({ top: move })
  }

  const suggestions = aiReview?.suggestions ?? []
  const lineSuggestions = suggestions.filter((x) => x.path)
  const generalSuggestions = suggestions.filter((x) => !x.path)

  /** Asks Claude for suggested comments; they stay here until accepted or dismissed. */
  const runAiReview = async (): Promise<void> => {
    if (!detail || aiRunning) return
    setAiRunning(true)
    setActionError(null)
    const res = await window.api.aiReviewPullRequest(repoPath, {
      title: detail.title,
      body: detail.body,
      headSha: detail.headSha,
      files: detail.files.map((f) => ({ path: f.path, status: f.status, patch: f.patch }))
    })
    setAiRunning(false)
    if (!res.ok) {
      setActionError(`AI review failed: ${res.error}`)
      return
    }
    setAiReview(res.data)
    const onLines = res.data.suggestions.filter((x) => x.path).length
    setNotice(
      res.data.suggestions.length
        ? `AI review suggested ${res.data.suggestions.length} comment${res.data.suggestions.length > 1 ? 's' : ''}${onLines ? `, ${onLines} on lines in Files changed` : ''}. Nothing is sent until you accept them and send your review.`
        : 'AI review found nothing to comment on.'
    )
  }

  const dropSuggestion = (id: string): void =>
    setAiReview((r) => (r ? { ...r, suggestions: r.suggestions.filter((x) => x.id !== id) } : r))

  /** A line suggestion becomes a pending draft, sent with the review like any other. */
  const acceptSuggestion = (x: PrAiSuggestion, body: string): void => {
    if (x.path && x.line != null && x.side) {
      const { path, line, side } = x
      setDrafts((d) => [...d, { id: `draft-${Date.now()}-${d.length}`, path, line, side, body }])
    } else setReviewBody((b) => (b.trim() ? `${b.trimEnd()}\n\n${body}` : body))
    setHint(null)
    dropSuggestion(x.id)
  }

  const acceptAllLineSuggestions = (): void => {
    setDrafts((d) => [
      ...d,
      ...lineSuggestions.map((x, i) => ({ id: `draft-${Date.now()}-${d.length + i}`, path: x.path!, line: x.line!, side: x.side!, body: x.body }))
    ])
    setHint(null)
    setAiReview((r) => (r ? { ...r, suggestions: r.suggestions.filter((x) => !x.path) } : r))
  }

  const commentCount = (path: string): number =>
    (detail?.threads.filter((t) => t.path === path).length ?? 0) + drafts.filter((d) => d.path === path).length

  const timeline = detail
    ? [
        ...detail.reviews
          .filter((r) => r.body.trim() || r.state !== 'COMMENTED')
          .map((r) => ({ kind: 'review' as const, at: r.submittedAt, review: r })),
        ...detail.comments.map((c) => ({ kind: 'comment' as const, at: c.createdAt, comment: c }))
      ].sort((a, b) => a.at.localeCompare(b.at))
    : []

  const checks = detail ? checksSummary(detail.checks) : null

  return (
    <div className="launchpad pr-review" data-testid="pr-review">
      <div className="launchpad-header">
        <button className="icon-button" onClick={onBack} title="Back to Launchpad" aria-label="Back to Launchpad">
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
            <path d="M10 3.5 5.5 8l4.5 4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="launchpad-title pr-review-title">
          <span className="pr-review-title-text">
            {detail?.title ?? title} <span className="pr-number">#{number}</span>
          </span>
          {detail && (
            <span className="launchpad-subtitle">
              {detail.author} wants to merge {detail.headRefName} into {detail.baseRefName} ·{' '}
              <span className="launchpad-stat-add">+{detail.additions}</span>{' '}
              <span className="launchpad-stat-del">-{detail.deletions}</span>
            </span>
          )}
        </div>
        {myVerdict && (
          <span className={`pr-my-verdict pr-my-verdict-${myVerdict.toLowerCase()}`} data-testid="pr-my-verdict">
            {myVerdict === 'APPROVED' ? '✓ You approved' : provider === 'azure' ? '✕ You voted against' : '✎ You requested changes'}
          </span>
        )}
        {detail?.state === 'OPEN' && !isOwn && myVerdict !== 'APPROVED' && (
          <button
            className="pr-verdict pr-verdict-approve pr-header-approve"
            disabled={!!submitting}
            onClick={() => void submitReview('APPROVE')}
            title={drafts.length || reviewBody.trim() ? 'Approve, sending your summary and line comments with it' : 'Approve this pull request'}
          >
            {submitting === 'APPROVE' ? 'Approving…' : '✓ Approve'}
          </button>
        )}
        {detail && (
          <span className={`pr-state pr-state-${detail.isDraft ? 'draft' : detail.state.toLowerCase()}`}>
            {detail.isDraft ? 'Draft' : detail.state.charAt(0) + detail.state.slice(1).toLowerCase()}
          </span>
        )}
        <button
          className="subtle pr-ai-button"
          disabled={!detail || aiRunning}
          onClick={() => void runAiReview()}
          title="Claude reads the changes and suggests line comments for you to accept, edit or dismiss. Nothing is posted until you send your review."
        >
          {aiRunning ? '✨ Reviewing…' : aiReview ? '✨ AI review again' : '✨ AI review'}
        </button>
        <button
          className="subtle"
          disabled={checkingOut}
          onClick={async () => {
            setCheckingOut(true)
            await onCheckout()
            setCheckingOut(false)
          }}
          title={detail ? `Check out ${detail.headRefName} as a local branch` : 'Check out as a local branch'}
        >
          {checkingOut ? 'Checking out…' : 'Check out'}
        </button>
        <button className="subtle" onClick={() => detail && window.api.openExternal(detail.url)} disabled={!detail}>
          Open on {detail?.provider === 'azure' ? 'Azure DevOps' : 'GitHub'}
        </button>
        <button className="subtle" onClick={() => void load()} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {error && !detail && (
        <div className="launchpad-body">
          <div className="launchpad-notice">
            <p>Couldn't load pull request #{number}.</p>
            <p className="launchpad-notice-hint">{error}</p>
          </div>
        </div>
      )}
      {!detail && !error && (
        <div className="launchpad-body">
          <div className="launchpad-notice">Loading…</div>
        </div>
      )}

      {detail && (
        <>
          <div className="pr-tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'conversation'} className={tab === 'conversation' ? 'active' : ''} onClick={() => setTab('conversation')}>
              Conversation
            </button>
            <button role="tab" aria-selected={tab === 'files'} className={tab === 'files' ? 'active' : ''} onClick={() => setTab('files')}>
              Files changed <span className="launchpad-bucket-count">{files.length}</span>
            </button>
            {unresolved > 0 && <span className="pr-tabs-note">{unresolved} unresolved conversation{unresolved > 1 ? 's' : ''}</span>}
          </div>

          {(actionError || notice) && (
            <div className={`pr-banner ${actionError ? 'error' : ''}`} role="status">
              <span>{actionError ?? notice}</span>
              <button className="link-button" onClick={() => (setActionError(null), setNotice(null))}>
                Dismiss
              </button>
            </div>
          )}

          {tab === 'conversation' ? (
            <div className="launchpad-body pr-conversation">
              <div className="pr-card" data-testid="pr-description">
                <CommentView author={detail.author} createdAt={detail.createdAt} body={''} />
                <Body text={detail.body} html={detail.bodyHtml} />
              </div>

              {aiReview && (
                <div className="pr-card pr-ai-card" data-testid="pr-ai-review">
                  <div className="pr-comment-head">
                    <span className="pr-tag pr-tag-ai">✨ AI review</span>
                    {aiReview.summary && <span className="pr-ai-summary">{aiReview.summary}</span>}
                    <span className="pr-thread-spacer" />
                    <button className="link-button" onClick={() => setAiReview(null)}>
                      Dismiss all
                    </button>
                  </div>
                  {lineSuggestions.length > 0 && (
                    <div className="pr-ai-lines">
                      <button className="link-button" onClick={() => setTab('files')}>
                        {lineSuggestions.length} suggested line comment{lineSuggestions.length > 1 ? 's' : ''} in Files changed
                      </button>
                      <button className="pr-verdict pr-suggestion-accept" onClick={acceptAllLineSuggestions}>
                        Accept all {lineSuggestions.length}
                      </button>
                    </div>
                  )}
                  {generalSuggestions.map((x) => (
                    <SuggestionView
                      key={x.id}
                      suggestion={x}
                      acceptLabel="Add to summary"
                      onAccept={(body) => acceptSuggestion(x, body)}
                      onDismiss={() => dropSuggestion(x.id)}
                    />
                  ))}
                  {suggestions.length === 0 && <div className="pr-body-empty">No suggestions left.</div>}
                </div>
              )}

              <div className="pr-card" data-testid="pr-checks">
                <div className={`pr-checks-summary pr-check-${checks!.state}`}>
                  {checkIcon(checks!.state)} {checks!.text}
                </div>
                {detail.checks.map((c) => (
                  <div key={c.name} className={`pr-check pr-check-${c.state}`}>
                    <span className="pr-check-icon">{checkIcon(c.state)}</span>
                    <span className="pr-check-name">{c.name}</span>
                    {c.description && <span className="pr-check-desc">{c.description}</span>}
                    {c.url?.startsWith('https://') && (
                      <button className="link-button" onClick={() => window.api.openExternal(c.url!)}>
                        Details
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {timeline.map((item) =>
                item.kind === 'review' ? (
                  <div key={item.review.id} className={`pr-card pr-review-event pr-review-${item.review.state.toLowerCase()}`}>
                    <div className="pr-comment-head">
                      <Avatar name={item.review.author} size={18} />
                      <span className="pr-comment-author">{item.review.author}</span>
                      <span>{REVIEW_STATE_TEXT[item.review.state] ?? 'reviewed'}</span>
                      <span className="pr-comment-time">{item.review.submittedAt ? timeAgo(item.review.submittedAt) : ''}</span>
                    </div>
                    {item.review.body.trim() && (
                      <RichText className="pr-body-text" markdown={item.review.body} html={item.review.bodyHtml} />
                    )}
                  </div>
                ) : (
                  <div key={item.comment.id} className="pr-card">
                    <CommentView {...item.comment} />
                  </div>
                )
              )}

              {detail.threads.length > 0 && (
                <div className="pr-card">
                  <button className="link-button" onClick={() => setTab('files')}>
                    {detail.threads.length} line conversation{detail.threads.length > 1 ? 's' : ''} ({unresolved} unresolved) in
                    Files changed
                  </button>
                </div>
              )}

              <div className="pr-card">
                <CommentBox
                  placeholder="Add a comment to the conversation"
                  submitLabel="Comment"
                  onSubmit={(body) => act(() => window.api.prAddComment(repoPath, number, body), 'Comment added.')}
                />
              </div>
            </div>
          ) : (
            <div className="pr-files">
              <div
                className="pr-file-list"
                role="listbox"
                aria-label="Changed files"
                aria-activedescendant={currentFile ? `pr-file-${files.indexOf(currentFile)}` : undefined}
                tabIndex={0}
                onKeyDown={onFileListKey}
              >
                {files.map((f, i) => {
                  const count = commentCount(f.path)
                  const suggested = lineSuggestions.filter((x) => x.path === f.path).length
                  return (
                    <div
                      key={f.path}
                      id={`pr-file-${i}`}
                      role="option"
                      aria-selected={f === currentFile}
                      className={`pr-file-item ${f === currentFile ? 'active' : ''}`}
                      title={f.path}
                      onClick={(e) => {
                        setFilePath(f.path)
                        setComposer(null)
                        // Keep the keys working on the list after a click.
                        ;(e.currentTarget.parentElement as HTMLElement).focus()
                      }}
                    >
                      <span className={`pr-file-status pr-file-${f.status}`}>{f.status.charAt(0).toUpperCase()}</span>
                      <span className="pr-file-name">{f.path}</span>
                      {suggested > 0 && (
                        <span className="pr-file-comments pr-file-suggested" title={`${suggested} AI suggestion${suggested > 1 ? 's' : ''}`}>
                          ✨{suggested}
                        </span>
                      )}
                      {count > 0 && <span className="pr-file-comments">{count}</span>}
                    </div>
                  )
                })}
              </div>
              <div className="pr-file-pane">
                {currentFile ? (
                  <FileDiff
                    repoPath={repoPath}
                    headSha={detail.headSha}
                    file={currentFile}
                    threads={detail.threads}
                    drafts={drafts}
                    suggestions={lineSuggestions}
                    onAcceptSuggestion={acceptSuggestion}
                    onDismissSuggestion={(x) => dropSuggestion(x.id)}
                    composer={composer}
                    onStartComment={startComment}
                    onAddDraft={addDraft}
                    onCancelComment={() => setComposer(null)}
                    onEditDraft={(id, body) => setDrafts((d) => d.map((x) => (x.id === id ? { ...x, body } : x)))}
                    onDeleteDraft={(id) => setDrafts((d) => d.filter((x) => x.id !== id))}
                    onReply={onReply}
                    onResolve={onResolve}
                  />
                ) : (
                  <div className="diff-empty">No files changed.</div>
                )}
              </div>
            </div>
          )}

          {detail.state === 'OPEN' && (
            <div className="pr-review-bar" data-testid="pr-review-bar">
              <textarea
                ref={summaryRef}
                value={reviewBody}
                rows={2}
                placeholder="Review summary (optional)"
                aria-label="Review summary"
                onChange={(e) => (setReviewBody(e.target.value), setHint(null))}
              />
              <div className="pr-review-bar-actions">
                <span className={`pr-review-bar-hint ${hint ? 'problem' : ''}`}>
                  {hint ??
                    (isOwn
                      ? "It's your pull request, so you can comment but not approve it."
                      : drafts.length
                        ? `${drafts.length} line comment${drafts.length > 1 ? 's' : ''} will be sent with your review.`
                        : '')}
                </span>
                {verdicts.map((ev) => (
                  <button
                    key={ev}
                    className={`pr-verdict pr-verdict-${ev.toLowerCase()}`}
                    disabled={!!submitting}
                    onClick={() => void submitReview(ev)}
                  >
                    {submitting === ev
                      ? 'Sending…'
                      : `${VERDICT_ICON[ev] ? `${VERDICT_ICON[ev]} ` : ''}${reviewEventLabel(ev, provider)}${
                          ev === 'COMMENT' && drafts.length ? ` (${drafts.length})` : ''
                        }`}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
