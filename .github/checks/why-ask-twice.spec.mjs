import { expect, test } from "./fixtures.mjs";

/** @typedef {import("@playwright/test").Page} Page */

const PATH = "/why-ask-twice/";
let total = 0;

/** @param {Page} page @param {number} slide */
const expectSlide = async (page, slide) => {
  /** @param {number} n */
  const pad = (n) => String(n).padStart(2, "0");
  await expect(page.locator("#slideCounter")).toHaveText(
    `${pad(slide)} / ${pad(total)}`,
  );
  await expect(page.locator(".slide.active")).toHaveCount(1);
  await expect(page.locator(".slide").nth(slide - 1)).toHaveClass(/active/);
};

/** Move to the slide that holds an element. @param {Page} page @param {string} selector */
async function openSlideWith(page, selector) {
  const index = await page
    .locator(".slide")
    .evaluateAll(
      (slides, inner) =>
        slides.findIndex((slide) => slide.querySelector(inner)),
      selector,
    );
  expect(index).toBeGreaterThan(0);
  for (let i = 0; i < index; i++) await page.keyboard.press("ArrowRight");
  await expectSlide(page, index + 1);
}

test.beforeEach(async ({ page }) => {
  await page.goto(PATH);
  total = await page.locator(".slide").count();
  await expectSlide(page, 1);
});

test("keys and buttons move through the slides in a loop", async ({ page }) => {
  await page.keyboard.press("ArrowRight");
  await expectSlide(page, 2);
  await page.keyboard.press("Space");
  await expectSlide(page, 3);
  await page.keyboard.press("ArrowLeft");
  await expectSlide(page, 2);
  await page.keyboard.press("End");
  await expectSlide(page, total);
  await page.keyboard.press("ArrowRight");
  await expectSlide(page, 1);
  await page.keyboard.press("ArrowLeft");
  await expectSlide(page, total);
  await page.keyboard.press("Home");
  await expectSlide(page, 1);
  await page.getByRole("button", { name: "Next" }).click();
  await expectSlide(page, 2);
  // Space on a focused button presses it once, without a second move.
  await page.keyboard.press("Space");
  await expectSlide(page, 3);
  await page.getByRole("button", { name: "Previous" }).click();
  await expectSlide(page, 2);
});

test("swipes change the slide", async ({ page }) => {
  /** @param {number} from @param {number} to */
  const swipe = (from, to) =>
    page.evaluate(([start, end]) => {
      for (const [type, screenX] of /** @type {const} */ ([
        ["touchstart", start],
        ["touchend", end],
      ])) {
        const touch = new Touch({
          identifier: 1,
          target: document.body,
          screenX,
        });
        document.body.dispatchEvent(
          new TouchEvent(type, { bubbles: true, changedTouches: [touch] }),
        );
      }
    }, /** @type {const} */ ([from, to]));
  await swipe(300, 100);
  await expectSlide(page, 2);
  await swipe(100, 130);
  await expectSlide(page, 2);
  await swipe(100, 300);
  await expectSlide(page, 1);
});

test("speaker notes follow the slide", async ({ page }) => {
  const notes = page.getByRole("dialog");
  await page.keyboard.press("n");
  await expect(notes.locator("b")).toHaveText("Why ask twice?");
  await notes.getByRole("button", { name: "Close" }).click();
  await expect(notes).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await page.getByRole("button", { name: "Speaker notes" }).click();
  await expect(notes.locator("b")).toHaveText("Monday");
  await expect(notes.locator("p")).not.toBeEmpty();
});

test("F switches full screen on and off", async ({ page }) => {
  const isFull = () => page.evaluate(() => Boolean(document.fullscreenElement));
  await page.keyboard.press("f");
  await expect.poll(isFull).toBe(true);
  await page.keyboard.press("f");
  await expect.poll(isFull).toBe(false);
});

test("the stage scales to the window", async ({ page }) => {
  const stage = page.locator(".slides-container");
  await page.setViewportSize({ width: 720, height: 810 });
  await expect(stage).toHaveAttribute("style", /scale\(0\.5\)/);
  await page.setViewportSize({ width: 1440, height: 810 });
  await expect(stage).toHaveAttribute("style", /scale\(1\)/);
});

test("demos play on their slide and can be stopped", async ({ page }) => {
  await openSlideWith(page, ".motion");
  const demo = page.locator(".demo.active");
  await expect(demo).toHaveClass(/playing/);
  await expect(demo.locator(".motion")).toHaveAttribute("src", /^data:image/);
  await demo.getByRole("button", { name: "Show result" }).click();
  await expect(demo.locator(".motion")).not.toHaveAttribute("src");
  await demo.getByRole("button", { name: "Replay" }).click();
  await expect(demo).toHaveClass(/playing/);
});

test("Pick moves the card and Reset puts it back", async ({ page }) => {
  await openSlideWith(page, "#pick");
  const image = page.locator("#bimg");
  const before = String(await image.getAttribute("src"));
  await page.locator("#pick").click();
  await expect(page.locator("#pick")).toHaveText("↺ Reset");
  await expect(page.locator("#explain")).toContainText("Picked.");
  expect(await image.getAttribute("src")).not.toBe(before);
  await page.locator("#pick").click();
  await expect(page.locator("#pick")).toHaveText("▶ Click Pick");
  expect(await image.getAttribute("src")).toBe(before);
});

test("a prompt can be edited, printed and copied", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openSlideWith(page, "#p1");
  const card = page.locator(".prompt", { has: page.locator("#p1") });
  await expect(card.locator(".printText")).toHaveText(
    await page.locator("#p1").inputValue(),
  );
  // The printed prompt keeps its paragraphs.
  expect(await card.locator(".printText").textContent()).toBe(
    await page.locator("#p1").inputValue(),
  );
  await card.getByRole("button", { name: "Copy prompt" }).click();
  await expect(card.getByRole("status")).toHaveText("Copied");

  const slide = await page.locator("#slideCounter").textContent();
  await page.locator("#p1").fill("my n f prompt");
  await expect(card.getByRole("status")).toBeEmpty();
  await expect(card.locator(".printText")).toHaveText("my n f prompt");
  await page.locator("#p1").press("ArrowRight");
  await page.locator("#p1").press("n");
  await expect(page.locator("#slideCounter")).toHaveText(String(slide));
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.locator("#p1").press("Escape");
  await expect(page.locator("#p1")).not.toBeFocused();
});

test("the second Copy button reads the second prompt", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openSlideWith(page, "#p2");
  const card = page.locator(".prompt", { has: page.locator("#p2") });
  await card.getByRole("button", { name: "Copy prompt" }).click();
  await expect(card.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    await page.locator("#p2").inputValue(),
  );
});

test("copy falls back when the clipboard is blocked", async ({ page }) => {
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("blocked"));
  });
  await openSlideWith(page, "#p1");
  const card = page.locator(".prompt", { has: page.locator("#p1") });
  await card.getByRole("button", { name: "Copy prompt" }).click();
  await expect(card.getByRole("status")).toHaveText("Copied");
  await page.evaluate(() => {
    document.execCommand = () => false;
  });
  await card.getByRole("button", { name: "Copy prompt" }).click();
  await expect(card.getByRole("status")).toContainText("Press ⌘C or Ctrl+C.");
  await expect(page.locator("#p1")).toBeFocused();
});

test.describe("with reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("demos wait for a click", async ({ page }) => {
    await openSlideWith(page, ".motion");
    await expect(page.locator(".demo.active")).not.toHaveClass(/playing/);
  });
});
