#!/usr/bin/env node
// The app's version lives in the root package.json. The api and frontend
// copies, and all three lockfiles, follow it: the frontend image is built from
// ./frontend alone, so it cannot read the root file.
//
//   npm run version:set 1.2.0   write the version into every file below
//   npm run version:check       fail, naming the file, if any copy differs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SEMVER = /^\d+\.\d+\.\d+$/;

// Every place a version is stored. A lockfile keeps it twice: at the top and
// on the root package entry.
const FILES = ['', 'api', 'frontend'].flatMap((dir) => [
  { path: join(dir, 'package.json'), holders: (json) => [json] },
  { path: join(dir, 'package-lock.json'), holders: (json) => [json, json.packages['']] },
]);

// Reads every file before anything is written, so a missing or broken file
// stops `set` without leaving the version half-applied.
function load() {
  return FILES.map(({ path, holders }) => {
    const json = JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
    return { path, json, holders: holders(json) };
  });
}

function set(version) {
  if (!SEMVER.test(version)) {
    console.error(`Expected a version like 1.2.0, got ${JSON.stringify(version)}.`);
    process.exit(1);
  }
  const files = load();
  for (const { path, json, holders } of files) {
    for (const holder of holders) holder.version = version;
    // npm writes two-space JSON with a trailing newline, so this leaves no other diff.
    writeFileSync(join(ROOT, path), `${JSON.stringify(json, null, 2)}\n`);
  }
  console.log(`Set the version to ${version} in ${files.length} files.`);
}

function check() {
  // FILES starts with the root package.json, which every other copy follows.
  const [root, ...copies] = load();
  const expected = root.json.version;
  const wrong = copies.filter(({ holders }) => holders.some((h) => h.version !== expected));
  for (const { path, holders } of wrong) {
    const found = [...new Set(holders.map((h) => h.version))].join(' and ');
    console.error(
      `::error file=${path},title=Version mismatch::${path} says ${found}, the root package.json says ${expected}. Run npm run version:set ${expected}`
    );
  }
  if (wrong.length) process.exit(1);
  console.log(`Every file says ${expected}.`);
}

const [command, arg = ''] = process.argv.slice(2);
if (command === 'set') set(arg);
else if (command === 'check') check();
else {
  console.error('Usage: node scripts/version.mjs set <x.y.z> | check');
  process.exit(1);
}
