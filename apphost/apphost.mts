import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBuilder } from './.aspire/modules/aspire.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const at = (...parts: string[]) => path.join(root, ...parts);
const ports = { api: 7071, app: 5173, siteFr: 5180, mocks: 7090 };
const origin = (port: number) => `http://localhost:${port}`;
const devStorage = 'UseDevelopmentStorage=true';

const requestedMocks = (process.env.MOCKS ?? '')
  .split(',')
  .map((value) => value.trim().toLowerCase())
  .filter(Boolean);
const knownMocks = ['maps'];
const mocked = new Set(requestedMocks.includes('all') ? knownMocks : requestedMocks);
for (const name of mocked) {
  if (!knownMocks.includes(name)) {
    throw new Error(`Unknown MOCKS entry "${name}". Expected: all, ${knownMocks.join(', ')}`);
  }
}

const builder = await createBuilder();
const apiUrl = origin(ports.api);
const appUrl = origin(ports.app);
const siteFrUrl = origin(ports.siteFr);
const mockUrl = origin(ports.mocks);
const corsOrigins = [appUrl, siteFrUrl].join(',');

const db = await builder
  .addJavaScriptApp('db', at('db'), { runScriptName: 'dev' })
  .withHttpEndpoint({ port: 10000, targetPort: 10000, isProxied: false, name: 'blob' })
  .withHttpEndpoint({ port: 10001, targetPort: 10001, isProxied: false, name: 'queue' })
  .withHttpEndpoint({ port: 10002, targetPort: 10002, isProxied: false, name: 'table' });

const mocks = mocked.has('maps')
  ? await builder
    .addJavaScriptApp('mocks', path.join(here, 'mocks'), { runScriptName: 'start' })
    .withEnvironment('PORT', String(ports.mocks))
    .withHttpEndpoint({ port: ports.mocks, targetPort: ports.mocks, isProxied: false })
    .withHttpHealthCheck({ path: '/healthz' })
    .withUrl(mockUrl, { displayText: 'Azure Maps mock' })
  : undefined;

const mapsApiKey = mocked.has('maps')
  ? 'mock'
  : await builder
      .addParameter('azure-maps-api-key', { secret: true })
      .withDescription(
        'Azure Maps subscription key used by **api** (`AZURE_MAPS_API_KEY`). Not needed with `MOCKS=maps`.',
        { enableMarkdown: true },
      );

const api = await builder
  .addExecutable('api', 'func', at('api'), [
    'host',
    'start',
    '--port',
    String(ports.api),
    '--cors',
    corsOrigins,
  ])
  .withHttpEndpoint({ port: ports.api, targetPort: ports.api, isProxied: false })
  .withHttpHealthCheck({ path: '/api/health' })
  .withUrl(`${apiUrl}/api/health`, { displayText: 'API health' })
  .withEnvironment('FUNCTIONS_WORKER_RUNTIME', 'dotnet-isolated')
  .withEnvironment('AzureWebJobsStorage', devStorage)
  .withEnvironment('FEEDBACK_STORAGE_CONNECTION_STRING', devStorage)
  .withEnvironment('AZURE_MAPS_API_KEY', mapsApiKey)
  .withEnvironment('AZURE_MAPS_BASE_URL', mocked.has('maps') ? mockUrl : 'https://atlas.microsoft.com')
  .waitFor(db);
if (mocks) {
  await api.waitFor(mocks);
}

await builder
  .addViteApp('app', at('app'), { runScriptName: 'dev:en' })
  .withArgs(['--port', String(ports.app), '--strictPort'])
  .withHttpEndpoint({ port: ports.app, targetPort: ports.app, isProxied: false })
  .withHttpHealthCheck({ path: '/' })
  .withUrl(appUrl, { displayText: 'Suno app' })
  .withEnvironment('VITE_API_URL', `${apiUrl}/api`)
  .withEnvironment('VITE_API_KEY', '')
  .withEnvironment('VITE_APP_BASE', '');

await builder
  .addViteApp('site-fr', at('site.fr'), { runScriptName: 'dev' })
  .withArgs(['--port', String(ports.siteFr), '--strictPort'])
  .withHttpEndpoint({ port: ports.siteFr, targetPort: ports.siteFr, isProxied: false })
  .withHttpHealthCheck({ path: '/' })
  .withUrl(siteFrUrl, { displayText: 'Direction Soleil site' });

await builder.build().run();
