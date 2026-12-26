import { paint } from "./color.js";
import { message } from "./message.js";
import * as report from "./report.js";
import * as runner from "./runner.js";
import { BATCH, host } from "./state.js";

type Context = Record<string, unknown>;
type Crumbs = { __suite__: string; __test__: string };

/** Test or hook, e.g. `let setup: Callback<State> = ctx => ctx.count++`. */
export type Callback<T = Context> = (context: T & Crumbs) => unknown;

type Hook<T> = {
  (hook: Callback<T>): void;
  each(hook: Callback<T>): void;
};

/** A callable suite, e.g. `let sum: Test = suite("sum")`. */
export type Test<T = Context> = {
  (name: string, test: Callback<T>): void;
  only(name: string, test: Callback<T>): void;
  skip(name?: string, test?: Callback<T>): void;
  before: Hook<T>;
  after: Hook<T>;
  /** Flush now and get the result, e.g. `let ok = await test.run()`. */
  run(): Promise<boolean>;
};

type Handler = Callback<object>;
type Group = {
  tests: { name: string; handler: Handler; only?: boolean; skip?: boolean }[];
  skipped: string[];
  before: Handler[];
  after: Handler[];
  setup: Handler[];
  teardown: Handler[];
};

export type Scope = { state: Crumbs; next: Group };

function group(): Group {
  return {
    tests: [],
    skipped: [],
    before: [],
    after: [],
    setup: [],
    teardown: [],
  };
}

/** Create an independent suite, e.g. `let math = suite("math", { count: 0 })`. */
export function suite<T extends object = Context>(
  name?: string,
  context?: T,
): Test<T>;
export function suite(name = "", context: object = {}) {
  let local: Scope = {
    state: Object.assign(context, { __suite__: name, __test__: "" }),
    next: group(),
  };

  function scope(): Scope {
    let batch = host[BATCH];
    if (register !== test || batch?.file == null) return local;
    return (batch.scope ??= {
      state: { __suite__: "", __test__: "" },
      next: group(),
    });
  }

  function collect() {
    let current = scope();
    let jobs = current.next;
    if (!jobs.tests.length && !jobs.skipped.length)
      runner.schedule(current, run);
    return jobs;
  }

  function register(name: string, handler: Handler) {
    collect().tests.push({ name, handler });
  }
  register.only = (name: string, handler: Handler) => {
    collect().tests.push({ name, handler, only: true });
  };
  register.skip = (name?: string, handler?: Handler) => {
    if (handler)
      collect().tests.push({ name: name ?? "", handler, skip: true });
    else collect().skipped.push(name ?? "");
  };
  function hook(once: "before" | "after", each: "setup" | "teardown") {
    function add(handler: Handler) {
      scope().next[once].push(handler);
    }
    add.each = (handler: Handler) => {
      scope().next[each].push(handler);
    };
    return add;
  }
  register.before = hook("before", "setup");
  register.after = hook("after", "teardown");
  function run() {
    let current = scope();
    let { state, next: jobs } = current;
    current.next = group();
    return runner.enqueue(current, (batch) =>
      execute(name, state, jobs, batch),
    );
  }
  register.run = run;
  return register;
}

async function execute(
  name: string,
  state: Crumbs,
  jobs: Group,
  { file, options, result }: runner.Batch,
) {
  let { tests, before, after, setup, teardown } = jobs;
  let only = options.only !== false && tests.some((test) => test.only);
  let pattern = options.name;
  if (pattern) {
    let matches = (title: string) =>
      title.search(pattern) !== -1 ||
      (name !== "" && `${name} ${title}`.search(pattern) !== -1);
    tests = tests.filter((test) => matches(test.name));
    result.skipped += jobs.skipped.filter(matches).length;
    if (!tests.length) return true;
  } else {
    result.skipped += jobs.skipped.length;
  }
  let passed = 0,
    total = 0,
    errors = "";
  state.__suite__ = name;

  function fail(error: unknown, hook?: string) {
    let title = state.__test__;
    if (hook) title = title ? `${title} (${hook})` : hook;
    result.failures.push({
      file,
      suite: name,
      name: title,
      message: message(error),
    });
    errors += "\n" + report.format(title, name, error);
  }

  if (!options.quiet && name) report.write(paint("suite", ` ${name} `) + " ");
  try {
    for (let hook of before) await hook(state);
  } catch (error) {
    fail(error, "before");
  }
  let blocked = !!errors;
  for (let test of tests) {
    if (
      blocked ||
      (options.bail && errors) ||
      (only && !test.only) ||
      (test.skip && options.skip !== false)
    ) {
      result.skipped++;
      continue;
    }
    total++;
    state.__test__ = test.name;
    let count = result.failures.length;
    let phase: string | undefined = "before.each";
    try {
      for (let hook of setup) await hook(state);
      phase = undefined;
      await test.handler(state);
    } catch (error) {
      fail(error, phase);
    }
    for (let hook of teardown) {
      try {
        await hook(state);
      } catch (error) {
        fail(error, "after.each");
      }
    }
    let failed = result.failures.length !== count;
    if (!failed) passed++;
    if (!options.quiet)
      report.write(failed ? paint("red", "✘ ") : paint("gray", "• "));
  }
  state.__test__ = "";
  for (let hook of after) {
    try {
      await hook(state);
    } catch (error) {
      fail(error, "after");
    }
  }
  result.passed += passed;
  result.total += total;
  if (!options.quiet)
    report.write(
      paint(errors ? "red" : "green", `  (${passed} / ${total})`) + "\n",
    );
  else if (errors && file) report.write(paint("file", file) + "\n");
  if (errors) report.write(errors + "\n");
  return !errors;
}

/** Register tests in the default suite, e.g. `test("sum", check)`. */
export const test = suite();
