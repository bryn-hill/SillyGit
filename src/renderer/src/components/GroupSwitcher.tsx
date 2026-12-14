import { useEffect, useState, type JSX } from 'react'
import { createPortal } from 'react-dom'
import { groupColor, groupOf, type RepoGroup } from '../../../shared/repoOverview'
import { GROUP_MOD } from '../lib/shortcuts'

interface Props {
  groups: RepoGroup[]
  /** The picked group, or null for all repos. */
  activeGroup: string | null
  /** Every open tab, to count each group's. */
  allTabs: string[]
  onSwitch: (name: string | null) => void
  /** Adds a group and switches to it; resolves to the error, if any. */
  onCreate: (name: string) => Promise<string | null>
  /** Opens the Repositories page, where groups are edited. */
  onEdit: () => void
  /** Picks folders and offers the repos in them to add, many at once. */
  onAddRepos: () => void
}

function Caret(): JSX.Element {
  return (
    <svg width="8" height="8" viewBox="0 0 10 10" aria-hidden>
      <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

const openCount = (n: number): string => `${n} open`

/**
 * The repo group pill at the start of the tab strip: names the group the
 * strip is showing (Work, Personal…) and opens a menu to switch group, make
 * one or edit them. Option+Cmd+1…9 and 0 do the same from the keyboard.
 */
export default function GroupSwitcher({ groups, activeGroup, allTabs, onSwitch, onCreate, onEdit, onAddRepos }: Props): JSX.Element {
  const [menuAt, setMenuAt] = useState<{ left: number; top: number } | null>(null)
  // The new group's name while it's being typed, and why the last try failed.
  const [naming, setNaming] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const index = groups.findIndex((g) => g.name === activeGroup)
  const active = index >= 0 ? groups[index] : null
  const color = active ? groupColor(active, index) : null
  const label = active?.name ?? 'All repos'
  const ungrouped = allTabs.filter((t) => !groupOf(groups, t)).length

  const close = (): void => {
    setMenuAt(null)
    setNaming(null)
    setError(null)
  }

  useEffect(() => {
    if (!menuAt) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setMenuAt(null)
        setNaming(null)
        setError(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuAt])

  const pick = (name: string | null): void => {
    close()
    onSwitch(name)
  }

  const create = async (): Promise<void> => {
    const failed = await onCreate(naming ?? '')
    if (failed) setError(failed)
    else close()
  }

  const row = (name: string | null, dot: string, count: number, shortcut: string): JSX.Element => {
    const checked = name === (active?.name ?? null)
    return (
      <button
        key={name ?? '\0all'}
        role="menuitemradio"
        aria-checked={checked}
        className="group-menu-item"
        onClick={() => pick(name)}
      >
        <span className="group-menu-check" aria-hidden>
          {checked ? '✓' : ''}
        </span>
        <span className="group-dot" style={{ background: dot }} />
        <span className="group-menu-name">{name ?? 'All repos'}</span>
        <span className="group-menu-count">{openCount(count)}</span>
        <kbd className="group-menu-key">{shortcut}</kbd>
      </button>
    )
  }

  return (
    <>
      <button
        className={`group-pill ${menuAt ? 'group-pill-open' : ''}`}
        data-tour="repo-groups"
        aria-haspopup="menu"
        aria-expanded={!!menuAt}
        aria-label={`Repo group: ${label}`}
        title={`Switch repo group (${GROUP_MOD}1…9, ${GROUP_MOD}0 for all repos)`}
        onClick={(e) => {
          if (menuAt) return close()
          const rect = e.currentTarget.getBoundingClientRect()
          setMenuAt({ left: rect.left, top: rect.bottom + 4 })
        }}
      >
        <span className="group-dot" style={{ background: color ? `var(--${color})` : 'var(--text-dim)' }} />
        <span className="group-pill-name">{label}</span>
        <Caret />
      </button>
      {/* In <body>, outside the title strip's window drag region, which on
          macOS would swallow clicks on anything hanging over it. */}
      {menuAt &&
        createPortal(
          <>
            <div className="context-menu-backdrop" onClick={close} />
            <div className="context-menu group-menu" role="menu" aria-label="Repo groups" style={menuAt}>
              {groups.length > 0 && <div className="group-menu-label">Groups</div>}
              {groups.map((g, i) =>
                row(
                  g.name,
                  `var(--${groupColor(g, i)})`,
                  allTabs.filter((t) => g.repos.includes(t)).length,
                  i < 9 ? `${GROUP_MOD}${i + 1}` : ''
                )
              )}
              {row(null, 'var(--text-dim)', allTabs.length, `${GROUP_MOD}0`)}
              <div className="context-menu-separator" />
              {naming === null ? (
                <button role="menuitem" className="group-menu-item group-menu-action" onClick={() => setNaming('')}>
                  {activeGroup === null && ungrouped > 0
                    ? `New group from ${ungrouped === 1 ? 'the ungrouped tab' : `${ungrouped} ungrouped tabs`}…`
                    : 'New group…'}
                </button>
              ) : (
                <form
                  className="group-menu-new"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void create()
                  }}
                >
                  <input
                    autoFocus
                    value={naming}
                    placeholder="Group name, e.g. Work"
                    aria-label="New group name"
                    onChange={(e) => {
                      setNaming(e.target.value)
                      setError(null)
                    }}
                  />
                  <button type="submit">Add</button>
                  {error && (
                    <div className="group-menu-error" role="alert">
                      {error}
                    </div>
                  )}
                </form>
              )}
              <button
                role="menuitem"
                className="group-menu-item group-menu-action"
                onClick={() => {
                  close()
                  onAddRepos()
                }}
              >
                {active ? `Add repositories to ${active.name}…` : 'Add repositories…'}
              </button>
              <button
                role="menuitem"
                className="group-menu-item group-menu-action"
                onClick={() => {
                  close()
                  onEdit()
                }}
              >
                Edit groups…
              </button>
            </div>
          </>,
          document.body
        )}
    </>
  )
}
