import { test as base, expect, type Page } from "@playwright/test";
export { expect };
export const test = base.extend<{ watch: void }>({
  watch: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      // Chromium also logs expected failed fetches in negative-path tests.
      page.on("console", (m) => {
        if (
          m.type() === "error" &&
          !m.text().startsWith("Failed to load resource:")
        )
          errors.push(m.text());
      });
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});
export async function navigate(page: Page, name: string) {
  if (await page.getByTitle("Open navigation").isVisible())
    await page.getByTitle("Open navigation").click();
  await page
    .getByRole("navigation")
    .getByRole("link", { name, exact: true })
    .click();
}
export async function challenge(page: Page, index: number) {
  await navigate(page, "Academy");
  await page
    .locator(".chapter")
    .nth(index < 6 ? 0 : 1)
    .click();
  await page
    .locator(".path button")
    .nth(index % 6)
    .click();
  await page
    .getByRole("button", { name: /^(Start|Replay|Continue) mission$/ })
    .click();
  await page.getByText("Make a prediction").click();
  await page.getByRole("radio").first().check();
  await page
    .getByRole("button", {
      name: index === 5 ? "Open real lab" : "Try in simulation",
    })
    .click();
  await page.getByText("Go to challenge").click();
}
export async function shot(page: Page, name: string) {
  if (!process.env.REVIEW_DIR) return;
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    return document.fonts.ready;
  });
  await page.screenshot({
    path: process.env.REVIEW_DIR + "/" + name + ".png",
    fullPage: true,
    animations: name === "playing" ? "allow" : "disabled",
  });
}
