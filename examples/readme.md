# Examples

These demos use the copy of uvu in this repo. Start at the root:

```sh
mise install
bun install --frozen-lockfile
bun run build
```

Then pick a folder. For example:

```sh
cd examples/basic
bun install
bun run test
node tests/math.js
bun tests/math.js
deno tests/math.js
```

- [basic](./basic/) — Start here. The tests run without an explicit `test.run()`.
- [suites](./suites/) — Group related tests with `suite()`.
- [esm.mjs](./esm.mjs/) and [esm.dual](./esm.dual/) — Use `.mjs`, or mix `import` & `require` in one project.
- [typescript.module](./typescript.module/) — Run `.ts` tests on Node, Bun & Deno without a loader. Try `bun run test:bun` or `bun run test:deno` too.
- [typescript](./typescript/) — Preload `tsx` for TypeScript with extensionless imports.
- [esbuild](./esbuild/) — Compile first, then run the tests with source maps.
- [monorepo](./monorepo/) — Find test folders across packages.
- [coverage](./coverage/) and [watch](./watch/) — Run `bun run test:coverage` or `bun run watch`.
- [supertest](./supertest/) — Test a Polka server.
- [Preact](./preact/), [Solid](./solidjs/) and [Svelte](./svelte/) — Render components in jsdom. The last two use Node's `registerHooks()` to load TSX and Svelte files.
- [Puppeteer](./puppeteer/) — Run tests against a local page in Chrome.

The examples use the Node version in [mise.toml](../mise.toml). Some of their tools need a newer Node than uvu does.
