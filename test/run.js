import { test } from 'uvu';
import * as assert from 'uvu/assert';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import { join } from 'path';

const esm = parseInt(process.versions.node, 10) < 16 ? test.skip : test;
esm('imports the selected filename literally', () => {
	// Resolve uvu from source without requiring a dist build.
	const cwd = fs.mkdtempSync(join(__dirname, '..', '.uvu-'));
	try {
		fs.writeFileSync(join(cwd, 'package.json'), JSON.stringify({
			name: 'uvu', type: 'module',
			exports: { '.': './index.js', './diff': './diff.js' }
		}));
		for (let name of ['index.js', 'diff.js']) {
			fs.copyFileSync(join('src', name), join(cwd, name));
		}
		fs.copyFileSync('run/index.mjs', join(cwd, 'run.mjs'));
		fs.writeFileSync(join(cwd, 'suite.mjs'), 'throw Error("wrong suite")');
		fs.writeFileSync(join(cwd, 'suite.mjs#1.mjs'), `
			import { test } from 'uvu';
			test('literal', () => console.log('selected'));
			test.run();
		`);

		const output = execFileSync(process.execPath, ['--input-type=module', '-e', `
			import { run } from './run.mjs';
			import { resolve } from 'path';
			await run([{ name: 'fixture', file: resolve('suite.mjs#1.mjs') }]);
		`], { cwd, encoding: 'utf8' });
		assert.ok(output.includes('selected'));
	} finally {
		fs.rmSync(cwd, { recursive: true });
	}
});

test.run();
