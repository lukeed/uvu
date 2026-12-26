# CLI

```text
  Usage
    $ uvu [dir] [pattern] [options]

  Options
    -b, --bail         Stop on the first failure
    -t, --title        Run tests matching a name pattern
    -i, --ignore       Skip matching paths (repeatable)
    -r, --require      Preload a module (repeatable)
    -C, --cwd          Resolve paths from this directory (default .)
    -c, --color        Enable colors
        --no-color     Disable colors
        --no-only      Run tests even when .only is present
        --no-skip      Run skipped tests with a callback
        --allow-empty  Don’t fail if no files or tests match
    -q, --quiet        Print only failures and totals
    -v, --version      Print the current version
    -h, --help         Show this message
```

## Matching

`uvu` takes a directory & a regular expression, not a glob. Most of the time you only need the directory:

```sh
uvu                           # find tests from here
uvu tests                     # all supported files under tests/
uvu tests '^math\.mjs$'       # tests/math.mjs
uvu packages '/tests/' -i fixtures -i setup
uvu -C app tests '^api/'      # app/tests/api/...
```

- With no arguments, `uvu` looks inside `test`, `tests`, `__test__` & `__tests__` folders. It also picks up `*.test.*`, `*.tests.*` & `*.spec.*` files, plus `test.*` & `tests.*` in the root.
- Give it a `dir` and the filename no longer matters. The default extensions are `js`, `mjs`, `cjs`, `jsx`, `ts`, `mts`, `cts` & `tsx`. Both defaults skip TypeScript declaration files (`.d.ts`, `.d.mts` & `.d.cts`). The runtime still needs to [understand the file](./esm.md#typescript).
- Give it a `pattern` too and **you** pick the files, extensions included. `uvu` runs `new RegExp(pattern, "i")` against each path relative to `dir`, with `/` separators. The same goes for `--ignore`.

The search skips `.git` & `node_modules` directories. It doesn’t follow symlinks. `--ignore` applies before uvu opens a directory.

`--cwd` sets the base for the search and preloads. It doesn’t change your process’s working directory. File names in the report are relative to your terminal, so you can click them even with `--cwd`.

## Filtering by test name

`[pattern]` picks **files**. `-t` (or `--title`) picks **tests** inside those files. You can use both:

```sh
uvu tests -t 'refresh token'
uvu tests '^auth\.mjs$' -t '^refresh token$'
uvu tests --title '^Auth (refresh|revoke)'
```

The CLI tries a case-insensitive regular expression against the test name and, for a named suite, `suite name` + a space + `test name`. You don’t need to edit your tests or add `.only`.

The files still load. A suite with no matching names runs no hooks. Filtered tests don’t count as skipped. `.only` and `.skip` still apply unless you override them.

## Empty runs

The CLI exits with code `1` if no files or tests match. It prints the search path, file pattern & any `--ignore` or `--title` filters to stderr.

One match in one file is enough, even if you skipped it! If `-t` filters out _every_ test, skips included, the run is empty.

Expect no matches? Pass `--allow-empty` to exit with code `0` instead. It won’t hide bad patterns, missing directories, import errors or failures in your tests & hooks.

```sh
uvu tests -t 'refresh token' --allow-empty
```

## Preloads

Use `-r` or `--require` for a package, built-in module or file. Preloads run in order, before the tests. Relative paths start at `--cwd`, not at the test directory or uvu’s install location.

```sh
uvu -r ./setup.mjs -r ./db.cjs tests
```

## Running tests

`uvu` runs the files in sorted order, in one process. Suites [run automatically](./api.uvu.md#suiterun) after the file loads. Tests and hooks can be async.

- `--bail` stops after the first failure. Cleanup still runs.
- `--no-only` ignores `.only` markers. `--no-skip` runs skipped tests that have a callback. Use both in CI to run all the tests you’ve registered.
- `--quiet` hides passing progress, not your own `console.log()` calls. `--no-color` turns off color in uvu’s output, including diffs.

The `uvu` executable uses Node. To run the CLI itself on Bun or Deno, use the same entry point:

```sh
bun node_modules/uvu/dist/bin.js tests
deno run --allow-read node_modules/uvu/dist/bin.js tests
```

Deno needs read access for directory discovery. Your tests may need other permissions.

## Isolation

Want just one file? Skip the CLI. These run the same tests:

```sh
node tests/math.mjs
bun tests/math.mjs
deno tests/math.mjs
```

Add `--inspect-brk` to debug a file in Node. The Node CLI enables source maps for the tests it loads. For direct execution, use `node --enable-source-maps tests/math.mjs`.

## Programmatic usage

`parse()` returns the absolute directory, a sorted list of `{ name, file }` pairs, and `requires`, a boolean that tells you whether it loaded preloads. `name` is relative to the search directory. `file` is absolute. Pass the files to `run()` in the order you want:

```js
import { parse } from "uvu/parse";
import { run } from "uvu/run";

let { suites } = await parse("tests", /\.mjs$/, { ignore: /fixtures/ });
let result = await run(suites, { name: "refresh token", bail: true });
console.log(JSON.stringify(result));
```

`name: "refresh token"` works just like `-t 'refresh token'`. Strings are case-insensitive regular expressions. Pass a `RegExp` to choose your own flags, e.g. `name: /^Auth /` for a case-sensitive match.

`run()` also accepts `bail`, `quiet`, `only` & `skip`. The last two default to `true`, so set them to `false` for the behavior of `--no-only` & `--no-skip`. You get the same [result](./api.uvu.md#results) as `exec()`. Normal module caching applies: use a new process to rerun the same files.

Only the CLI checks for [empty runs](#empty-runs). `await run([])` returns a result with all three counts at `0`.
