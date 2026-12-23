import { createCustomEqual } from "fast-equals";
import * as diff from "./diff.js";
import { keys } from "./keys.js";
import { message } from "./message.js";

/** Customize an assertion failure, e.g. `ok(ready, "Not ready")`. */
export type Message = string | Error;

type Types = {
  bigint: bigint;
  boolean: boolean;
  function: Function;
  number: number;
  object: object | null;
  string: string;
  symbol: symbol;
  undefined: undefined;
};
type Constructor<T = unknown> = abstract new (...args: never[]) => T;
type Match = string | RegExp;
type Expects = Message | RegExp | ((error: unknown) => boolean);
type Async = PromiseLike<unknown> | (() => PromiseLike<unknown>);

/** An assertion failure, e.g. `throw new Assertion({ message: "Oops" })`. */
export class Assertion extends Error {
  override name: "Assertion" = "Assertion";
  readonly code = "ERR_ASSERTION";
  details: boolean | string;
  generated: boolean;
  operator?: string;
  actual: unknown;
  expects: unknown;

  constructor(options: Assertion.Options = {}) {
    super(options.message);
    Error.captureStackTrace?.(this, Assertion);
    this.details = options.details ?? false;
    this.generated = !!options.generated;
    this.operator = options.operator;
    this.actual = options.actual;
    this.expects = options.expects;
  }
}

export namespace Assertion {
  export type Options = {
    message?: string;
    details?: boolean | string;
    generated?: boolean;
    operator?: string;
    actual?: unknown;
    expects?: unknown;
  };
}

function fail(
  operator: string,
  actual: unknown,
  expects: unknown,
  msg: Message | undefined,
  fallback: string,
  details?: string,
): never {
  if (msg instanceof Error) throw msg;
  if (operator === "is" || operator === "equal") {
    try {
      details = diff.compare(actual, expects);
    } catch (error) {
      details = `Could not compare values: ${message(error)}`;
    }
  }
  throw new Assertion({
    operator,
    actual,
    expects,
    message: msg ?? fallback,
    generated: msg === undefined,
    details,
  });
}

/** Assert truthiness, e.g. `ok(user)`. */
export function ok(actual: unknown, msg?: Message): asserts actual {
  if (!actual) fail("ok", actual, true, msg, "Expected value to be truthy");
}

/** Assert strict equality, e.g. `is(sum, 42)`. */
export function is<T, U extends T = T>(
  actual: T,
  expects: U,
  msg?: Message,
): asserts actual is U {
  if (actual !== expects)
    fail("is", actual, expects, msg, "Expected values to be strictly equal:");
}

export namespace is {
  /** Assert strict inequality, e.g. `is.not(copy, original)`. */
  export function not(actual: unknown, expects: unknown, msg?: Message) {
    if (actual === expects)
      fail(
        "is.not",
        actual,
        expects,
        msg,
        "Expected values not to be strictly equal",
      );
  }
}

const same = createCustomEqual({
  circular: true,
  createCustomConfig: () => ({
    areObjectsEqual(
      a: Record<PropertyKey, unknown>,
      b: Record<PropertyKey, unknown>,
      state,
    ) {
      if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
      let fields = keys(a);
      if (fields.length !== keys(b).length) return false;
      for (let key of fields) {
        if (!Object.prototype.propertyIsEnumerable.call(b, key)) return false;
        if (!state.equals(a[key], b[key], key, key, a, b, state)) return false;
      }
      return true;
    },
  }),
});

/** Assert deep equality, e.g. `equal(result, { count: 1 })`. */
export function equal<T, U extends T = T>(
  actual: T,
  expects: U,
  msg?: Message,
): asserts actual is U {
  if (!same(actual, expects))
    fail("equal", actual, expects, msg, "Expected values to be deeply equal:");
}

/** Fail unconditionally, e.g. `unreachable("unexpected branch")`. */
export function unreachable(msg?: Message): never {
  fail("unreachable", true, false, msg, "Expected not to be reached!");
}

/** Check `typeof`, e.g. `type(key, "symbol")`. */
export function type<T extends keyof Types>(
  actual: unknown,
  expects: T,
  msg?: Message,
): asserts actual is Types[T] {
  let received = typeof actual;
  if (received !== expects)
    fail(
      "type",
      received,
      expects,
      msg,
      `Expected "${received}" to be "${expects}"`,
    );
}

/** Check `instanceof`, e.g. `instance(error, TypeError)`. */
export function instance<T>(
  actual: unknown,
  expects: Constructor<T>,
  msg?: Message,
): asserts actual is T {
  if (!(actual instanceof expects))
    fail(
      "instance",
      actual,
      expects,
      msg,
      `Expected value to be an instance of \`${expects.name}\``,
    );
}

function matches(text: string, pattern: Match) {
  if (typeof pattern === "string") return text.includes(pattern);
  if (pattern.global || pattern.sticky) return new RegExp(pattern).test(text);
  return pattern.test(text);
}

function pattern(value: Match) {
  return typeof value === "string"
    ? `include "${value}" substring`
    : `match \`${value}\` pattern`;
}

/** Check a substring or regular expression, e.g. `match(text, /foo/)`. */
export function match(actual: string, expects: Match, msg?: Message) {
  if (!matches(actual, expects))
    fail(
      "match",
      actual,
      expects,
      msg,
      `Expected value to ${pattern(expects)}`,
    );
}

function dedent(text: string) {
  text = text.replace(/\r\n/g, "\n");
  let min = Infinity;
  for (let [spaces] of text.matchAll(/^[ \t]*(?=\S)/gm)) {
    if (!spaces.length) return text;
    min = Math.min(min, spaces.length);
  }
  return min === Infinity
    ? text
    : text.replace(new RegExp(`^[ \\t]{${min}}`, "gm"), "");
}

/** Compare dedented text, e.g. `snapshot(json, '{"x":1}')`. */
export function snapshot(actual: string, expects: string, msg?: Message) {
  actual = dedent(actual);
  expects = dedent(expects);
  if (actual !== expects)
    fail(
      "snapshot",
      actual,
      expects,
      msg,
      "Expected value to match snapshot:",
      diff.lines(actual, expects),
    );
}

/** Like `snapshot`, with line numbers, e.g. `fixture(source, reference)`. */
export function fixture(actual: string, expects: string, msg?: Message) {
  actual = dedent(actual);
  expects = dedent(expects);
  if (actual !== expects)
    fail(
      "fixture",
      actual,
      expects,
      msg,
      "Expected value to match fixture:",
      diff.lines(actual, expects, 1),
    );
}

function exception(
  operator: "throws" | "not.throws" | "rejects" | "not.rejects",
  thrown: { error: unknown } | undefined,
  expects?: Expects,
  msg?: Message,
) {
  if (
    expects instanceof Error ||
    (typeof expects === "string" && msg === undefined)
  ) {
    msg ??= expects;
    expects = undefined;
  }
  let negative = operator.startsWith("not.");
  let action = operator.endsWith("throws") ? "function" : "promise";
  let verb = action === "function" ? "throw" : "reject";
  let reason = `Expected ${action} ${negative ? "not " : ""}to ${verb}`;
  if (!thrown) {
    if (negative) return;
    fail(operator, false, true, msg, reason);
  }
  let { error } = thrown;
  let matched = true;
  if (typeof expects === "function") {
    matched = !!expects(error);
    reason += " matching exception";
  } else if (expects !== undefined) {
    matched = matches(message(error), expects);
    reason +=
      typeof expects === "string"
        ? ` exception including "${expects}"`
        : ` exception matching \`${expects}\` pattern`;
  }
  if (matched === negative)
    fail(operator, error, expects, msg, reason, `Received: ${message(error)}`);
}

/** Assert a synchronous throw, e.g. `throws(() => JSON.parse("!"), /JSON/)`. */
export function throws(fn: () => unknown, expects?: Expects, msg?: Message) {
  try {
    fn();
  } catch (error) {
    return exception("throws", { error }, expects, msg);
  }
  exception("throws", undefined, expects, msg);
}

/** Check a promise or async function, e.g. `await rejects(load(), /missing/)`. */
export async function rejects(input: Async, expects?: Expects, msg?: Message) {
  let promise = typeof input === "function" ? input() : input;
  try {
    await promise;
  } catch (error) {
    return exception("rejects", { error }, expects, msg);
  }
  exception("rejects", undefined, expects, msg);
}

/** Assert falsiness, e.g. `not(error)` or `not.ok(error)`. */
export function not(actual: unknown, msg?: Message) {
  if (actual) fail("not", actual, false, msg, "Expected value to be falsey");
}

export namespace not {
  export const ok = not;

  /** Assert deep inequality, e.g. `not.equal(before, after)`. */
  export function equal(actual: unknown, expects: unknown, msg?: Message) {
    if (same(actual, expects))
      fail(
        "not.equal",
        actual,
        expects,
        msg,
        "Expected values not to be deeply equal",
      );
  }

  /** Exclude a type, e.g. `not.type(value, "undefined")`. */
  export function type(actual: unknown, expects: keyof Types, msg?: Message) {
    let received = typeof actual;
    if (received === expects)
      fail(
        "not.type",
        received,
        expects,
        msg,
        `Expected "${received}" not to be "${expects}"`,
      );
  }

  /** Exclude a class, e.g. `not.instance(result, Error)`. */
  export function instance(
    actual: unknown,
    expects: Constructor,
    msg?: Message,
  ) {
    if (actual instanceof expects)
      fail(
        "not.instance",
        actual,
        expects,
        msg,
        `Expected value not to be an instance of \`${expects.name}\``,
      );
  }

  /** Assert different snapshots, e.g. `not.snapshot(html, original)`. */
  export function snapshot(actual: string, expects: string, msg?: Message) {
    actual = dedent(actual);
    expects = dedent(expects);
    if (actual === expects)
      fail(
        "not.snapshot",
        actual,
        expects,
        msg,
        "Expected value not to match snapshot",
      );
  }

  /** Assert a different fixture, e.g. `not.fixture(output, original)`. */
  export function fixture(actual: string, expects: string, msg?: Message) {
    actual = dedent(actual);
    expects = dedent(expects);
    if (actual === expects)
      fail(
        "not.fixture",
        actual,
        expects,
        msg,
        "Expected value not to match fixture",
      );
  }

  /** Exclude a substring or pattern, e.g. `not.match(text, /error/)`. */
  export function match(actual: string, expects: Match, msg?: Message) {
    if (matches(actual, expects))
      fail(
        "not.match",
        actual,
        expects,
        msg,
        `Expected value not to ${pattern(expects)}`,
      );
  }

  /** Reject a synchronous throw, e.g. `not.throws(parse, /missing/)`. */
  export function throws(fn: () => unknown, expects?: Expects, msg?: Message) {
    try {
      fn();
    } catch (error) {
      exception("not.throws", { error }, expects, msg);
    }
  }

  /** Reject a matching failure, e.g. `await not.rejects(load())`. */
  export async function rejects(
    input: Async,
    expects?: Expects,
    msg?: Message,
  ) {
    let promise = typeof input === "function" ? input() : input;
    try {
      await promise;
    } catch (error) {
      exception("not.rejects", { error }, expects, msg);
    }
  }
}
