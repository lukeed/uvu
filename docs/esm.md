# Moving to 1.0

uvu ships one set of ES modules. No CommonJS build, no `-r esm`.

## `import` & `require`

| Node          | `import` | `require(esm)`                  |
| ------------- | -------- | ------------------------------- |
| 20.17–20.18   | Yes      | `--experimental-require-module` |
| 20.19+ (20.x) | Yes      | Yes                             |
| 22.1–22.11    | Yes      | `--experimental-require-module` |
| 22.12+        | Yes      | Yes                             |

Node 21 isn’t in the range. Node 22.0 has a loader bug when an `import()` and a `require()` share a dependency. On Node 22.12 you may still see an experimental warning.

For ES modules, use [`.mjs`](../examples/esm.mjs/) or put `"type": "module"` in your `package.json` and use `.js`. Include file extensions in relative imports. Your imports from uvu stay the same:

```js
import { test } from "uvu";
import * as assert from "uvu/assert";
```

In a [CommonJS file](../examples/esm.dual/), this still works:

```js
const { test } = require("uvu");
const assert = require("uvu/assert");
```

Deno can also load CommonJS. If the test uses `require()` to read a local file outside `node_modules`, add `--allow-read`, e.g. `deno run --allow-read tests/utils.cjs`.

If your Node version needs the flag, pass it to **Node**. The CLI doesn’t need it to load uvu. Your `.cjs` file might!

```sh
node --experimental-require-module tests/math.cjs
NODE_OPTIONS=--experimental-require-module uvu tests
```

Use the `uvu` executable in your scripts. If you used `node node_modules/uvu/bin.js`, the file is now `node_modules/uvu/dist/bin.js`.

## TypeScript

The package ships JavaScript & `.d.ts` files. Your runtime loads your test files. For TypeScript that only needs its types stripped, try Bun, Deno, Node 22.18+ (22.x), or Node 23.6+:

```sh
node tests/math.ts
bun tests/math.ts
deno tests/math.ts
```

On earlier Node versions or for transforms like JSX, [preload a loader](../examples/typescript/):

```sh
bun add -d tsx
uvu -r tsx tests
node --import tsx tests/math.ts
```

The CLI skips `.d.ts`, `.d.mts` & `.d.cts` by default. A custom pattern takes precedence. [More on file matching](./cli.md#matching).

## Tests & assertions

- Tests run automatically. You can remove `test.run()` and `suite.run()`. If you used to comment out `.run()` to disable tests, use `.skip()` instead.
- Want the [suite result](./api.uvu.md#suiterun)? Use `let { ok, total, passed, skipped } = await test.run()`. Check `ok` instead of `if (await test.run())`: the result is an object, even when the suite fails.
- Failed hooks, rejected promises and thrown values like `null` now fail the run. Cleanup runs once, even when the test fails.
- [`assert.equal`](./api.assert.md) checks argument types more strictly. Deep equality still uses [dequal](https://github.com/lukeed/dequal). Diffs show missing final newlines as `↵`.
- `assert.throws(fn, "message")` still gives the assertion a custom failure message. To check the thrown message, use a regular expression or pass a third argument. Use `await assert.rejects()` for promises.
