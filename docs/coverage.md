# Coverage

Use [c8](https://github.com/bcoe/c8) to collect coverage from Node:

```sh
bun add -d c8
bunx c8 --include="src/**" uvu tests
```

The [coverage example](../examples/coverage/) has scripts for both the terminal report and an LCOV file:

```sh
bun run test:coverage
bun run test:report
```
