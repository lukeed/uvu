import { suite } from 'uvu';
import * as assert from 'uvu/assert';
import { execFileSync } from 'child_process';
import { sep } from 'path';

const cli = suite('cli');

cli('prints the path to a test file relative to the terminal directory', () => {
	let output = execFileSync(process.execPath, [
		'-r', 'esm', '-r', 'module-alias/register', 'bin.js',
		'tests', '^math\\.js$', '--cwd', 'examples/basic', '-r', 'uvu', '--no-color'
	], { encoding: 'utf8' });
	assert.ok(output.split(/\r?\n/).includes(['.', 'examples', 'basic', 'tests', 'math.js'].join(sep)));
});

cli.run();
