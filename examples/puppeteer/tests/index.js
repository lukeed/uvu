import { test } from "uvu";
import * as assert from "uvu/assert";
import * as ENV from "./setup/puppeteer.js";

test.before(ENV.setup);
test.before.each(ENV.homepage);
test.after(ENV.reset);

test("can fetch data!", async ({ page }) => {
  let source = await page.evaluate(() =>
    fetch("/math.js").then((r) => r.text()),
  );
  assert.match(source, "export const sum");
});

test("can select elements!", async ({ page }) => {
  let text = await page.evaluate(
    () => document.querySelector("title").textContent,
  );
  assert.is(text, "uvu + Puppeteer");
});

test.run();
