import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const expo = join(root, 'node_modules', 'expo', 'bin', 'cli');

function run(label, args) {
  console.log('\n== ' + label + ' ==');
  const result = spawnSync(process.execPath, [expo, ...args], {
    cwd: root,
    env: { ...process.env, CI: '1', EXPO_OFFLINE: '1', EXPO_NO_TELEMETRY: '1' },
    stdio: 'inherit',
  });
  if (result.error) console.error(result.error.message);
  if (result.signal) console.error('Stopped by signal:', result.signal);
  return result.status === 0;
}

const outputDir = mkdtempSync(join(tmpdir(), 'honda-expo-web-'));
try {
  const compatible = run('Expo version validation', ['install', '--check']);
  const web = run('Web export', ['export', '--platform', 'web', '--max-workers', '2', '--output-dir', outputDir]);
  const summary = [
    '## Expo dependency review',
    '',
    '| Check | Result |',
    '| --- | --- |',
    '| Expo version validation (installed SDK map) | ' + (compatible ? 'Passed' : 'Not passed (advisory; see logs)') + ' |',
    '| Web export | ' + (web ? 'Passed' : 'Not passed; see logs') + ' |',
    '| Android APK / iOS native build | Not run |',
    '| Installed app test | Not run |',
    '',
    'A green job is not a merge recommendation: it means the install and web export passed. Review any Expo warning and verify a native build when the PR changes native dependencies.',
    '',
  ].join('\n');
  console.log('\n' + summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  if (!web) process.exitCode = 1;
} finally {
  rmSync(outputDir, { recursive: true, force: true });
}
