import * as diff from "@lukeed/diff";
import { paint } from "./color.js";

const MAX_PADDING = 32;

function pretty(value: string) {
  return value.replace(/ /g, "·").replace(/\t/g, "→").replace(/\r?\n/g, "↵");
}

function title(op: diff.Op) {
  if (op === diff.DELETE) return paint("actual", "Actual:") + "\n";
  if (op === diff.INSERT) return paint("expected", "Expected:") + "\n";
  return "";
}

function row(op: diff.Op, text: string) {
  if (op === diff.DELETE) return paint("red", "--" + pretty(text)) + "\n";
  if (op === diff.INSERT) return paint("green", "++" + pretty(text)) + "\n";
  return paint("gray", "··" + pretty(text)) + "\n";
}

/** Object.keys skips symbols, even when they're enumerable. */
function keys(value: object) {
  return Reflect.ownKeys(value).filter((key) =>
    Object.prototype.propertyIsEnumerable.call(value, key),
  );
}

function object(value: unknown): value is Record<PropertyKey, unknown> {
  return value !== null && typeof value === "object";
}

/** Compare array items, e.g. `arrays([1, 2], [1, 3])`. */
export function arrays(
  input: readonly unknown[],
  expect: readonly unknown[],
): string {
  if (input.some(object) || expect.some(object)) {
    return lines(stringify(sort(input, expect)), stringify(expect));
  }
  let output = row(diff.EQUAL, "[");
  for (let [op, items] of diff.arrays(input, expect)) {
    output += title(op);
    for (let item of items) output += row(op, `  ${stringify(item)},`);
  }
  return output + row(diff.EQUAL, "]");
}

/** Compare lines, optionally numbering them, e.g. `lines("one\n", "two\n", 1)`. */
export function lines(input: string, expect: string, linenum = 0): string {
  let output = "";
  let width = String(linenum + expect.split("\n").length - 1).length;
  let endings = input.endsWith("\n") !== expect.endsWith("\n");
  let offset = 0,
    target = 0;
  for (let [op, text] of diff.lines(input, expect)) {
    let removed = op === diff.DELETE;
    if (op !== diff.INSERT) offset += text.length;
    if (!removed) target += text.length;
    let last = removed ? offset === input.length : target === expect.length;
    let marker = endings && last && op !== diff.EQUAL && text.endsWith("\n");
    let chunk = text.replace(/\n$/, "").split("\n");
    output += title(op);
    for (let [index, value] of chunk.entries()) {
      if (linenum)
        output += paint(
          "dim",
          "L" + String(linenum + index).padStart(width, "0") + " ",
        );
      if (value.endsWith("\r"))
        value = value.slice(0, -1) + (op === diff.EQUAL ? "" : "␍");
      if (marker && index === chunk.length - 1) value += "↵";
      output += row(op, value || "↵");
    }
    if (linenum && !removed) linenum += chunk.length;
  }
  return output;
}

/** Show changes under a pair of strings, e.g. `chars("foo", "foe")`. */
export function chars(input: string, expect: string): string {
  let changes = diff.chars(input, expect);
  let left = pretty(input),
    right = pretty(expect);
  let first = changes[0],
    next = changes[1];
  if (
    changes[2] &&
    left.length !== right.length &&
    first?.[0] === diff.DELETE &&
    next?.[0] === diff.INSERT
  ) {
    let delta = first[1].length - next[1].length;
    if (Math.abs(delta) <= MAX_PADDING) {
      if (delta > 0) right = " ".repeat(delta) + right;
      else if (delta < 0) left = " ".repeat(-delta) + left;
    }
  }
  let marks = "  ";
  if (left.length === right.length) {
    for (let i = 0; i < left.length; i++)
      marks += left[i] === right[i] ? " " : "^";
  } else {
    let removed = 0;
    for (let [op, text] of changes) {
      let count = text.length;
      if (op === diff.INSERT) count = Math.max(0, count - removed);
      marks += (op === diff.EQUAL ? " " : "^").repeat(count);
      removed = op === diff.DELETE ? count : 0;
    }
  }
  return direct(left, right) + paint("red", marks.trimEnd());
}

/** Show both values and flag type differences, e.g. `direct(1, "1")`. */
export function direct(
  input: unknown,
  expect: unknown,
  lenA?: number,
  lenB?: number,
): string {
  let a = String(input),
    b = String(expect);
  function pad(gutter: number, delta: number) {
    if (Math.abs(delta) > MAX_PADDING) delta = 0;
    a += " ".repeat(gutter + Math.max(0, -delta));
    b += " ".repeat(gutter + Math.max(0, delta));
  }
  let delta = (lenA ?? a.length) - (lenB ?? b.length);
  if (typeof input !== typeof expect) {
    pad(2, delta);
    a += `[${typeof input}]`;
    b += `[${typeof expect}]`;
    pad(2, (typeof input).length - (typeof expect).length);
  } else {
    pad(4, delta);
  }
  let expected = paint("green", "++" + b + "(Expected)");
  let actual = paint("red", "--" + a + "(Actual)");
  return `${expected}\n${actual}\n`;
}

/**
 * Align nested object keys without mutating either side, e.g. `sort({ b: 2, a:
 * 1 }, { a: 1 })`.
 */
export function sort(input: unknown, expect: unknown): unknown {
  let seen = new Map<object, unknown>();
  function align(value: unknown, other: unknown): unknown {
    if (!object(value)) return value;
    if (seen.has(value)) return seen.get(value);
    if (Array.isArray(value)) {
      let copy: unknown[] = [];
      seen.set(value, copy);
      for (let [index, item] of value.entries())
        copy.push(align(item, Array.isArray(other) ? other[index] : undefined));
      return copy;
    }
    if (
      value instanceof Date ||
      value instanceof RegExp ||
      value instanceof Map ||
      value instanceof Set ||
      value instanceof Error ||
      value instanceof ArrayBuffer ||
      ArrayBuffer.isView(value)
    )
      return value;
    let target: Record<PropertyKey, unknown> = object(other) ? other : {};
    let result = {};
    seen.set(value, result);
    let fields = new Set([...keys(target), ...keys(value)]);
    for (let key of fields) {
      if (Object.prototype.propertyIsEnumerable.call(value, key)) {
        Object.defineProperty(result, key, {
          value: align(
            value[key],
            Object.hasOwn(target, key) ? target[key] : undefined,
          ),
          enumerable: true,
        });
      }
    }
    return result;
  }
  return align(input, expect);
}

/** Make a JSON replacer for cycles, e.g. `JSON.stringify(value, circular())`. */
export function circular() {
  let parents: { value: object; view: object }[] = [];
  return function (this: object, key: string, value: unknown): unknown {
    if (value === undefined) return "[__VOID__]";
    if (typeof value === "number" && Number.isNaN(value)) return "[__NAN__]";
    if (typeof value === "bigint") return String(value);
    if (typeof value === "function") return "[Function]";
    if (typeof value === "symbol" || value instanceof RegExp)
      return String(value);
    if (!object(value)) return value;
    while (parents.length && parents.at(-1)?.view !== this) parents.pop();
    if (parents.some((item) => item.value === value)) return "[Circular]";
    let view = display(value);
    parents.push({ value, view });
    return view;
  };
}

function display(value: object) {
  if (value instanceof Map) return { Map: [...value] };
  if (value instanceof Set) return { Set: [...value] };
  if (value instanceof Error) {
    let { name, message, cause } = value;
    return cause === undefined ? { name, message } : { name, message, cause };
  }
  if (value instanceof ArrayBuffer)
    return { ArrayBuffer: [...new Uint8Array(value)] };
  if (value instanceof DataView)
    return {
      DataView: [
        ...new Uint8Array(value.buffer, value.byteOffset, value.byteLength),
      ],
    };
  return value;
}

/** Format values for a diff, e.g. `stringify({ missing: undefined })`. */
export function stringify(input: unknown): string {
  let parents = new Set<object>();
  function print(value: unknown, indent: string): string {
    if (typeof value === "string") return JSON.stringify(value);
    if (typeof value === "function") return "[Function]";
    if (typeof value === "bigint") return `${value}n`;
    if (!object(value) || value instanceof RegExp) return String(value);
    if (value instanceof Date)
      return Number.isNaN(+value) ? "Invalid Date" : value.toISOString();
    if (parents.has(value)) return "[Circular]";
    parents.add(value);
    let next = indent + "  ";
    let parts: string[] = [];
    let view = display(value);
    if (Array.isArray(view)) {
      for (let item of view) parts.push(print(item, next));
    } else if (object(view)) {
      for (let key of keys(view)) {
        let label =
          typeof key === "symbol" ? `[${String(key)}]` : JSON.stringify(key);
        parts.push(label + ": " + print(view[key], next));
      }
    }
    parents.delete(value);
    let body = parts.length
      ? "\n" + next + parts.join(",\n" + next) + "\n" + indent
      : "";
    return Array.isArray(view) ? `[${body}]` : `{${body}}`;
  }
  return print(input, "");
}

function label(value: object) {
  let prototype: object | null = Object.getPrototypeOf(value);
  return prototype?.constructor?.name ?? "[null prototype]";
}

/** Pick a diff for the values, e.g. `compare({ a: 1 }, { a: 2 })`. */
export function compare(input: unknown, expect: unknown): string {
  if (Array.isArray(input) && Array.isArray(expect))
    return arrays(input, expect);
  let a = object(input) ? stringify(sort(input, expect)) : input;
  let b = object(expect) ? stringify(expect) : expect;
  if (
    object(input) &&
    object(expect) &&
    Object.getPrototypeOf(input) !== Object.getPrototypeOf(expect)
  ) {
    a = `${label(input)} ${a}`;
    b = `${label(expect)} ${b}`;
  }
  if (
    (typeof a === "string" && a.includes("\n")) ||
    (typeof b === "string" && b.includes("\n"))
  )
    return lines(String(a), String(b));
  if (typeof a === "string" && typeof b === "string") return chars(a, b);
  return direct(a, b);
}
