import { expect, test } from "../src/fixtures"
import { repositoryRow } from "../src/steps"
import { TARGETS } from "../src/targets"

test.use({ connected: true })

test("選択中の Namespace のリポジトリと、未対応の変更リクエストの件数を表示する", async ({
  page,
  target,
}) => {
  await page.goto("/")

  await expect(page.getByText("12 リポジトリ", { exact: true })).toBeVisible()
  await expect(
    page.getByRole("columnheader", {
      name: TARGETS[target].changeRequestColumn,
    }),
  ).toBeVisible()
  for (const name of [
    "acme-platform/billing-api main 3",
    "acme-platform/payment-gateway main 5",
    "acme-platform/mobile-bff develop 4",
    "acme-platform/legacy-importer master 0",
  ]) {
    await expect(page.getByRole("row", { name })).toBeVisible()
  }
  await expect(repositoryRow(page, "billing-api")).toBeVisible()
})
