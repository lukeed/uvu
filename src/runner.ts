import { enabled, paint } from "./color.js";
import * as report from "./report.js";
import { BATCH, host } from "./state.js";

import type { Scope } from "./suite.js";

/** A completed run, e.g. `let { passed, failures } = await exec()`. */
export type Result = {
  total: number;
  passed: number;
  skipped: number;
  failures: Result.Failure[];
  duration: number;
};

export namespace Result {
  /** One suite run, e.g. `let { ok, passed } = await test.run()`. */
  export type Suite = Pick<Result, "total" | "passed" | "skipped"> & {
    ok: boolean;
  };

  export type Failure = {
    file?: string;
    suite: string;
    name: string;
    message: string;
  };
}

export type Options = {
  /** Match test names, e.g. `"refresh token"` (case-insensitive) or `/^Auth /`. */
  name?: string | RegExp;
  bail?: boolean;
  quiet?: boolean;
  only?: boolean;
  skip?: boolean;
};

type File = { name: string; load: () => Promise<unknown> };
export type Batch = {
  options: Options;
  scope?: Scope;
  cancel?: () => void;
  color: boolean;
  result: Result;
  start: number;
  file?: string;
  queued: Map<Scope, () => Promise<Result.Suite>>;
  pending: Promise<Result.Suite | void>;
  done?: Promise<Result>;
};

const runtime = typeof process === "undefined" ? undefined : process;
const now = () =>
  typeof performance === "undefined" ? Date.now() : performance.now();

function interrupted() {
  if (runtime) runtime.exitCode ||= 1;
  console.error("Exiting early before testing is finished.");
}

function start(options: Options): Batch {
  runtime?.once?.("exit", interrupted);
  return (host[BATCH] = {
    options,
    color: enabled(),
    start: now(),
    result: { total: 0, passed: 0, skipped: 0, failures: [], duration: 0 },
    queued: new Map(),
    pending: Promise.resolve(),
  });
}

/** Direct files have no loader to flush them after registration. */
function current() {
  let batch = host[BATCH];
  if (batch) return batch;
  batch = start({});
  let timer = setTimeout(exec);
  batch.cancel = () => clearTimeout(timer);
  return batch;
}

export function schedule(scope: Scope, run: () => Promise<Result.Suite>) {
  current().queued.set(scope, run);
}

/** Keep suites in registration order, including top-level `await test.run()`. */
export function enqueue(
  scope: Scope,
  job: (batch: Batch) => Promise<Result.Suite>,
): Promise<Result.Suite> {
  let batch = current();
  batch.queued.delete(scope);
  let pending = batch.pending.then(async () => {
    let { result } = batch;
    if (batch.options.bail && result.failures.length)
      return { ok: false, total: 0, passed: 0, skipped: 0 };
    let summary = await job(batch);
    result.total += summary.total;
    result.passed += summary.passed;
    result.skipped += summary.skipped;
    return summary;
  });
  batch.pending = pending;
  return pending;
}

async function drain(batch: Batch) {
  while (true) {
    for (let run of batch.queued.values()) run();
    let pending = batch.pending;
    await pending;
    if (batch.pending === pending && !batch.queued.size) return batch.result;
  }
}

async function finish(batch: Batch, files?: File[]): Promise<Result> {
  let { options, result } = batch;
  try {
    if (files) {
      for (let file of files) {
        batch.file = file.name;
        batch.scope = undefined;
        if (!options.quiet)
          report.write(
            (result.total ? "\n" : "") + paint("file", file.name) + "\n",
          );
        await file.load();
        await drain(batch);
        if (options.bail && result.failures.length) break;
      }
    } else {
      await drain(batch);
    }
    result.duration = now() - batch.start;
    let { passed, skipped, total, failures } = result;
    if (failures.length && runtime) runtime.exitCode ||= 1;
    let text = `\n  Total:     ${total}\n`;
    text +=
      paint(failures.length ? "red" : "green", `  Passed:    ${passed}`) + "\n";
    text +=
      "  Skipped:   " +
      (skipped ? paint("yellow", String(skipped)) : skipped) +
      "\n";
    if (failures.length)
      text += paint("red", `  Failures:  ${failures.length}`) + "\n";
    report.write(text + `  Duration:  ${result.duration.toFixed(2)}ms\n\n`);
    return result;
  } finally {
    runtime?.off?.("exit", interrupted);
    delete host[BATCH];
  }
}

/** Wait for queued suites and get the totals, e.g. `let result = await exec()`. */
export function exec(bail = false): Promise<Result> {
  let batch = host[BATCH] ?? start({});
  batch.cancel?.();
  batch.cancel = undefined;
  if (bail) batch.options.bail = true;
  if (batch.file != null) return drain(batch);
  return (batch.done ??= finish(batch));
}

/** Strings follow `-t`; a supplied RegExp keeps its flags. */
export function pattern(name?: string | RegExp) {
  if (name === undefined) return;
  return typeof name === "string" ? new RegExp(name, "i") : new RegExp(name);
}

export async function load(files: File[], options: Options) {
  if (host[BATCH]) throw new Error("A test run is already in progress");
  let batch = start({ ...options, name: pattern(options.name) });
  return (batch.done = finish(batch, files));
}
