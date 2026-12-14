import { expect, type Locator, type Page } from '@playwright/test'

/** The repo group pill at the start of the tab bar and its menu. */
export class RepoGroups {
  readonly pill: Locator
  readonly menu: Locator

  constructor(readonly page: Page) {
    this.pill = page.getByRole('button', { name: /^Repo group: / })
    this.menu = page.getByRole('menu', { name: 'Repo groups' })
  }

  async expectActive(name: string): Promise<void> {
    await expect(this.pill).toHaveAccessibleName(`Repo group: ${name}`)
  }

  /** Picks `name` ("All repos" for every tab) from the pill's menu. */
  async switchTo(name: string): Promise<void> {
    await this.pill.click()
    await this.menu.getByRole('menuitemradio', { name: new RegExp(`^✓?${name}`) }).click()
    await this.expectActive(name)
  }

  /** Makes a group from the pill's menu; from All repos it takes the ungrouped tabs. */
  async create(name: string): Promise<void> {
    await this.pill.click()
    await this.menu.getByRole('menuitem', { name: /^New group/ }).click()
    await this.menu.getByLabel('New group name').fill(name)
    await this.menu.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(this.menu).toHaveCount(0)
    await this.expectActive(name)
  }

  /** Option+Cmd+`n` (Ctrl+Alt+`n` off macOS): the nth group, or all repos for 0. */
  async pressShortcut(n: number): Promise<void> {
    await this.page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+Alt+Digit${n}`)
  }
}
