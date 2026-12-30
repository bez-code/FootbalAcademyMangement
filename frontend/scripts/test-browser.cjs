// Use the matching headless shell without changing the user's Chrome profile.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const core = path.dirname(require.resolve('playwright-core/package.json'));
const revision = require(path.join(core,'browsers.json')).browsers
  .find(item => item.name === 'chromium-headless-shell').revision;
const root = path.resolve(process.env.PLAYWRIGHT_BROWSERS_PATH || '.angular/browsers');
process.env.PLAYWRIGHT_BROWSERS_PATH = root;
function run(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], {stdio:'inherit'});
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (!process.env.CHROME_BIN) {
  const folder = path.join(root, 'chromium_headless_shell-' + revision);
  if (!fs.existsSync(folder)) run(path.join(core,'cli.js'), ['install','chromium','--only-shell']);
  const executable = fs.readdirSync(folder,{recursive:true})
    .find(file => /^(headless_shell|chrome-headless-shell)(\.exe)?$/.test(path.basename(file)));
  if (!executable) throw Error('Chromium headless shell missing in ' + folder);
  process.env.KARMA_SHELL = path.join(folder, executable);
  process.env.CHROME_BIN = process.platform === 'darwin'
    ? path.join(__dirname, 'chromium-mac.sh') : process.env.KARMA_SHELL;
}
run('node_modules/@angular/cli/bin/ng.js',['test','--watch=false','--browsers=ChromeHeadless','--progress=false']);
