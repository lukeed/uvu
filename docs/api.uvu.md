# `uvu`

Import `test` for a single group of tests. Use `suite` to give a group a name, its own hooks or some shared state. In fact, `test` _is_ an unnamed suite!

```js
import { test } from "uvu";
import * as assert from "uvu/assert";

test("the answer", () => {
  assert.is(6 * 7, 42);
});
```

You can run that file with `node`, `bun`, `deno` or the [uvu CLI](./cli.md). No `.run()` needed!

## API

### `suite(name?, context?)`

Create a new suite. `name` is the label in your test output. `context` is an object that all the suite’s hooks & tests share. It defaults to a new `{}`. See [context](#context) below.

### `test(name, callback)`

Register a test. Give it a name you’ll recognize if it fails. `callback` receives the suite’s context. It can return a promise. A throw or a rejection fails the test, even if the value is `null` or `undefined`.

## Suites

Each suite has the same API as `test`:

### `suite(name, callback)`

Call the suite itself to register a test.

### `suite.only(name, callback)`

Run just this test. You can use `.only` more than once. It only affects tests in this suite.

### `suite.skip(name?, callback?)`

Skip this test. Neither its callback nor its per-test hooks will run. The CLI can [override `.only` & `.skip`](./cli.md#running-tests).

### `suite.run()`

The first test you register schedules the suite, even if it’s an `.only` or `.skip`. Hooks alone don’t schedule a suite.

The CLI waits for each file to finish loading. If you run a file directly, uvu starts on the next turn of the event loop. Register related tests & hooks together. For async setup, use `before()` instead of putting a top-level `await` between tests.

`.run()` is optional. Call it to run the tests you’ve registered so far & get the result for just that suite. These tests won’t run a second time.

```js
import { test } from "uvu";
import * as assert from "uvu/assert";

test("sum", () => assert.is(1 + 2, 3));
test.skip("division");

let { ok, total, passed, skipped } = await test.run();
// { ok: true, total: 1, passed: 1, skipped: 1 }
```

Both `test.run()` and `suite.run()` return a `Promise<Result.Suite>`. The counts follow the same rules as [`exec()`](#results). `ok` is `false` if a test or hook failed. For example, `after()` can fail even when `passed === total`. If `--bail` stops a queued suite before it starts, `ok` is `false` and all three counts are zero.

After you call `.run()`, you can reuse the suite. It keeps its context, but starts a new list of tests & hooks.

```js
import { suite } from "uvu";
import * as assert from "uvu/assert";

const Now = suite("Date.now()");
const original = Date.now;

Now.before(() => {
  let count = 0;
  Date.now = () => 100 + count++;
});

Now.after(() => {
  Date.now = original;
});

// this is not run (skip)
Now.skip("should be a function", () => {
  assert.type(Date.now, "function");
});

// this is not run (only)
Now("should return a number", () => {
  assert.type(Date.now(), "number");
});

// this is run (only)
Now.only("should progress with time", () => {
  assert.is(Date.now(), 100);
  assert.is(Date.now(), 101);
  assert.is(Date.now(), 102);
});
```

## Hooks

All four hooks accept an async or sync callback. Hooks of the same kind run in the order you registered them.

| Hook | When it runs |
| --- | --- |
| `suite.before(fn)` | Once before the suite |
| `suite.before.each(fn)` | Before each selected test |
| `suite.after.each(fn)` | After each selected test, even if setup or the test failed |
| `suite.after(fn)` | Once at the end, even if `before` failed |

If `before` fails, uvu skips this suite’s tests. If `before.each` fails, it skips that test’s body. All cleanup hooks still run once for the setup they belong to. If both a test & its cleanup fail, you’ll see both errors.

```js
import { test } from "uvu";

test.before(() => console.log("SETUP"));
test.after(() => console.log("CLEANUP"));
test.before.each(() => console.log(">> BEFORE"));
test.after.each(() => console.log(">> AFTER"));

test("foo", () => console.log(">>>> TEST: FOO"));
test("bar", () => console.log(">>>> TEST: BAR"));

// SETUP
// >> BEFORE
// >>>> TEST: FOO
// >> AFTER
// >> BEFORE
// >>>> TEST: BAR
// >> AFTER
// CLEANUP
```

## Context

Have a client, fixture or DOM you want to share? Pass it to `suite()` once. Each callback gets the same object, so changes are visible to the next test. Use `before.each` or `after.each` to reset it.

The `__suite__` and `__test__` keys hold the suite & test names. `__test__` is an empty string in `before` and `after`.

TypeScript infers your context from the initial value. Or give `suite` a type:

```ts
import { suite } from "uvu";
import * as assert from "uvu/assert";

import type { Callback } from "uvu";

type Context = { users: string[] };

// Reuse generic/shared helpers
const reset: Callback<Context> = (context) => {
  context.users.length = 0;
};

const User = suite<Context>("User", { users: [] });
User.after.each(reset);

// Keep User-specific helpers in this file
User.before.each((context) => {
  context.users.push("Luke");
});

// Our `context` is *still* type-checked 🎉
User("starts with one user", ({ users, __suite__ }) => {
  assert.is(__suite__, "User");
  assert.equal(users, ["Luke"]);
});
```

## Results

Use `await exec()` to run the suites you’ve registered and get a report. Pass `true` to stop on the first failure.

```js
import { test, exec } from "uvu";
import * as assert from "uvu/assert";

test("sum", () => assert.is(1 + 2, 3));

let result = await exec();
console.log(JSON.stringify(result));
```

- `total` counts tests uvu ran. `passed` counts the ones that passed, including their per-test hooks.
- `skipped` counts tests skipped in the suites that started. They’re not in `total`.
- `failures` lists `{ file, suite, name, message }` for each failure. `file` is absent when you run a file directly. A suite hook can fail even if all the tests passed, so check `failures.length`.
- `duration` is in milliseconds.

A failure sets a nonzero exit code. So does exiting while uvu is still waiting for a test or hook to finish.

To run a list of files instead, use [`uvu/parse` and `uvu/run`](./cli.md#programmatic-usage).
