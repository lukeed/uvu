# `uvu/assert`

These assertions are _completely_ optional. Use them in Node.js, Bun, Deno or the browser. A failed assertion throws an [`Assertion`](#assertionoptions) with the values it compared.

```js
import * as assert from "uvu/assert";
```

Each method accepts a custom failure message (`string`) or an `Error` as its last argument. Pass an `Error` and uvu throws that exact error instead.

## API

### ok(actual: T, msg?: Message)

Assert that `actual` is a truthy value.

```js
assert.ok(12345);
assert.ok(!false);
assert.ok("hello");
```

### is(actual: T, expects: T, msg?: Message)

Assert that `actual` strictly equals (`===`) the `expects` value.

```js
assert.is("hello", "hello");

const arr = [1, 2, 3];
assert.is(arr, [1, 2, 3]); //=> fails
assert.is(arr, arr); //=> pass
```

### is.not(actual: T, expects: T, msg?: Message)

Assert that `actual` does _not_ strictly equal (`===`) the `expects` value.

```js
assert.is.not(123, "123");
assert.is.not(true, false);
```

### equal(actual: T, expects: T, msg?: Message)

Assert that `actual` is deeply equal to the `expects` value.<br>Uses [fast-equals](https://github.com/planttheidea/fast-equals) with circular references enabled. Object keys include enumerable symbols.

```js
const input = {
  foo: 123,
  bar: [4, 5, 6],
};

assert.equal(input, {
  foo: 123,
  bar: [4, 5, 6],
});
```

### type(actual: T, expects: Types, msg?: Message)

Assert that `typeof actual` is equal to the `expects` type.<br>Available `Types` are: `string`, `number`, `boolean`, `object`, `undefined`, `function`, `bigint` and `symbol`.

```js
assert.type(123, "number");
assert.type("hello", "string");
assert.type(assert.type, "function");
assert.type(42n, "bigint");
assert.type(Symbol(), "symbol");
```

### instance(actual: T, expects: T, msg?: Message)

Assert that `actual` is an `instanceof` the `expects` constructor.

```js
assert.instance(new Date(), Date);
assert.instance([1, 2, 3], Array);
assert.instance(/foobar/gi, RegExp);
```

### match(actual: string, expects: RegExp | String, msg?: Message)

Assert that `actual` matches the `expects` pattern.

When `expects` is a regular expression, it must match the `actual` value. When `expects` is a string, it must exist within the `actual` value as a substring.

```js
assert.match("hello world", "wor");
assert.match("hello world", /^hel/);
```

### snapshot(actual: string, expects: string, msg?: Message)

Assert that `actual` matches the `expects` multi-line string. Both values have their common indentation removed and Windows line endings converted to `\n`. A final newline still counts.

```js
assert.snapshot(JSON.stringify({ foo: 123 }, null, 2), `{\n  "foo": 123\n}`);
```

### fixture(actual: string, expects: string, msg?: Message)

Assert that `actual` matches the `expects` multi-line string.<br>Equivalent to `assert.snapshot` except that line numbers are printed in the error diff!

```js
import { readFileSync } from "node:fs";

assert.fixture(
  JSON.stringify({ foo: 123, bar: 456 }, null, 2),
  readFileSync("fixture.json", "utf8"),
);
```

### throws(fn, expects?, msg?)

Assert that `fn` throws synchronously. Without a matcher, any thrown value counts.

- A regular expression tests the message.
- A predicate receives the thrown value and returns a boolean.
- With **two** arguments, a string is your custom failure message. With **three**, the second argument is a substring to look for in the thrown message.

For an exact match, use `/^expected$/`. The string `"expected"` is also a substring of `"unexpected"`!

```js
const oops = () => {
  throw new TypeError("Missing name");
};

assert.throws(oops);
assert.throws(oops, "Expected an error");
assert.throws(oops, /Missing/);
assert.throws(oops, (err) => err instanceof TypeError);
assert.throws(oops, "name", "Expected a missing name");
```

### rejects(promiseOrFunction, expects?, msg?)

The async counterpart to `throws`. Pass a promise or a function that returns one. It uses the same matchers. Don’t forget the `await`!

```js
await assert.rejects(Promise.reject(new Error("Oops")), /Oops/);
await assert.rejects(
  async () => {
    throw new TypeError("Missing name");
  },
  "name",
  "Expected a missing name",
);
```

### unreachable(msg?: Message)

Assert that a line should never be reached.

```js
try {
  throw new Error("Oops");
  assert.unreachable("I will not run");
} catch (err) {
  assert.is(err.message, "Oops");
}
```

### not(actual: T, msg?: Message)

Assert that `actual` is falsy.

```js
assert.not(0);
assert.not(null);
assert.not(false);
```

### not.ok(actual: T, msg?: Message)

Assert that `actual` is not truthy. <br>This is an alias for `assert.not`.

### not.equal(actual: T, expects: T, msg?: Message)

Assert that `actual` does not deeply equal the `expects` value.<br>Uses [fast-equals](https://github.com/planttheidea/fast-equals) with circular references enabled. Object keys include enumerable symbols.

```js
const input = {
  foo: 123,
  bar: [4, 5, 6],
};

assert.not.equal(input, {
  foo: 123,
});
```

### not.type(actual: T, expects: Types, msg?: Message)

Assert that `typeof actual` is not equal to the `expects` type.<br>Available `Types` are: `string`, `number`, `boolean`, `object`, `undefined`, `function`, `bigint` and `symbol`.

```js
assert.not.type(123, "object");
assert.not.type("hello", "number");
assert.not.type(assert.type, "undefined");
```

### not.instance(actual: T, expects: T, msg?: Message)

Assert that `actual` is not an `instanceof` the `expects` constructor.

```js
assert.not.instance(new Date(), Number);
assert.not.instance([1, 2, 3], String);
assert.not.instance(/foobar/gi, Date);
```

### not.match(actual: string, expects: RegExp | String, msg?: Message)

Assert that `actual` does not match the `expects` pattern.

When `expects` is a regular expression, it must not match the `actual` value. When `expects` is a string, it must not exist within the `actual` value as a substring.

```js
assert.not.match("hello world", "other");
assert.not.match("hello world", /other/g);
```

### not.snapshot(actual: string, expects: string, msg?: Message)

Assert that `actual` does not match the `expects` snapshot.

```js
assert.not.snapshot(
  JSON.stringify({ foo: 123 }, null, 2),
  `{"foo":123,"bar":456}`,
);
```

### not.fixture(actual: string, expects: string, msg?: Message)

Like `not.snapshot`, assert that the two strings differ.

```js
import { readFileSync } from "node:fs";

assert.not.fixture(
  JSON.stringify({ foo: 123, bar: 456 }, null, 2),
  readFileSync("fixture.json", "utf8"),
);
```

### not.throws(fn, expects?, msg?)

Assert that `fn` doesn’t throw. If you supply a matcher, only a matching throw fails the assertion. A lone string is still a failure message.

```js
assert.not.throws(() => JSON.parse("{}"));
assert.not.throws(() => {
  throw Error("Oops");
}, /other/);
```

### not.rejects(promiseOrFunction, expects?, msg?)

Like `not.throws`, but for promises. A non-matching rejection is allowed when you supply a matcher.

```js
await assert.not.rejects(Promise.resolve(42));
await assert.not.rejects(Promise.reject(new Error("Oops")), /other/);
```

### Assertion(options)

`Assertion` extends `Error`. You can pass as many or as few options as you like:

```js
let error = new assert.Assertion({ message: "Oops" });
assert.is(error.code, "ERR_ASSERTION");
```

- `message` (`string`) is the message to print.
- `details` (`string | boolean`) contains the formatted diff. Set it to `true` to compare `actual` and `expects` when reporting the error.
- `generated` (`boolean`) tells you whether an assertion generated its own message.
- `operator` (`string`) names the assertion.
- `actual` & `expects` (`unknown`) are the values uvu compared.

## Diffs

`uvu/diff` returns strings. Use `compare` to pick a format, or call `chars`, `lines`, `arrays` or `direct` yourself.

```js
import * as diff from "uvu/diff";

console.log(diff.lines("foo\n", "foo", 1));
// Actual:
// L1 --foo↵
// Expected:
// L1 ++foo
```

`--` is what you got. `++` is what you expected. Look for `·` (space), `→` (tab) and `↵` (newline).
