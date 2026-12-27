# Example: Puppeteer

The tests use Puppeteer to open a local page, fetch a file and call the functions that `src/app.js` puts on `window`.

> The globals are for this example. You can load your own app & interact with it through Puppeteer instead!

## Setup

[Build uvu](../readme.md) first. Then run these commands in this folder:

```sh
bun install
bunx puppeteer browsers install chrome
bun start
```

Run `bun run test` in a second terminal. Both commands use `http://127.0.0.1:5000`.

## License

MIT
