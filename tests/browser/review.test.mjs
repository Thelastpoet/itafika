import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";

let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
});
after(async () => browser?.close());

async function openPage(t, width = 390) {
  const page = await browser.newPage({ viewport: { width, height: 820 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  const rate = {
    provider_id: "bus", origin_zone_id: "NBO", destination_zone_id: "KSM",
    base_cost_kes: 350, cost_per_kg_kes: 0, max_weight_kg: 7, collection_type: "office_pickup",
    drop_off_type: "office_drop_off", est_time: "today", source: "Office tariff", checked_on: null,
  };
  const tables = {
    providers: [{ id: "bus", name: "Test Bus", type: "bus" }],
    zones: [{ id: "NBO", name: "Start", town: "Nairobi" }, { id: "KSM", name: "End", town: "Kisumu" }],
    modes: [], rates: [rate],
  };
  const posts = [];
  const submissions = [{
    id: "sub_test", target: "rates", operation: "update", status: "pending",
    payload: { ...rate, base_cost_kes: 450 }, source: "Tariff", submitted_by: "Tester",
  }];
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== "https://portal.test") return route.abort();
    const path = url.pathname;
    if (path === "/review" || path.startsWith("/assets/")) {
      const file = path === "/review" ? "/index.html" : path;
      return route.fulfill({ path: fileURLToPath(new URL("../../apps/portal/dist" + file, import.meta.url)) });
    }
    if (path === "/review/data") return route.fulfill({ json: { tables } });
    if (path === "/review/submissions") return route.fulfill({ json: { submissions } });
    if (route.request().method() !== "POST") return route.abort();
    const body = route.request().postDataJSON();
    posts.push({ path, body });
    if ((body.current_row ?? body.rate)?.base_cost_kes !== rate.base_cost_kes) {
      return route.fulfill({ status: 409, json: { error: { code: "row_changed", message: "Listing changed. Review again." } } });
    }
    if (path === "/review/rates/remove") tables.rates = [];
    if (path.endsWith("/approve")) submissions.length = 0;
    return route.fulfill({ json: {} });
  });
  await page.goto("https://portal.test/review");
  await page.getByRole("button", { name: "Approve", exact: true }).waitFor();
  return { page, posts, rate };
}

test("listed price removal can be cancelled and requires a reason", async t => {
  const { page, posts, rate } = await openPage(t);
  await page.getByText("Listed prices").click();
  await page.getByRole("searchbox").fill("Kisumu");
  await page.getByText("Remove", { exact: true }).click();
  await page.getByText("Cancel").click();
  assert.equal(posts.length, 0);
  await page.getByText("Remove", { exact: true }).click();
  await page.getByText("The price is wrong").click();
  await page.getByText("No listed price matches.").waitFor();
  assert.deepEqual(posts, [{ path: "/review/rates/remove", body: { rate, note: "The price is wrong" } }]);
});

test("a conflicting removal closes confirmation and shows the corrected price", async t => {
  const { page, posts, rate } = await openPage(t, 1280);
  await page.getByText("Listed prices").click();
  await page.getByRole("searchbox").fill("Kisumu");
  await page.getByText("Remove", { exact: true }).click();
  rate.base_cost_kes = 400;
  await page.getByText("The price is wrong").click();
  await page.getByText("Listing changed. Review again.").waitFor();
  await page.getByText("KES 400", { exact: true }).waitFor();
  assert.equal(posts[0].body.rate.base_cost_kes, 350);
  assert.equal(await page.getByText("Remove", { exact: true }).isVisible(), true);
});

test("approval sends the displayed snapshot and refreshes after a conflict", async t => {
  const { page, posts, rate } = await openPage(t);
  const approve = page.getByRole("button", { name: "Approve", exact: true });
  rate.base_cost_kes = 400;
  await approve.click();
  await page.getByText("Listing changed. Review again.").waitFor();
  assert.equal(posts[0].body.current_row.base_cost_kes, 350);
  await page.getByText(/400.*450/).waitFor();
  await approve.click();
  await page.getByText("Nothing is waiting for you.").waitFor();
  assert.deepEqual(posts[1].body.current_row, rate);
});
