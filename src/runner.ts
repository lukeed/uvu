import { paint } from "./color.js";
import * as report from "./report.js";

/** A completed run, e.g. `let { passed, failures } = await exec()`. */
export type Result = {
  total: number;
  passed: number;
  skipped: number;
  failures: Result.Failure[];
  duration: number;
};

export namespace Result {
  export type Failure = {
    file?: string;
    suite: string;
    name: string;
    message: string;
  };
}

export type Options = {
  bail?: boolean;
  quiet?: boolean;
  only?: boolean;
  skip?: boolean;
};

type File = { name: string; load: () => Promise<unknown> };
export type Batch = {
  options: Options;
  result: Result;
  start: number;
  file?: string;
  pending: Promise<boolean>;
  done?: Promise<Result>;
};

const runtime = typeof process === "undefined" ? undefined : process;
const now = () =>
  typeof performance === "undefined" ? Date.now() : performance.now();
let current: Batch | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

function interrupted() {
  if (runtime) runtime.exitCode ||= 1;
  console.error("Exiting early before testing is finished.");
}

function start(options: Options): Batch {
  runtime?.once?.("exit", interrupted);
  return (current = {
    options,
    start: now(),
    result: { total: 0, passed: 0, skipped: 0, failures: [], duration: 0 },
    pending: Promise.resolve(true),
  });
}

/** Keep suites in registration order, including top-level `await test.run()`. */
export function enqueue(
  job: (batch: Batch) => Promise<boolean>,
): Promise<boolean> {
  if (!current) timer = setTimeout(exec);
  let batch = current ?? start({});
  return (batch.pending = batch.pending.then(() => {
    if (batch.options.bail && batch.result.failures.length) return false;
    return job(batch);
  }));
}

async function drain(batch: Batch) {
  while (true) {
    let pending = batch.pending;
    await pending;
    if (batch.pending === pending) return batch.result;
  }
}

async function finish(batch: Batch, files?: File[]): Promise<Result> {
  let { options, result } = batch;
  try {
    if (files) {
      for (let file of files) {
        batch.file = file.name;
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
    current = undefined;
  }
}

/** Wait for queued suites and get the totals, e.g. `test.run(); await exec()`. */
export function exec(bail = false): Promise<Result> {
  let batch = current ?? start({});
  if (timer !== undefined) {
    clearTimeout(timer);
    timer = undefined;
  }
  if (bail) batch.options.bail = true;
  if (batch.file != null) return drain(batch);
  return (batch.done ??= finish(batch));
}

export async function load(files: File[], options: Options) {
  if (current) throw new Error("A test run is already in progress");
  let batch = start({ ...options });
  return (batch.done = finish(batch, files));
}
