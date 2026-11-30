import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { after, before, test } from 'node:test';

const port = 7190;
let server;

before(async () => {
  server = spawn(process.execPath, ['server.mjs'], {
    cwd: import.meta.dirname,
    env: { ...process.env, PORT: String(port), MAPS_SCENARIO: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.stdout.once('data', resolve);
  });
});

after(() => server?.kill());

test('serves geocoding results and no-result scenario', async () => {
  const response = await fetch(`http://localhost:${port}/geocode?query=Paris`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).features.length, 2);

  const empty = await fetch(`http://localhost:${port}/geocode?query=no-result`);
  assert.deepEqual((await empty.json()).features, []);
});

test('serves route v1 and v2025 contracts', async () => {
  const v1 = await fetch(`http://localhost:${port}/route/directions/json?api-version=1.0`);
  assert.equal((await v1.json()).routes[0].guidance.instructions.length, 6);

  const v2025 = await fetch(
    `http://localhost:${port}/route/directions?api-version=2025-01-01`,
    { method: 'POST', body: '{"features":[]}' },
  );
  assert.equal((await v2025.json()).features.length, 6);
});

test('serves route edge cases and upstream errors', async () => {
  const roadNumbers = await fetch(
    `http://localhost:${port}/route/directions/json?api-version=1.0&query=road-numbers`,
  );
  assert.deepEqual((await roadNumbers.json()).routes[0].guidance.instructions[1].roadNumbers, ['A11']);

  const takeExit = await fetch(
    `http://localhost:${port}/route/directions?api-version=2025-01-01&query=take-exit`,
  );
  assert.equal(
    (await takeExit.json()).features[2].properties.signs[0],
    'LE MANS / TOURS',
  );

  const noRoute = await fetch(
    `http://localhost:${port}/route/directions/json?api-version=1.0&query=no-route`,
  );
  assert.deepEqual((await noRoute.json()).routes, []);

  const error = await fetch(`http://localhost:${port}/geocode?query=error`);
  assert.equal(error.status, 500);
});

test('serves empty, malformed, and slow scenarios', async () => {
  const empty = await fetch(
    `http://localhost:${port}/route/directions?api-version=2025-01-01&query=empty`,
  );
  assert.deepEqual((await empty.json()).features, []);

  const malformed = await fetch(
    `http://localhost:${port}/route/directions?api-version=2025-01-01&query=malformed`,
  );
  assert.equal((await malformed.json()).features[0].geometry, undefined);

  const started = Date.now();
  const slow = await fetch(`http://localhost:${port}/geocode?query=slow`);
  assert.equal(slow.status, 200);
  assert.ok(Date.now() - started >= 1_900);
});
