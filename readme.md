<div align="center">
  <img src="shots/uvu.jpg" alt="uvu" height="120" />
</div>

<div align="center">
  <a href="https://npmjs.org/package/uvu">
    <img src="https://badgen.now.sh/npm/v/uvu" alt="version" />
  </a>
  <a href="https://github.com/lukeed/uvu/actions">
    <img src="https://github.com/lukeed/uvu/workflows/CI/badge.svg" alt="CI" />
  </a>
  <a href="https://licenses.dev/npm/uvu">
    <img src="https://licenses.dev/b/npm/uvu" alt="licenses" />
  </a>
  <a href="https://npmjs.org/package/uvu">
    <img src="https://badgen.now.sh/npm/dm/uvu" alt="downloads" />
  </a>
</div>

<div align="center">
  <b>uvu</b> is a fast, lightweight test runner for Node.js, Bun, Deno & the browser<br>
  <b>U</b>ltimate <b>V</b>elocity, <b>U</b>nleashed<br><br>
  <img width="380" alt="example with suites" src="shots/suites.gif"/>
</div>

Run a test file on its own. Or let `uvu` find them all. Same file, same tests. 🎉

## Install

```sh
bun add -d uvu
```

This branch is for **1.0**. It’s ESM only. You can still `require("uvu")` on Node 20.17+ (20.x) or 22.1+, but some versions need a [flag](./docs/esm.md). If you’re trying this branch before it’s published, [build it locally](./examples/readme.md).

## Usage

```js
// tests/demo.mjs
import { test } from "uvu";
import * as assert from "uvu/assert";

test("Math.sqrt()", () => {
  assert.is(Math.sqrt(4), 2);
  assert.is(Math.sqrt(144), 12);
  assert.is(Math.sqrt(2), Math.SQRT2);
});

test("JSON", () => {
  let input = { foo: "hello", bar: "world" };
  let output = JSON.stringify(input);
  assert.snapshot(output, `{"foo":"hello","bar":"world"}`);
  assert.equal(JSON.parse(output), input, "matches original");
});
```

That’s it. No `test.run()` needed! Now pick one:

```sh
uvu tests                 # everything in tests/
uvu tests '^demo\.mjs$'   # just this file
node tests/demo.mjs
bun tests/demo.mjs
deno tests/demo.mjs
```

The [CLI](./docs/cli.md) is optional. So is [`uvu/assert`](./docs/api.assert.md)! Use Node’s `node:assert/strict` or bring your favorite assertion library. If your test throws or returns a promise that rejects, it fails.

## API

- [`uvu`](./docs/api.uvu.md) — `test`, `suite`, hooks, context & results
- [`uvu/assert`](./docs/api.assert.md) — assertions, snapshots & fixtures
- [`uvu/diff`](./docs/api.assert.md#diffs) — compare values with [@lukeed/diff](https://diff.lukeed.com/)
- [`uvu/parse` & `uvu/run`](./docs/cli.md#programmatic-usage) — find & run test files from your own script

Written in TypeScript. All five entry points ship with type declarations.

See the [examples](./examples/readme.md) for TypeScript, CommonJS, browser tests, monorepos, [coverage](./docs/coverage.md) & [watch mode](./docs/watch.md).

[Coming from Jest?](./docs/migration.md)

## Development

Run `mise install` and `bun install --frozen-lockfile` from the repo root. `bun check` checks types. `bun run test` includes a clean install of the tarball, so you’ll also test the files you’d ship. Run [`tidy up`](https://tidy.lukeed.com/) to format files or `tidy check` to check them.

To test the tarball in Chromium, Firefox & WebKit, install the browsers once and run `bun run test:browser`:

```sh
bunx playwright install --with-deps --only-shell chromium firefox webkit
bun run test:browser
```

To preview a release with [bump](https://bump.lukeed.com/), use `bun run release major --dryrun`. The dry run doesn’t change files or create a tag.

## Benchmarks

To run the [benchmarks](./bench/) against this checkout:

```sh
mise install
bun install --frozen-lockfile
bun run build
cd bench
bun install
bun run bench
```

Each runner prints its own results. The `took` line measures the whole Node process, from startup to exit. The suites are tiny. Compare the process time with the time each runner reports for the tests themselves.

## License

MIT © [Luke Edwards](https://lukeed.com)
