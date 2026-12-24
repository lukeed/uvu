import { test } from "uvu";
import * as assert from "uvu/assert";
import * as ENV from "./setup/env.js";

// Relies on `setup/register`
import Count from "../src/Count.svelte";

test.after.each(ENV.reset);

test('should render with "5" by default', () => {
  let { container } = ENV.render(Count);

  assert.snapshot(
    container.innerHTML,
    `<button id="decr">--</button> <span>5</span> <button id="incr">++</button>`,
  );
});

test("should accept custom `count` prop", () => {
  let { container } = ENV.render(Count, { count: 99 });

  assert.snapshot(
    container.innerHTML,
    `<button id="decr">--</button> <span>99</span> <button id="incr">++</button>`,
  );
});

test("should increment count after `button#incr` click", async () => {
  let { container } = ENV.render(Count);

  assert.snapshot(
    container.innerHTML,
    `<button id="decr">--</button> <span>5</span> <button id="incr">++</button>`,
  );

  await ENV.fire(container.querySelector("#incr"), "click");

  assert.snapshot(
    container.innerHTML,
    `<button id="decr">--</button> <span>6</span> <button id="incr">++</button>`,
  );
});

test("should decrement count after `button#decr` click", async () => {
  let { container } = ENV.render(Count);

  assert.snapshot(
    container.innerHTML,
    `<button id="decr">--</button> <span>5</span> <button id="incr">++</button>`,
  );

  await ENV.fire(container.querySelector("#decr"), "click");

  assert.snapshot(
    container.innerHTML,
    `<button id="decr">--</button> <span>4</span> <button id="incr">++</button>`,
  );
});

test.run();
