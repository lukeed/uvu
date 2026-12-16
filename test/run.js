const assert = require('assert');
const { spawnSync } = require('child_process');
const { resolve } = require('path');

if (process.argv[2] === '--without-globalthis') {
	delete global.globalThis;
	const file = require.resolve('./uvu.js');
	require('../run').run([{ name: 'uvu.js', file }]).catch(error => {
		console.error(error);
		process.exitCode = 1;
	});
} else {
	const output = spawnSync(process.execPath, [
		'-r', 'esm', '-r', 'module-alias/register', __filename, '--without-globalthis'
	], { cwd: resolve(__dirname, '..'), encoding: 'utf8' });

	assert.strictEqual(output.status, 0, output.stderr);
	assert.strictEqual(output.stderr, '');
	assert.ok(/Passed:\s+3/.test(output.stdout), output.stdout);
	console.log('Runs CommonJS suites without globalThis');
}
