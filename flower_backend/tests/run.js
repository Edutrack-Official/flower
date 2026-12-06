/** Run every test file in its own process and fail if any of them fails. */
const { spawnSync } = require('child_process');
const path = require('path');

const files = ['money.test.js', 'flow.test.js'];
let failed = 0;
for (const f of files) {
  console.log(`\n=== ${f}`);
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { stdio: 'inherit' });
  if (r.status !== 0) failed++;
}
console.log(failed ? `\n${failed} test file(s) failed` : '\nAll test files passed');
process.exit(failed ? 1 : 0);
