import { expect, test } from '../fixtures'
import { RepoGroups } from '../pages/RepoGroups'
import { RepoOverview } from '../pages/RepoOverview'
import { FixtureRepo } from '../support/fixtureRepo'

test('switches the tab bar between repo groups, each keeping its own tabs', async ({ sillygit, repo }) => {
  const api = new FixtureRepo()
  const side = new FixtureRepo()
  try {
    const groups = new RepoGroups(sillygit.page)
    await sillygit.openRepository(repo.path)
    await sillygit.openRepositoryInNewTab(api.path)
    await groups.expectActive('All repos')

    // From All repos, a new group takes the open tabs that aren't grouped yet.
    await groups.create('Work')
    await sillygit.tabs.expectNames([repo.name, api.name])
    await sillygit.tabs.expectActive(api.name)

    // Back on All repos, a repo opened there stays out of Work.
    await groups.switchTo('All repos')
    await sillygit.openRepositoryInNewTab(side.path)
    await sillygit.tabs.expectNames([repo.name, api.name, side.name])
    await groups.create('Personal')
    await sillygit.tabs.expectNames([side.name])
    await sillygit.tabs.expectActive(side.name)

    // Each group comes back on the tab it had active.
    await groups.pressShortcut(1)
    await groups.expectActive('Work')
    await sillygit.tabs.expectNames([repo.name, api.name])
    await sillygit.tabs.expectActive(api.name)
    await sillygit.tabs.tab(repo.name).click()
    await groups.pressShortcut(2)
    await groups.expectActive('Personal')
    await sillygit.tabs.expectActive(side.name)
    await groups.pressShortcut(1)
    await sillygit.tabs.expectActive(repo.name)

    // Ctrl+Tab stays inside the group.
    await sillygit.page.keyboard.press('Control+Tab')
    await sillygit.tabs.expectActive(api.name)
    await sillygit.page.keyboard.press('Control+Tab')
    await sillygit.tabs.expectActive(repo.name)

    // Opening a repo from another group switches to that group.
    await sillygit.openRepositoryInNewTab(side.path)
    await groups.expectActive('Personal')
    await sillygit.tabs.expectNames([side.name])

    await groups.pressShortcut(0)
    await groups.expectActive('All repos')
    await sillygit.tabs.expectNames([repo.name, api.name, side.name])

    // The Repositories page lists the same groups.
    const overview = new RepoOverview(sillygit.page)
    await groups.pill.click()
    await groups.menu.getByRole('menuitem', { name: 'Edit groups…' }).click()
    await expect(overview.group('Work')).toContainText(api.name)
    await expect(overview.group('Personal')).toContainText(side.name)
  } finally {
    api.remove()
    side.remove()
  }
})

test('a repo opened inside a group joins it, and an empty group opens the Repositories page', async ({ sillygit, repo }) => {
  const other = new FixtureRepo()
  try {
    const groups = new RepoGroups(sillygit.page)
    await sillygit.openRepository(repo.path)
    await groups.create('Work')
    await sillygit.openRepositoryInNewTab(other.path)
    await groups.expectActive('Work')
    await sillygit.tabs.expectNames([repo.name, other.name])

    await groups.create('Empty')
    await sillygit.tabs.expectNames([])
    await expect(new RepoOverview(sillygit.page).root).toBeVisible()

    await groups.pill.click()
    await expect(groups.menu.getByRole('menuitemradio', { name: /^✓?Work/ })).toContainText('2 open')
    await groups.menu.getByRole('menuitem', { name: 'New group…' }).click()
    await groups.menu.getByLabel('New group name').fill('work')
    await groups.menu.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(groups.menu.getByRole('alert')).toHaveText(`There's already a group called "work".`)
  } finally {
    other.remove()
  }
})

test('reopens on the same repo group after a relaunch', async ({ sillygit, repo, relaunch }) => {
  const other = new FixtureRepo()
  try {
    const groups = new RepoGroups(sillygit.page)
    await sillygit.openRepository(repo.path)
    await groups.create('Work')
    await groups.switchTo('All repos')
    await sillygit.openRepositoryInNewTab(other.path)
    await groups.switchTo('Work')
    await sillygit.tabs.expectNames([repo.name])

    const reopened = await relaunch()

    const reopenedGroups = new RepoGroups(reopened.page)
    await reopenedGroups.expectActive('Work')
    await reopened.tabs.expectNames([repo.name])
    await reopened.tabs.expectActive(repo.name)
    await reopenedGroups.pressShortcut(0)
    await reopened.tabs.expectNames([repo.name, other.name])
    await reopened.tabs.expectActive(other.name)
  } finally {
    other.remove()
  }
})
