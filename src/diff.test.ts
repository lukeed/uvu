import * as assert from "node:assert/strict";
import { stripVTControlCharacters as strip } from "node:util";
import { describe, test } from "bun:test";
import * as diff from "./diff.js";

describe("arrays", () => {
  test("should be a function", () => {
    assert.equal(typeof diff.arrays, "function");
  });

  test("should handle simple values", () => {
    assert.equal(
      strip(diff.arrays([1, 2, 3], [1, 2, 4])),
      "··[\n" +
        "····1,\n" +
        "····2,\n" +
        "Actual:\n" +
        "--··3,\n" +
        "Expected:\n" +
        "++··4,\n" +
        "··]\n",
    );
  });

  test("should handle nullish values", () => {
    assert.equal(
      strip(diff.arrays(["foo", "bar", undefined], ["foo", "bar", "baz"])),
      "··[\n" +
        '····"foo",\n' +
        '····"bar",\n' +
        "Actual:\n" +
        "--··undefined,\n" +
        "Expected:\n" +
        '++··"baz",\n' +
        "··]\n",
    );

    assert.equal(
      strip(diff.arrays([1, 2, NaN, undefined], [1, 2, null, null])),
      "··[\n" +
        "····1,\n" +
        "····2,\n" +
        "Actual:\n" +
        "--··NaN,\n" +
        "--··undefined,\n" +
        "Expected:\n" +
        "++··null,\n" +
        "++··null,\n" +
        "··]\n",
    );
  });

  test('should allow dangling "Actual" block', () => {
    assert.equal(
      strip(diff.arrays([1, 2, 3, 4], [1, 2, 4])),
      "··[\n" +
        "····1,\n" +
        "····2,\n" +
        "Actual:\n" +
        "--··3,\n" +
        "····4,\n" +
        "··]\n",
    );
  });

  test('should allow dangling "Expected" block', () => {
    assert.equal(
      strip(diff.arrays([1, 2, 4], [1, 2, 3, 4])),
      "··[\n" +
        "····1,\n" +
        "····2,\n" +
        "Expected:\n" +
        "++··3,\n" +
        "····4,\n" +
        "··]\n",
    );
  });

  // TODO: improve later
  test("should align object keys and highlight only changed lines", () => {
    let out = strip(diff.arrays([{ b: 0, a: 2 }], [{ a: 2, b: 3 }]));
    assert.deepEqual(
      out,
      '··[\n····{\n······"a":·2,\nActual:\n--····"b":·0\nExpected:\n++····"b":·3\n····}\n··]\n',
    );
    assert.match(strip(diff.arrays([[1]], [[2]])), /--····1/);
    assert.match(
      strip(diff.arrays([{ foo: 1 }, { bar: 2 }], [{ foo: 1 }])),
      /--····"bar":·2/,
    );
  });
});

// ---

describe("lines", () => {
  test("should be a function", () => {
    assert.equal(typeof diff.lines, "function");
  });

  test("should split on `\\r\\n` chars", () => {
    assert.equal(
      strip(diff.lines("foo\nbar", "foo\nbat")),
      "··foo\n" + "Actual:\n" + "--bar\n" + "Expected:\n" + "++bat\n",
    );

    assert.equal(
      strip(diff.lines("foo\r\nbar", "foo\r\nbat")),
      "··foo\n" + "Actual:\n" + "--bar\n" + "Expected:\n" + "++bat\n",
    );
  });

  test('should allow for dangling "Actual" block', () => {
    assert.equal(
      strip(diff.lines("foo\nbar\nbaz", "foo\nbaz")),
      "··foo\n" + "Actual:\n" + "--bar\n" + "··baz\n",
    );
  });

  test('should allow for dangling "Expected" block', () => {
    assert.equal(
      strip(diff.lines("foo\nbaz", "foo\nbar\nbaz")),
      "··foo\n" + "Expected:\n" + "++bar\n" + "··baz\n",
    );
  });

  test("should accept line numbers", () => {
    assert.equal(
      strip(diff.lines("foo\nbar", "foo\nbat", 1)),
      "L1 ··foo\n" + "Actual:\n" + "L2 --bar\n" + "Expected:\n" + "L2 ++bat\n",
    );
  });

  test("should handle line numbers with num-digits change", () => {
    assert.equal(
      strip(
        diff.lines(
          "1\n2\n3\n4\n5\n6\n7\n8a\n9a\n10a\n11\n12\n13",
          "1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n12\n13",
          1,
        ),
      ),
      "L01 ··1\n" +
        "L02 ··2\n" +
        "L03 ··3\n" +
        "L04 ··4\n" +
        "L05 ··5\n" +
        "L06 ··6\n" +
        "L07 ··7\n" +
        "Actual:\n" +
        "L08 --8a\n" +
        "L09 --9a\n" +
        "L10 --10a\n" +
        "Expected:\n" +
        "L08 ++8\n" +
        "L09 ++9\n" +
        "L10 ++10\n" +
        "L11 ··11\n" +
        "L12 ··12\n" +
        "L13 ··13\n",
    );
  });

  test('should track "expected" for line numbers', () => {
    assert.equal(
      strip(diff.lines("foo\nbaz", "foo\nbar\nbaz", 1)),
      "L1 ··foo\n" + "Expected:\n" + "L2 ++bar\n" + "L3 ··baz\n",
    );

    assert.equal(
      strip(diff.lines("foo\nbar\nbaz", "foo\nbaz", 1)),
      "L1 ··foo\n" + "Actual:\n" + "L2 --bar\n" + "L2 ··baz\n",
    );
  });

  test('should retain new lines ("↵") differences', () => {
    assert.equal(
      strip(diff.lines("foo\nbaz", "foo\n\n\nbaz")),
      "··foo\n" + "Expected:\n" + "++↵\n" + "++↵\n" + "··baz\n",
    );

    assert.equal(
      strip(diff.lines("foo\nbaz", "foo\n\n\nbaz", 1)),
      "L1 ··foo\n" + "Expected:\n" + "L2 ++↵\n" + "L3 ++↵\n" + "L4 ··baz\n",
    );
  });
});

// ---

describe("chars", () => {
  test("should be a function", () => {
    assert.equal(typeof diff.chars, "function");
  });

  // TODO: return nothing ?

  test('should handle `"foo"` vs `"fo"` diff', () => {
    assert.equal(
      strip(diff.chars("foo", "fo")),
      "++fo     (Expected)\n" + "--foo    (Actual)\n" + "    ^",
    );
  });

  test('should handle `"fo"` vs `"foo"` diff', () => {
    assert.equal(
      strip(diff.chars("fo", "foo")),
      "++foo    (Expected)\n" + "--fo     (Actual)\n" + "    ^",
    );
  });

  test('should handle `"foo"` vs `"bar"` diff', () => {
    assert.equal(
      strip(diff.chars("foo", "bar")),
      "++bar    (Expected)\n" + "--foo    (Actual)\n" + "  ^^^",
    );
  });

  test('should handle `"foobar"` vs `"foobaz"` diff', () => {
    assert.equal(
      strip(diff.chars("foobar", "foobaz")),
      "++foobaz    (Expected)\n" + "--foobar    (Actual)\n" + "       ^",
    );
  });

  test("should handle two `Date.toISOString()` diff", () => {
    assert.equal(
      strip(diff.chars("2019-12-23T01:26:30.092Z", "2020-06-23T01:45:31.268Z")),
      "++2020-06-23T01:45:31.268Z    (Expected)\n" +
        "--2019-12-23T01:26:30.092Z    (Actual)\n" +
        "    ^^ ^^       ^^  ^ ^^^",
    );

    assert.equal(
      strip(diff.chars("2019-12-23T01:26:30.098Z", "2020-06-23T01:45:31.268Z")),
      "++2020-06-23T01:45:31.268Z    (Expected)\n" +
        "--2019-12-23T01:26:30.098Z    (Actual)\n" +
        "    ^^ ^^       ^^  ^ ^^",
    );

    assert.equal(
      strip(diff.chars("2020-09-23T01:45:31.268Z", "2020-06-23T01:45:31.268Z")),
      "++2020-06-23T01:45:31.268Z    (Expected)\n" +
        "--2020-09-23T01:45:31.268Z    (Actual)\n" +
        "        ^",
    );
  });

  test('should handle `"help"` vs `"hello"` diff', () => {
    assert.equal(
      strip(diff.chars("help", "hello")),
      "++hello    (Expected)\n" + "--help     (Actual)\n" + "     ^^",
    );
  });

  test('should handle `"yellow"` vs `"hello"` diff', () => {
    assert.equal(
      strip(diff.chars("yellow", "hello")),
      "++hello     (Expected)\n" + "--yellow    (Actual)\n" + "  ^    ^",
    );

    assert.equal(
      strip(diff.chars("hello", "yellow")),
      "++yellow    (Expected)\n" + "--hello     (Actual)\n" + "  ^    ^",
    );
  });

  test("should handle shared prefix", () => {
    assert.equal(
      strip(diff.chars("abc123", "abc1890")),
      "++abc1890    (Expected)\n" + "--abc123     (Actual)\n" + "      ^^^",
    );

    assert.equal(
      strip(diff.chars("abc1890", "abc123")),
      "++abc123     (Expected)\n" + "--abc1890    (Actual)\n" + "      ^^^",
    );

    assert.equal(
      strip(diff.chars("abc1890", "abc1234")),
      "++abc1234    (Expected)\n" + "--abc1890    (Actual)\n" + "      ^^^",
    );
  });

  test("should handle shared suffix", () => {
    assert.equal(
      strip(diff.chars("123xyz", "00xyz")),
      "++ 00xyz    (Expected)\n" + "--123xyz    (Actual)\n" + "  ^^^",
    );

    assert.equal(
      strip(diff.chars("00xyz", "123xyz")),
      "++123xyz    (Expected)\n" + "-- 00xyz    (Actual)\n" + "  ^^^",
    );

    assert.equal(
      strip(diff.chars("000xyz", "123xyz")),
      "++123xyz    (Expected)\n" + "--000xyz    (Actual)\n" + "  ^^^",
    );
  });

  test("should handle shared middle", () => {
    assert.equal(
      strip(diff.chars("123xyz456", "789xyz000")),
      "++789xyz000    (Expected)\n" +
        "--123xyz456    (Actual)\n" +
        "  ^^^   ^^^",
    );

    assert.equal(
      strip(diff.chars("123xyz45", "789xyz000")),
      "++789xyz000    (Expected)\n" +
        "--123xyz45     (Actual)\n" +
        "  ^^^   ^^^",
    );

    assert.equal(
      strip(diff.chars("23xyz45", "789xyz000")),
      "++789xyz000    (Expected)\n" +
        "-- 23xyz45     (Actual)\n" +
        "  ^^^   ^^^",
    );
  });

  test('should print "·" character for space', () => {
    assert.equal(
      strip(diff.chars("foo bar", "foo bar baz")),
      "++foo·bar·baz    (Expected)\n" +
        "--foo·bar        (Actual)\n" +
        "         ^^^^",
    );

    assert.equal(
      strip(diff.chars("foo   bar", "foo bar")),
      "++foo·bar      (Expected)\n" + "--foo···bar    (Actual)\n" + "      ^^",
    );
  });

  test('should print "→" character for tab', () => {
    assert.equal(
      strip(diff.chars("foo bar\tbaz \t", "foo bar\tbaz \t\t bat")),
      "++foo·bar→baz·→→·bat    (Expected)\n" +
        "--foo·bar→baz·→         (Actual)\n" +
        "               ^^^^^",
    );

    assert.equal(
      strip(diff.chars("foo bar\tbaz \t\t bat", "foo bar\tbaz \t")),
      "++foo·bar→baz·→         (Expected)\n" +
        "--foo·bar→baz·→→·bat    (Actual)\n" +
        "               ^^^^^",
    );

    assert.equal(
      strip(diff.chars("foo\tbar\tbaz", "foo bar baz")),
      "++foo·bar·baz    (Expected)\n" +
        "--foo→bar→baz    (Actual)\n" +
        "     ^   ^",
    );
  });

  test("should handle empty string", () => {
    assert.equal(
      strip(diff.chars("foo bar", "")),
      "++           (Expected)\n" + "--foo·bar    (Actual)\n" + "  ^^^^^^^",
    );

    assert.equal(
      strip(diff.chars("", "foo bar")),
      "++foo·bar    (Expected)\n" + "--           (Actual)\n" + "  ^^^^^^^",
    );
  });
});

// ---

describe("direct", () => {
  test("should be a function", () => {
    assert.equal(typeof diff.direct, "function");
  });

  // TODO: return nothing ?

  test('should handle `"foo"` vs `"fo"` diff', () => {
    assert.equal(
      strip(diff.direct("foo", "fo")),
      "++fo     (Expected)\n" + "--foo    (Actual)\n",
    );
  });

  test('should handle `"fo"` vs `"foo"` diff', () => {
    assert.equal(
      strip(diff.direct("fo", "foo")),
      "++foo    (Expected)\n" + "--fo     (Actual)\n",
    );
  });

  test('should handle `"foo"` vs `"bar"` diff', () => {
    assert.equal(
      strip(diff.direct("foo", "bar")),
      "++bar    (Expected)\n" + "--foo    (Actual)\n",
    );
  });

  test("should handle `123` vs `456` diff", () => {
    assert.equal(
      strip(diff.direct(123, 456)),
      "++456    (Expected)\n" + "--123    (Actual)\n",
    );
  });

  test('should handle `123` vs `"123"` diff', () => {
    assert.equal(
      strip(diff.direct(123, "123")),
      "++123  [string]  (Expected)\n" + "--123  [number]  (Actual)\n",
    );

    assert.equal(
      strip(diff.direct("123", 123)),
      "++123  [number]  (Expected)\n" + "--123  [string]  (Actual)\n",
    );
  });

  test('should handle `12` vs `"123"` diff', () => {
    assert.equal(
      strip(diff.direct(12, "123")),
      "++123  [string]  (Expected)\n" + "--12   [number]  (Actual)\n",
    );

    assert.equal(
      strip(diff.direct("123", 12)),
      "++12   [number]  (Expected)\n" + "--123  [string]  (Actual)\n",
    );
  });

  test('should handle `null` vs `"null"` diff', () => {
    assert.equal(
      strip(diff.direct(null, "null")),
      "++null  [string]  (Expected)\n" + "--null  [object]  (Actual)\n",
    );

    assert.equal(
      strip(diff.direct("null", null)),
      "++null  [object]  (Expected)\n" + "--null  [string]  (Actual)\n",
    );
  });

  test('should handle `true` vs `"true"` diff', () => {
    assert.equal(
      strip(diff.direct(true, "true")),
      "++true  [string]   (Expected)\n" + "--true  [boolean]  (Actual)\n",
    );

    assert.equal(
      strip(diff.direct("true", true)),
      "++true  [boolean]  (Expected)\n" + "--true  [string]   (Actual)\n",
    );
  });

  test('should handle `false` vs `"true"` diff', () => {
    assert.equal(
      strip(diff.direct(false, "true")),
      "++true   [string]   (Expected)\n" + "--false  [boolean]  (Actual)\n",
    );

    assert.equal(
      strip(diff.direct("true", false)),
      "++false  [boolean]  (Expected)\n" + "--true   [string]   (Actual)\n",
    );
  });
});

// ---

describe("compare", () => {
  test("should be a function", () => {
    assert.equal(typeof diff.compare, "function");
  });

  test("should proxy `diff.arrays` for Array inputs", () => {
    assert.equal(
      strip(diff.compare([1, 2, 3], [1, 2, 4])),
      "··[\n" +
        "····1,\n" +
        "····2,\n" +
        "Actual:\n" +
        "--··3,\n" +
        "Expected:\n" +
        "++··4,\n" +
        "··]\n",
    );
  });

  test("should proxy `diff.chars` for RegExp inputs", () => {
    assert.equal(
      strip(diff.compare(/foo/g, /foobar/gi)),
      "++/foobar/gi    (Expected)\n" +
        "--/foo/g        (Actual)\n" +
        "      ^^^  ^",
    );

    assert.equal(
      strip(diff.compare(/foobar/gi, /foo/g)),
      "++/foo/g        (Expected)\n" +
        "--/foobar/gi    (Actual)\n" +
        "      ^^^  ^",
    );
  });

  test("should proxy `diff.lines` for Object inputs", () => {
    assert.equal(
      strip(diff.compare({ foo: 1 }, { foo: 2, bar: 3 })),
      "··{\n" +
        "Actual:\n" +
        '--··"foo":·1\n' +
        "Expected:\n" +
        '++··"foo":·2,\n' +
        '++··"bar":·3\n' +
        "··}\n",
    );

    assert.equal(
      strip(diff.compare({ foo: 2, bar: 3 }, { foo: 1 })),
      "··{\n" +
        "Actual:\n" +
        '--··"foo":·2,\n' +
        '--··"bar":·3\n' +
        "Expected:\n" +
        '++··"foo":·1\n' +
        "··}\n",
    );

    assert.equal(
      strip(
        diff.compare(
          { foo: 2, bar: undefined, baz: NaN },
          { foo: 1, bar: null },
        ),
      ),
      "··{\n" +
        "Actual:\n" +
        '--··"foo":·2,\n' +
        '--··"bar":·undefined,\n' +
        '--··"baz":·NaN\n' +
        "Expected:\n" +
        '++··"foo":·1,\n' +
        '++··"bar":·null\n' +
        "··}\n",
    );

    assert.equal(
      strip(
        diff.compare(
          { foo: 2, bar: null, baz: NaN },
          { foo: 2, bar: undefined, baz: NaN },
        ),
      ),
      "··{\n" +
        '····"foo":·2,\n' +
        "Actual:\n" +
        '--··"bar":·null,\n' +
        "Expected:\n" +
        '++··"bar":·undefined,\n' +
        '····"baz":·NaN\n' +
        "··}\n",
    );
  });

  test("should proxy `diff.lines` for multi-line String inputs", () => {
    assert.equal(
      strip(diff.compare("foo\nbar", "foo\nbat")),
      "··foo\n" + "Actual:\n" + "--bar\n" + "Expected:\n" + "++bat\n",
    );
  });

  test("should proxy `diff.chars` for single-line String inputs", () => {
    assert.equal(
      strip(diff.compare("foobar", "foobaz")),
      "++foobaz    (Expected)\n" + "--foobar    (Actual)\n" + "       ^",
    );
  });

  test("should proxy `diff.direct` for Number inputs", () => {
    assert.equal(
      strip(diff.compare(123, 12345)),
      "++12345    (Expected)\n" + "--123      (Actual)\n",
    );

    assert.equal(
      strip(diff.compare(123, NaN)),
      "++NaN    (Expected)\n" + "--123    (Actual)\n",
    );

    assert.equal(
      strip(diff.compare(NaN, 123)),
      "++123    (Expected)\n" + "--NaN    (Actual)\n",
    );
  });

  test("should proxy `diff.direct` for Boolean inputs", () => {
    assert.equal(
      strip(diff.compare(true, false)),
      "++false    (Expected)\n" + "--true     (Actual)\n",
    );
  });

  test("should handle string against non-type mismatch", () => {
    assert.equal(
      strip(diff.compare("foobar", null)),
      "++null    [object]  (Expected)\n" + "--foobar  [string]  (Actual)\n",
    );

    assert.equal(
      strip(diff.compare(null, "foobar")),
      "++foobar  [string]  (Expected)\n" + "--null    [object]  (Actual)\n",
    );

    assert.equal(
      strip(diff.compare("foobar", 123)),
      "++123     [number]  (Expected)\n" + "--foobar  [string]  (Actual)\n",
    );

    assert.equal(
      strip(diff.compare(123, "foobar")),
      "++foobar  [string]  (Expected)\n" + "--123     [number]  (Actual)\n",
    );

    assert.equal(
      strip(diff.compare("foobar", undefined)),
      "++undefined  [undefined]  (Expected)\n" +
        "--foobar     [string]     (Actual)\n",
    );

    assert.equal(
      strip(diff.compare(undefined, "foobar")),
      "++foobar     [string]     (Expected)\n" +
        "--undefined  [undefined]  (Actual)\n",
    );

    assert.equal(
      strip(diff.compare(NaN, undefined)),
      "++undefined  [undefined]  (Expected)\n" +
        "--NaN        [number]     (Actual)\n",
    );

    assert.equal(
      strip(diff.compare(undefined, NaN)),
      "++NaN        [number]     (Expected)\n" +
        "--undefined  [undefined]  (Actual)\n",
    );
  });

  test("should handle multi-line string against non-type mismatch", () => {
    assert.equal(
      strip(diff.compare("foo\nbar", null)),
      "Actual:\n" + "--foo\n" + "--bar\n" + "Expected:\n" + "++null\n",
    );

    assert.equal(
      strip(diff.compare(null, "foo\nbar")),
      "Actual:\n" + "--null\n" + "Expected:\n" + "++foo\n" + "++bar\n",
    );

    assert.equal(
      strip(diff.compare("foo\nbar", 123)),
      "Actual:\n" + "--foo\n" + "--bar\n" + "Expected:\n" + "++123\n",
    );

    assert.equal(
      strip(diff.compare(123, "foo\nbar")),
      "Actual:\n" + "--123\n" + "Expected:\n" + "++foo\n" + "++bar\n",
    );

    assert.equal(
      strip(diff.compare("foo\nbar", undefined)),
      "Actual:\n" + "--foo\n" + "--bar\n" + "Expected:\n" + "++undefined\n",
    );

    assert.equal(
      strip(diff.compare(undefined, "foo\nbar")),
      "Actual:\n" + "--undefined\n" + "Expected:\n" + "++foo\n" + "++bar\n",
    );
  });

  test("should handle `null` vs object", () => {
    assert.equal(
      strip(diff.compare(null, { foo: 123 })),
      "Actual:\n" +
        "--null\n" +
        "Expected:\n" +
        "++{\n" +
        '++··"foo":·123\n' +
        "++}\n",
    );

    assert.equal(
      strip(diff.compare({ foo: 123 }, null)),
      "Actual:\n" +
        "--{\n" +
        '--··"foo":·123\n' +
        "--}\n" +
        "Expected:\n" +
        "++null\n",
    );
  });

  test("should handle `undefined` vs object", () => {
    assert.equal(
      strip(diff.compare(undefined, { foo: 123 })),
      "Actual:\n" +
        "--undefined\n" +
        "Expected:\n" +
        "++{\n" +
        '++··"foo":·123\n' +
        "++}\n",
    );

    assert.equal(
      strip(diff.compare({ foo: 123 }, undefined)),
      "Actual:\n" +
        "--{\n" +
        '--··"foo":·123\n' +
        "--}\n" +
        "Expected:\n" +
        "++undefined\n",
    );
  });
});

// ---

describe("sort()", () => {
  test("should retain built-in values", () => {
    for (let value of [new Date(), /foo/, new Set(), new Map()]) {
      assert.deepEqual(diff.sort({}, value), {});
      assert.equal(diff.sort(value, {}), value);
      assert.deepEqual(diff.sort({ value }, { value }), { value });
    }
  });

  test("should align `input` to `expect` key order", () => {
    assert.deepEqual(diff.sort({ b: 2, a: 1 }, { a: 1, b: 2 }), { a: 1, b: 2 });
  });

  test("should append extra `input` keys", () => {
    assert.deepEqual(diff.sort({ c: 3, b: 2, a: 1 }, { a: 1 }), {
      a: 1,
      c: 3,
      b: 2,
    });
  });

  test("should omit missing `expect` keys", () => {
    assert.deepEqual(diff.sort({ c: 3, a: 1 }, { a: 1, b: 2, c: 3 }), {
      a: 1,
      c: 3,
    });
  });

  test("should loop through Arrays for nested sorts", () => {
    assert.deepEqual(
      diff.sort(
        [
          { a2: 2, a1: 1 },
          { b3: 3, b2: 2 },
        ],
        [
          { a1: 1, a2: 2, a3: 3 },
          { b1: 1, b2: 2, b3: 3 },
        ],
      ),
      [
        { a1: 1, a2: 2 },
        { b2: 2, b3: 3 },
      ],
    );
  });

  test("should handle nested Object sorts", () => {
    assert.deepEqual(
      diff.sort(
        {
          bar: { b: 2, a: 1 },
          foo: { c: 3, b: 2, a: 1 },
        },
        {
          foo: { b: 2, c: 3 },
          bar: { b: 2 },
        },
      ),
      {
        foo: { b: 2, c: 3, a: 1 },
        bar: { b: 2, a: 1 },
      },
    );
  });

  test("should handle Object dictionary", () => {
    let input = Object.create(null);
    let expect = Object.create(null);

    input.aaa = 123;
    input.bbb = 123;
    input.ccc = 123;

    expect.ccc = 123;
    expect.aaa = 123;
    expect.bbb = 123;

    assert.deepEqual(diff.sort(input, expect), {
      ccc: 123,
      bbb: 123,
      aaa: 123,
    });
  });
});

// ---

describe("circular", () => {
  test("should ignore non-object values", () => {
    let input = { a: 1, b: 2, c: "c", d: null };

    assert.equal(
      JSON.stringify(input, diff.circular()),
      '{"a":1,"b":2,"c":"c","d":null}',
    );
  });

  test("should retain `undefined` and `NaN` values", () => {
    let input = { a: 1, b: undefined, c: NaN };

    assert.equal(
      JSON.stringify(input, diff.circular()),
      '{"a":1,"b":"[__VOID__]","c":"[__NAN__]"}',
    );

    assert.equal(JSON.stringify(input), '{"a":1,"c":null}');
  });

  test('should replace circular references with "[Circular]" :: Object', () => {
    let input: Record<string, unknown> = { a: 1, b: 2 };
    input.self = input;

    assert.equal(
      JSON.stringify(input, diff.circular()),
      '{"a":1,"b":2,"self":"[Circular]"}',
    );

    assert.throws(() => JSON.stringify(input), TypeError);

    assert.equal(
      JSON.stringify({ aaa: input, bbb: 123 }, diff.circular()),
      '{"aaa":{"a":1,"b":2,"self":"[Circular]"},"bbb":123}',
    );
  });

  test('should replace circular references with "[Circular]" :: Array', () => {
    let input: Record<string, unknown> = { a: 1, b: 2 };
    input.self = input;

    assert.equal(
      JSON.stringify([input], diff.circular()),
      '[{"a":1,"b":2,"self":"[Circular]"}]',
    );

    assert.throws(() => JSON.stringify(input), TypeError);

    assert.equal(
      JSON.stringify([{ aaa: 1 }, { aaa: input }], diff.circular()),
      '[{"aaa":1},{"aaa":{"a":1,"b":2,"self":"[Circular]"}}]',
    );
  });
});

// ---

describe("stringify", () => {
  test("should wrap `JSON.stringify` native", () => {
    let input = { a: 1, b: 2, c: "c", d: null };

    assert.equal(diff.stringify(input), JSON.stringify(input, null, 2));
  });

  test("should retain `undefined` and `NaN` values :: Object", () => {
    assert.equal(
      diff.stringify({ a: 1, b: undefined, c: NaN }),
      '{\n  "a": 1,\n  "b": undefined,\n  "c": NaN\n}',
    );
  });

  // In ES6, array holes are treated like `undefined` values
  test("should retain `undefined` and `NaN` values :: Array", () => {
    assert.equal(
      diff.stringify([1, undefined, 2, , 3, NaN, 4, 5]),
      "[\n  1,\n  undefined,\n  2,\n  undefined,\n  3,\n  NaN,\n  4,\n  5\n]",
    );
  });

  // Not currently supporting :: Object(BigInt(3)) && Object(4n)
  test("should handle `BigInt` values correctly", () => {
    let bigint = 100n;
    assert.equal(diff.stringify(BigInt(1)), "1n");
    assert.equal(diff.stringify(bigint), "100n");
    assert.equal(diff.stringify([BigInt(1), bigint]), "[\n  1n,\n  100n\n]");
  });
});

describe("regressions", () => {
  test("distinguishes a missing final newline without adding lines", () => {
    assert.equal(
      strip(diff.lines("foo\n", "foo", 1)),
      "Actual:\nL1 --foo↵\nExpected:\nL1 ++foo\n",
    );
    assert.equal(
      strip(diff.lines("foo", "foo\r\n")),
      "Actual:\n--foo\nExpected:\n++foo␍↵\n",
    );
    assert.equal(
      strip(diff.lines("foo\n", "bar\n")),
      "Actual:\n--foo\nExpected:\n++bar\n",
    );
    assert.equal(
      strip(diff.lines("foo\n", "foo\n\n")),
      "··foo\nExpected:\n++↵\n",
    );
    assert.match(strip(diff.lines("foo\r\n", "foo\n")), /--foo␍/);
  });

  test("keeps symbol values and types", () => {
    let flag = Symbol("flag");
    for (let value of [
      diff.direct(flag, 1),
      diff.direct(1, flag),
      diff.compare(flag, 1),
    ]) {
      assert.match(strip(value), /Symbol\(flag\)\s+\[symbol\]/);
      assert.match(strip(value), /1\s+\[number\]/);
    }
    assert.match(diff.compare([1, flag], [0, flag]), /Symbol\(flag\)/);
    assert.match(diff.compare({ flag }, {}), /Symbol\(flag\)/);
    assert.match(diff.compare(flag, /abc/), /Symbol\(flag\)/);
  });

  test("shows both dates, including invalid dates", () => {
    let text = strip(diff.compare(new Date(0), new Date(1)));
    assert.match(text, /--1970-01-01T00:00:00.000Z/);
    assert.match(text, /\+\+1970-01-01T00:00:00.001Z/);
    assert.match(diff.compare(new Date(NaN), new Date(0)), /Invalid·Date/);
  });

  test("shows function properties and values", () => {
    assert.match(diff.compare({ fn() {} }, {}), /"fn":·\[Function\]/);
    assert.match(diff.compare([() => {}], []), /\[Function\]/);
  });

  test("never calls the input's hasOwnProperty or changes its prototype", () => {
    let input = {
      hasOwnProperty() {
        throw Error("unexpected call");
      },
      remaining: 2,
    };
    assert.deepEqual(diff.sort(input, { hasOwnProperty: 1 }), input);
    assert.match(diff.compare(input, {}), /remaining/);
    assert.match(
      diff.compare({ hasOwnProperty: 1 }, { hasOwnProperty: 2 }),
      /hasOwnProperty/,
    );
    assert.match(diff.compare({ ["__proto__"]: 1 }, {}), /__proto__/);
    assert.match(
      diff.compare(Object.create(null), {}),
      /null·prototype|null prototype/,
    );
  });

  test("stops at circular references but not shared objects", () => {
    let input: Record<string, unknown> = { a: 1 };
    let expected: Record<string, unknown> = { a: 2 };
    input.next = input;
    expected.next = expected;
    assert.match(diff.compare(input, expected), /\[Circular\]/);
    assert.match(diff.compare([input], []), /\[Circular\]/);
    let item = { value: 123 };
    assert.doesNotMatch(diff.stringify([item, item]), /\[Circular\]/);
    let set = new Set<unknown>();
    set.add(set);
    assert.match(diff.stringify(set), /\[Circular\]/);
  });
});

test("shows values that JSON would lose or confuse with strings", () => {
  for (let [a, b] of [
    [NaN, "[__NAN__]"],
    [Infinity, null],
    [undefined, "[__VOID__]"],
    [1n, "1"],
    [() => 0, "[Function]"],
    [Symbol("key"), "Symbol(key)"],
    [new Error("first"), new Error("second")],
    [new ArrayBuffer(1), new ArrayBuffer(2)],
  ]) {
    let text = strip(diff.compare({ value: a }, { value: b }));
    assert.match(text, /(?:Expected|Actual):/);
  }
  let item = {
    toJSON() {
      throw Error("called");
    },
  };
  assert.match(diff.compare(item, {}), /toJSON/);
  assert.match(diff.compare(Object.create(null), /a/), /null·prototype/);
});

test("does not pad a short value to the length of a huge one", () => {
  let long = "x".repeat(5000);
  assert.doesNotMatch(diff.chars(long, "a"), / {50}/);
  assert.doesNotMatch(diff.direct(1, long), / {50}/);
});
