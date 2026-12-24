# Watch mode

To rerun one test file and its imports, use Node’s watcher:

```sh
node --watch tests/math.mjs
```

For the whole suite, put a watcher in front of `uvu`. For example, [watchlist](https://github.com/lukeed/watchlist) watches directories, so it picks up new files too:

```sh
bun add -d watchlist
bunx watchlist src tests -- uvu tests
```

Everything after `--` is the command to run. In the [watch example](../examples/watch/), that’s `bun run test`, so you only have to write your `uvu` options once.
