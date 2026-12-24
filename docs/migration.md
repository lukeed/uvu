# Coming from Jest

Start with one file. Import `test` & your assertions. Keep the test names. Add `test.run()` at the bottom. That’s what makes the file runnable on its own.

| Jest | uvu |
| --- | --- |
| `test(name, fn)` or `it(name, fn)` | `test(name, fn)` |
| `describe(name, fn)` | `let group = suite(name)`, then `group(name, fn)` for each test & `group.run()` once |
| `beforeAll` / `afterAll` | `test.before` / `test.after` |
| `beforeEach` / `afterEach` | `test.before.each` / `test.after.each` |
| `expect(a).toBe(b)` | `assert.is(a, b)` uses `===`, not `Object.is` |
| `expect(a).toEqual(b)` | `assert.equal(a, b)` |
| `expect(a).not.toEqual(b)` | `assert.not.equal(a, b)` |
| `expect(fn).toThrow(/oops/)` | `assert.throws(fn, /oops/)` |
| `await expect(promise).rejects.toThrow(/oops/)` | `await assert.rejects(promise, /oops/)` |

Each suite has its own hooks. There’s no nested `describe` or global `expect`. See [the suite API](./api.uvu.md) and [assertions](./api.assert.md) for the details.

## Spies

Use a separate spy or mock library. In Node, `mock.fn()` is built in:

```js
import { mock } from "node:test";
import { suite } from "uvu";
import * as assert from "uvu/assert";

const send = mock.fn();
const Mail = suite("Mail");

Mail.before.each(() => send.mock.resetCalls());

Mail("notifies a user", () => {
  send("Luke");
  assert.is(send.mock.callCount(), 1);
  assert.equal(send.mock.calls[0].arguments, ["Luke"]);
});

Mail.run();
```

Save that as `tests/mail.mjs`. Run `node tests/mail.mjs` for just the one file or `uvu tests` for the whole directory. There are separate guides for [coverage](./coverage.md) & [watch mode](./watch.md).
