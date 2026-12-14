import { useState, type JSX } from 'react'
import { groupOf, type RepoGroup } from '../../../shared/repoOverview'
import { repoDisplayName } from '../lib/repoName'
import Select from './Select'

/** What to do with the ticked repos. */
export interface AddReposChoice {
  repos: string[]
  /** The group to put them in (made if it's new), or null for none. */
  group: string | null
  openAsTabs: boolean
}

interface Props {
  /** The repos found in the folders picked so far. */
  found: string[]
  /** Repos SillyGit already knows (open, in the workspace or a group): shown, but not ticked. */
  known: string[]
  groups: RepoGroup[]
  /** The group the tab bar is showing, which new repos go into by default. */
  activeGroup: string | null
  /** Picks more folders and resolves to the repos in them. */
  onPickMore: () => Promise<string[]>
  /** Adds the repos; resolves to the error, if any. */
  onAdd: (choice: AddReposChoice) => Promise<string | null>
  onClose: () => void
}

const NEW_GROUP = '\0new'

const plural = (n: number): string => `${n} ${n === 1 ? 'repository' : 'repositories'}`

/**
 * Adds many repos at once: every git repo in the folders picked (or inside
 * them, two levels down), each with a tick box, into a group if wanted, and
 * optionally opened as tabs.
 */
export default function AddReposDialog({
  found: initialFound,
  known,
  groups,
  activeGroup,
  onPickMore,
  onAdd,
  onClose
}: Props): JSX.Element {
  const [found, setFound] = useState(initialFound)
  const [checked, setChecked] = useState(() => new Set(initialFound.filter((r) => !known.includes(r))))
  const [group, setGroup] = useState(activeGroup ?? '')
  const [newName, setNewName] = useState('')
  const [openAsTabs, setOpenAsTabs] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const picked = found.filter((r) => checked.has(r))
  const allOn = found.length > 0 && picked.length === found.length

  const toggle = (repo: string): void =>
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(repo)) next.delete(repo)
      else next.add(repo)
      return next
    })

  const pickMore = async (): Promise<void> => {
    const more = (await onPickMore()).filter((r) => !found.includes(r))
    if (more.length === 0) return
    setFound([...found, ...more].sort((a, b) => a.localeCompare(b)))
    setChecked((prev) => new Set([...prev, ...more.filter((r) => !known.includes(r))]))
  }

  const add = async (): Promise<void> => {
    let target: string | null = group || null
    if (group === NEW_GROUP) {
      const name = newName.trim()
      if (!name) return setError('Give the new group a name.')
      if (groups.some((g) => g.name.toLowerCase() === name.toLowerCase()))
        return setError(`There's already a group called "${name}".`)
      target = name
    }
    setBusy(true)
    const failed = await onAdd({ repos: picked, group: target, openAsTabs })
    setBusy(false)
    if (failed) setError(failed)
    else onClose()
  }

  const note = (repo: string): string | null => {
    const inGroup = groupOf(groups, repo)?.name
    if (inGroup) return `in ${inGroup}`
    return known.includes(repo) ? 'already added' : null
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal add-repos-modal"
        role="dialog"
        aria-label="Add repositories"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <div className="modal-header">
          <span>
            Add repositories
            <div className="cleanup-subtitle">
              {found.length === 0 ? 'No git repositories in those folders.' : `Found ${plural(found.length)}.`}
            </div>
          </span>
          <button className="icon-button" onClick={onClose} title="Close">
            ✕
          </button>
        </div>
        <div className="modal-body add-repos-body">
          {found.length > 0 && (
            <div className="cleanup-group-header">
              {picked.length} of {found.length} ticked
              <button
                className="link-button cleanup-group-toggle"
                onClick={() => setChecked(allOn ? new Set() : new Set(found))}
              >
                {allOn ? 'Select none' : 'Select all'}
              </button>
            </div>
          )}
          {found.map((repo) => (
            <label key={repo} className="cleanup-row add-repos-row" data-testid="add-repos-row">
              <input type="checkbox" checked={checked.has(repo)} onChange={() => toggle(repo)} />
              <span className="cleanup-row-name">{repoDisplayName(repo)}</span>
              <span className="add-repos-path" title={repo}>
                {repo}
              </span>
              {note(repo) && <span className="cleanup-row-why">{note(repo)}</span>}
            </label>
          ))}
        </div>
        <div className="add-repos-options">
          <label className="add-repos-option">
            Group
            <Select
              value={group}
              options={[
                { value: '', label: 'No group' },
                ...groups.map((g) => ({ value: g.name, label: g.name })),
                { value: NEW_GROUP, label: 'New group…' }
              ]}
              onChange={(value) => {
                setGroup(value)
                setError(null)
              }}
              aria-label="Group for the new repositories"
            />
          </label>
          {group === NEW_GROUP && (
            <input
              autoFocus
              value={newName}
              placeholder="Group name, e.g. Work"
              aria-label="New group name"
              onChange={(e) => {
                setNewName(e.target.value)
                setError(null)
              }}
            />
          )}
          <label className="add-repos-option">
            <input type="checkbox" checked={openAsTabs} onChange={(e) => setOpenAsTabs(e.target.checked)} />
            Open them as tabs
          </label>
        </div>
        {error && (
          <div className="modal-error add-repos-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-footer">
          <button className="subtle add-repos-more" onClick={() => void pickMore()}>
            Choose more folders…
          </button>
          <button className="subtle" onClick={onClose}>
            Cancel
          </button>
          <button disabled={picked.length === 0 || busy} onClick={() => void add()}>
            Add {plural(picked.length)}
          </button>
        </div>
      </div>
    </div>
  )
}
