import { expect, type Locator, type Page } from '@playwright/test'

/** The Add repositories dialog: repos found in the picked folders, with tick boxes. */
export class AddReposDialog {
  readonly root: Locator
  readonly rows: Locator

  constructor(readonly page: Page) {
    this.root = page.getByRole('dialog', { name: 'Add repositories' })
    this.rows = this.root.getByTestId('add-repos-row')
  }

  row(name: string): Locator {
    return this.rows.filter({ has: this.page.getByText(name, { exact: true }) })
  }

  /** Picks the group the repos go into, or "New group…" followed by its name. */
  async chooseGroup(group: string, newName?: string): Promise<void> {
    await this.root.getByRole('combobox', { name: 'Group for the new repositories' }).click()
    await this.page.getByRole('option', { name: group, exact: true }).click()
    if (newName !== undefined) await this.root.getByLabel('New group name').fill(newName)
  }

  /** Clicks Add and waits for the dialog to close. */
  async add(): Promise<void> {
    await this.root.getByRole('button', { name: /^Add \d+ repositor/ }).click()
    await expect(this.root).toHaveCount(0)
  }
}
