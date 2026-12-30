import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "./fixtures.mjs";
import { ROOT, SITE } from "./pages.mjs";

const slugs = readdirSync(join(ROOT, "decks"));
/** @type {{ slug: string, title: string }[]} */
const decks = JSON.parse(readFileSync(join(SITE, "decks.json"), "utf8"));
/** @type {{ links: Record<string, { to: string, utm: Record<string, string> }> }} */
const { links } = JSON.parse(readFileSync(join(ROOT, "links.json"), "utf8"));

test("the landing page and decks.json list every deck", async ({ page }) => {
  expect(decks.map((deck) => deck.slug).sort()).toEqual(slugs.sort());
  await page.goto("/");
  await expect(page).toHaveTitle("Talks · Ali Irani");
  const items = page.locator("main li a");
  await expect(items).toHaveCount(decks.length);
  for (const [i, { slug, title }] of decks.entries()) {
    expect(title).not.toBe(slug);
    await expect(items.nth(i).locator(".t")).toHaveText(title);
    await expect(items.nth(i)).toHaveAttribute("href", `/${slug}/`);
  }
});

for (const { slug } of decks) {
  test(`${slug} is built with its preview image and analytics`, async ({
    baseURL,
  }) => {
    const html = await (await fetch(`${baseURL}/${slug}/`)).text();
    expect(html).toContain(
      'src="/_vercel/insights/script.js"></script></head>',
    );
    expect(html).toContain(`https://talks.aliirani.com/${slug}/og-image.png`);
    const image = await fetch(`${baseURL}/${slug}/og-image.png`);
    expect(image.status).toBe(200);
  });
}

for (const slug of ["context-engineering", "second-brain"]) {
  test(`${slug} shows its slides and opens a slide link`, async ({
    page,
    context,
  }) => {
    // Slidev keeps the screen awake while it presents.
    await context.grantPermissions(["screen-wake-lock"]);
    await page.goto(`/${slug}/`);
    const slide = page.locator(".slidev-page:visible");
    await expect(slide.first()).toBeVisible();
    await expect(slide.first()).not.toBeEmpty();
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(new RegExp(`/${slug}/[12]`));

    await page.goto(`/${slug}/3/`);
    await expect(page.locator(".slidev-page-3")).toBeVisible();
    await expect(page.locator(".slidev-page-3")).not.toBeEmpty();
    const broken = await page.locator("img").evaluateAll((images) =>
      images
        .map((image) => /** @type {HTMLImageElement} */ (image))
        .filter((image) => image.complete && !image.naturalWidth)
        .map((image) => image.src),
    );
    expect(broken).toEqual([]);
  });
}

for (const [code, { to, utm }] of Object.entries(links)) {
  test(`/go/${code} opens its target with UTM tags`, async ({ page }) => {
    if (!to.startsWith("/"))
      await page.route(to + "**", (route) => route.fulfill({ body: "target" }));
    await page.goto(`/go/${code}`);
    const url = new URL(page.url());
    expect(to.startsWith("/") ? url.pathname : url.href).toContain(to);
    for (const [key, value] of Object.entries(utm))
      expect(url.searchParams.get(`utm_${key}`)).toBe(value);
    await expect(page.locator("body")).toBeVisible();
  });
}

test("unknown short links are not found", async ({ baseURL }) => {
  expect((await fetch(`${baseURL}/nothing/`)).status).toBe(404);
});
