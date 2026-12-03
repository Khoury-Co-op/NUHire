// Follows one service's logs for an `npm run all` pane. `docker compose logs -f`
// exits when its container stops or is recreated (a --watch rebuild recreates
// the API), and does nothing for a service that has not started yet, so this
// keeps following, picking up from where the last run ended.
import { spawn } from 'node:child_process';

const service = process.argv[2];
if (!service) {
  console.error('Usage: node .local/follow-logs.mjs <service>');
  process.exit(1);
}

let since = null;
let child = null;

const follow = () => {
  const range = since ? ['--since', since] : ['--tail', '200'];
  const args = [
    'compose',
    '-f',
    'compose.dev.yaml',
    'logs',
    '-f',
    '--no-log-prefix',
    ...range,
    service,
  ];
  child = spawn('docker', args, { stdio: 'inherit' });
  child.on('exit', () => {
    since = new Date().toISOString();
    setTimeout(follow, 2000);
  });
};

// Stopping the pane stops the docker process with it, rather than orphaning it.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    child?.kill(signal);
    process.exit(0);
  });
}

follow();
