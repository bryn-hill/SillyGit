import { useEffect, useEffectEvent, useState } from 'react'
import { groupOf, moveRepoToGroup, tabsInGroup, type RepoGroup } from '../../../shared/repoOverview'
import type { SavedLayout, SavedSession } from '../../../shared/types'
import type { AddReposChoice } from '../components/AddReposDialog'
import { cycleTab, moveTab, openTab, tabAfterClosing, togglePinnedTab } from '../lib/tabs'
import type { GitRunner } from './useGitRunner'
import type { MainView } from './useMainView'
import type { Repo } from './useRepo'

/**
 * Repo tabs and the recent repos list: opening, cloning, switching, closing,
 * pinning and reordering them, and reopening the last session on launch.
 * `showRepo` puts a repo up in the main area.
 *
 * Also the repo groups (Work, Personal…): the tab strip shows the open tabs
 * of the picked group, or every tab when none is picked, and each group
 * remembers which of its tabs was last active.
 */
export function useTabs({
  repo,
  git,
  view,
  showRepo,
  restoreLayout,
  showError,
  setNotice
}: {
  repo: Repo
  git: GitRunner
  view: MainView
  showRepo: (path: string | null) => void
  restoreLayout: (layout: Partial<SavedLayout>) => void
  showError: (message: string | null) => void
  setNotice: (message: string | null) => void
}) {
  const { repoPath } = repo
  const [recentRepos, setRecentRepos] = useState<string[]>([])
  // Repos open as tabs, pinned ones first; repoPath is the active one.
  const [tabs, setTabs] = useState<string[]>([])
  const [pinnedTabs, setPinnedTabs] = useState<string[]>([])
  // Tabs are saved only once the previous session has been restored, so the
  // defaults never overwrite it.
  const [sessionRestored, setSessionRestored] = useState(false)
  const [cloneOpen, setCloneOpen] = useState(false)
  const [groups, setGroups] = useState<RepoGroup[]>([])
  // The group picked in the switcher (null: all repos), and each group's last active tab ('' for all repos).
  const [activeGroup, setActiveGroup] = useState<string | null>(null)
  const [groupTabs, setGroupTabs] = useState<Record<string, string>>({})
  // The Add repositories dialog: the repos found so far and the ones already known.
  const [adding, setAdding] = useState<{ found: string[]; known: string[] } | null>(null)
  // Bumped when repos are added in bulk, so the Repositories page reloads its list.
  const [reposAdded, setReposAdded] = useState(0)
  // A picked group that has since been deleted shows all repos.
  const group = activeGroup !== null && groups.some((g) => g.name === activeGroup) ? activeGroup : null
  const visibleTabs = tabsInGroup(tabs, groups, group)

  // Saved straight away (tabs change rarely) so a quick quit never loses one.
  useEffect(() => {
    if (sessionRestored)
      window.api.saveTabs({ openTabs: tabs, pinnedTabs, activeTab: repoPath, activeGroup: group, groupTabs })
  }, [sessionRestored, tabs, pinnedTabs, repoPath, group, groupTabs])

  // Reopen whatever was open when the app last quit.
  const restoreSession = useEffectEvent((session: SavedSession, savedGroups: RepoGroup[]) => {
    restoreLayout(session.layout)
    setRecentRepos(session.recentRepos)
    setTabs(session.openTabs)
    setPinnedTabs(session.pinnedTabs)
    setGroups(savedGroups)
    setActiveGroup(session.activeGroup)
    setGroupTabs(session.groupTabs)
    if (session.repoPath) showRepo(session.repoPath)
    if (session.missingRepo) {
      setNotice(`Couldn't reopen ${session.missingRepo}: the folder is gone or is no longer a git repository.`)
      window.api.forgetRecentRepo(session.missingRepo)
    }
    setSessionRestored(true)
  })
  useEffect(() => {
    void Promise.all([window.api.getSession(), window.api.getRepoGroups()]).then(([session, saved]) =>
      restoreSession(session, saved)
    )
  }, [])

  /**
   * Opens as tabs, at the end, those of `repos` that aren't open yet and are
   * still git repos. Resolves to the ones open now, in `repos` order.
   */
  const openAsTabs = async (repos: string[]): Promise<string[]> => {
    const missing = repos.filter((r) => !tabs.includes(r))
    const exists = await Promise.all(missing.map((r) => window.api.isGitRepo(r)))
    const adding = missing.filter((_, i) => exists[i])
    if (adding.length > 0) setTabs((current) => [...current, ...adding.filter((r) => !current.includes(r))])
    return repos.filter((r) => tabs.includes(r) || adding.includes(r))
  }

  /**
   * Saves the groups, returning the error if that fails. `renamed` carries a
   * renamed group's pick and remembered tab over to its new name. Repos added
   * to the group being shown open as tabs.
   */
  const saveGroups = async (next: RepoGroup[], renamed?: { from: string; to: string }): Promise<string | null> => {
    const before = groups.find((g) => g.name === group)?.repos ?? []
    const shownName = renamed && renamed.from === group ? renamed.to : group
    setGroups(next)
    if (renamed) {
      if (activeGroup === renamed.from) setActiveGroup(renamed.to)
      setGroupTabs(({ [renamed.from]: tab, ...rest }) => (tab ? { ...rest, [renamed.to]: tab } : rest))
    }
    const res = await window.api.setRepoGroups(next)
    if (!res.ok) return res.error
    setGroups(res.data)
    const added = (res.data.find((g) => g.name === shownName)?.repos ?? []).filter((r) => !before.includes(r))
    if (shownName !== null && added.length > 0) void openAsTabs(added)
    return null
  }

  /**
   * Keeps the strip on a group that holds `path`: a repo from another group
   * switches to that group, and one in no group joins `inGroup`.
   */
  const keepInGroup = (path: string, inGroup: string | null): void => {
    if (inGroup === null || groups.find((g) => g.name === inGroup)?.repos.includes(path)) return
    const owner = groupOf(groups, path)
    if (owner) setActiveGroup(owner.name)
    else void saveGroups(moveRepoToGroup(groups, path, inGroup))
  }

  /**
   * Shows `path`: its tab if it has one, otherwise a new tab, or, with
   * `replace`, the current tab now showing `path` (unless that tab is pinned).
   */
  const switchToRepo = async (path: string, replace = false, inGroup = group, keepHub = false): Promise<void> => {
    keepInGroup(path, inGroup)
    // The replaced tab's snapshot goes here, not in the updater below: updaters must be pure.
    const replacing = replace && !!repoPath && !pinnedTabs.includes(repoPath) && !tabs.includes(path)
    if (replacing) repo.forget(repoPath)
    setTabs((current) => openTab(current, path, repoPath, replacing))
    showRepo(path)
    if (!keepHub) view.setShowLaunchpad(false)
    showError(null)
    setNotice(null)
    const res = await window.api.recordOpenedRepo(path)
    if (res.ok) setRecentRepos(res.data)
  }

  /** Picks a folder and opens it, offering to make it a git repo first if it isn't one. */
  const openRepo = async (): Promise<void> => {
    const picked = await window.api.openRepoDialog()
    if (picked) await openFolder(picked)
  }

  /** Opens `path` in a tab, offering to make it a git repo first if it isn't one. */
  const openFolder = async (path: string): Promise<void> => {
    const isRepo = await window.api.isGitRepo(path)
    if (!isRepo) {
      const shouldInit = window.confirm(`"${path}" is not a git repository yet. Initialize one here?`)
      if (!shouldInit) return
      const initRes = await window.api.initRepo(path)
      if (!initRes.ok) {
        showError(initRes.error)
        return
      }
    }
    await switchToRepo(path)
  }

  /** Opens a recent repo, in place of the current tab when `replace` is set. */
  const openRecentRepo = async (path: string, replace = false, inGroup = group, keepHub = false): Promise<void> => {
    if (path === repoPath) {
      keepInGroup(path, inGroup)
      if (!keepHub) view.setShowLaunchpad(false)
      return
    }
    if (!(await window.api.isGitRepo(path))) {
      showError(`${path} is gone or is no longer a git repository, so it was removed from recent repositories.`)
      const res = await window.api.forgetRecentRepo(path)
      if (res.ok) setRecentRepos(res.data)
      if (tabs.includes(path)) closeTabs([path])
      return
    }
    await switchToRepo(path, replace, inGroup, keepHub)
  }

  /**
   * Shows the group `name` (null: all repos), opening every repo in it as a
   * tab, on the tab it last had active, else the current or first one. An
   * empty group opens the Repositories page so repos can be added to it.
   * Launchpad or the Repositories page stays showing if it was.
   */
  const switchGroup = async (name: string | null): Promise<void> => {
    const next = name !== null && groups.some((g) => g.name === name) ? name : null
    if (repoPath) setGroupTabs((current) => ({ ...current, [group ?? '']: repoPath }))
    setActiveGroup(next)
    const groupRepos = groups.find((g) => g.name === next)?.repos
    const shown = groupRepos ? await openAsTabs(groupRepos) : tabs
    const remembered = groupTabs[next ?? '']
    const target =
      remembered && shown.includes(remembered)
        ? remembered
        : repoPath && shown.includes(repoPath)
          ? repoPath
          : shown[0]
    // Launchpad or Repositories stays up, now for the new group, with its repo ready behind.
    const keepHub = view.showLaunchpad || view.showOverview
    if (target) await openRecentRepo(target, false, next, keepHub)
    else {
      showRepo(null)
      if (!keepHub) view.setShowOverview(true)
    }
  }

  /** The group for Option+Cmd+`n`: 1 to 9 pick a group in order, 0 all repos. */
  const switchGroupByNumber = (n: number): void => {
    if (n === 0) void switchGroup(null)
    else if (groups[n - 1]) void switchGroup(groups[n - 1].name)
  }

  /**
   * Adds a group called `name` and switches to it. Made from all repos, it
   * takes the open tabs that are in no group yet. Returns the error, if any.
   */
  const createGroup = async (name: string): Promise<string | null> => {
    const trimmed = name.trim()
    if (!trimmed) return 'Give the group a name.'
    if (groups.some((g) => g.name.toLowerCase() === trimmed.toLowerCase()))
      return `There's already a group called "${trimmed}".`
    const repos = group === null ? tabs.filter((t) => !groupOf(groups, t)) : []
    const error = await saveGroups([...groups, { name: trimmed, repos }])
    if (error) return error
    if (repoPath) setGroupTabs((current) => ({ ...current, [group ?? '']: repoPath, [trimmed]: repoPath }))
    setActiveGroup(trimmed)
    // null: this render's groups don't have the new one yet, and the repo is in it already.
    if (repoPath && !repos.includes(repoPath) && repos[0]) void openRecentRepo(repos[0], false, null)
    else if (repos.length === 0) {
      showRepo(null)
      view.setShowOverview(true)
    }
    return null
  }

  /** Asks for folders and resolves to the git repos in or under them. */
  const pickRepos = async (): Promise<string[]> => {
    const folders = await window.api.pickFolders()
    return folders.length > 0 ? window.api.findRepos(folders) : []
  }

  /** Picks folders (several at once, or one that holds many repos) and offers their repos to add. */
  const openAddRepos = async (): Promise<void> => {
    const folders = await window.api.pickFolders()
    if (folders.length === 0) return
    const [found, workspace] = await Promise.all([window.api.findRepos(folders), window.api.getWorkspaceRepos()])
    setAdding({ found, known: [...new Set([...tabs, ...workspace, ...groups.flatMap((g) => g.repos)])] })
  }

  /**
   * Adds repos to the Repositories page (and Launchpad), into `group` if one
   * is given (made if new), and opens them as tabs if asked. Returns the error, if any.
   */
  const addRepos = async ({ repos, group: into, openAsTabs }: AddReposChoice): Promise<string | null> => {
    const res = await window.api.addWorkspaceRepos(repos)
    if (!res.ok) return res.error
    if (into !== null) {
      let next = groups.some((g) => g.name === into) ? groups : [...groups, { name: into, repos: [] }]
      for (const r of repos) next = moveRepoToGroup(next, r, into)
      const error = await saveGroups(next)
      if (error) return error
    }
    setReposAdded((n) => n + 1)
    if (openAsTabs && repos.length > 0) {
      setTabs((current) => [...current, ...repos.filter((r) => !current.includes(r))])
      if (into !== null) setActiveGroup(into)
      // null: they're in the group already, which this render's groups may not show yet.
      void openRecentRepo(repos[0], false, null)
    }
    return null
  }

  /** Opens the clone dialog: a URL, or a repo from a signed-in account. */
  const clone = (): void => setCloneOpen(true)

  /** Asks where to clone `url`, clones it there and opens it in a new tab. */
  const cloneUrl = async (url: string): Promise<void> => {
    setCloneOpen(false)
    await git.withBusy(async () => {
      setNotice('Cloning…')
      const res = await window.api.clone(url.trim())
      setNotice(null)
      if (!res.ok) showError(res.error)
      else if (res.data) await switchToRepo(res.data)
    })
  }

  const selectTab = (path: string): void => {
    if (path === repoPath) view.setShowLaunchpad(false)
    else openRecentRepo(path)
  }

  const closeTabs = (paths: string[]): void => {
    if (paths.length === 0) return
    if (!view.closeEditorsFor(paths)) return
    for (const path of paths) repo.forget(path)
    setTabs(tabs.filter((p) => !paths.includes(p)))
    setPinnedTabs((current) => current.filter((p) => !paths.includes(p)))
    if (repoPath && paths.includes(repoPath)) {
      const next = tabAfterClosing(visibleTabs, repoPath, paths)
      if (next) openRecentRepo(next)
      else showRepo(null)
    }
  }

  const togglePin = (path: string): void => {
    const next = togglePinnedTab(tabs, pinnedTabs, path)
    setPinnedTabs(next.pinned)
    setTabs(next.tabs)
  }

  const move = (path: string, before: string | null): void =>
    setTabs((current) => moveTab(current, pinnedTabs, path, before))

  /** Ctrl+Tab and friends: the tab `offset` places along, wrapping around. */
  const cycle = (offset: number): void => {
    const next = cycleTab(visibleTabs, repoPath, offset)
    if (next) selectTab(next)
  }

  return {
    sessionRestored,
    tabs,
    /** The open tabs of the picked group, or every tab for all repos. */
    visibleTabs,
    pinnedTabs,
    groups,
    /** The picked group, or null for all repos. */
    activeGroup: group,
    saveGroups,
    switchGroup,
    switchGroupByNumber,
    createGroup,
    recentRepos,
    adding,
    reposAdded,
    openAddRepos,
    pickRepos,
    addRepos,
    closeAddRepos: () => setAdding(null),
    openRepo,
    openFolder,
    openRecentRepo,
    clone,
    cloneOpen,
    cloneUrl,
    closeClone: () => setCloneOpen(false),
    selectTab,
    closeTabs,
    togglePin,
    move,
    cycle
  }
}

export type Tabs = ReturnType<typeof useTabs>
