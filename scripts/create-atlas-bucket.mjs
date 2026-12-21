// One-time setup for the production Worker, never for previews or local builds.
import { execFileSync } from 'node:child_process';

const { WORKERS_CI, WORKERS_CI_BRANCH, WRANGLER_COMMAND } = process.env;
if (WORKERS_CI === '1' && WORKERS_CI_BRANCH === 'main' && WRANGLER_COMMAND === 'deploy') {
  const bucket = 'swe-ark-data';
  const wrangler = ['node_modules/wrangler/bin/wrangler.js', 'r2', 'bucket'];
  try {
    execFileSync(process.execPath, [...wrangler, 'info', bucket, '--json'], { stdio: 'pipe' });
    console.log('The atlas bucket already exists.');
  } catch (error) {
    const message = String(error.stderr) + String(error.stdout);
    if (!/\b10006\b|bucket (?:does not exist|not found)/i.test(message)) {
      console.error('Could not check the atlas bucket. Verify the Workers Builds R2 permissions.');
      process.exit(1);
    }
    execFileSync(process.execPath, [...wrangler, 'create', bucket, '--no-update-config'], { stdio: 'inherit' });
  }
}
