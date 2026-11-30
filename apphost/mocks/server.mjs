import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 7090);
const configuredScenario = process.env.MAPS_SCENARIO?.trim().toLowerCase() ?? '';
const slowDelay = 2_000;

const points = [
  { latitude: 47.2184, longitude: -1.5536 },
  { latitude: 47.4784, longitude: -0.5632 },
  { latitude: 48.0061, longitude: 0.1996 },
  { latitude: 47.3941, longitude: 0.6848 },
  { latitude: 48.8566, longitude: 2.3522 },
];

const streets = ['Nantes', 'A11', 'Le Mans', 'Tours', 'A10', 'Paris'];
const scenarios = [
  'road-numbers',
  'take-exit',
  'no-route',
  'empty',
  'error',
  'slow',
  'malformed',
  'no-result',
];

function scenarioFor(text) {
  const value = `${configuredScenario} ${text}`.toLowerCase();
  return scenarios.find((scenario) => value.includes(scenario)) ?? 'default';
}

async function bodyOf(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

function instruction(index, scenario) {
  const point = points[index % points.length];
  const instruction = {
    routeOffsetInMeters: index * 100_000,
    travelTimeInSeconds: index * 3_600,
    point,
    pointIndex: index,
    instructionType: index === 0 ? 'DEPARTURE' : 'TURN',
    street: streets[index] ?? 'Road',
    roadNumbers: index === 1 ? ['A11'] : [],
    maneuver: 'TURN_LEFT',
  };
  if (scenario === 'road-numbers' && index === 1) delete instruction.street;
  if (scenario === 'take-exit' && index === 2) {
    delete instruction.street;
    instruction.roadNumbers = [];
    instruction.maneuver = 'TAKE_EXIT';
    instruction.signpostText = 'LE MANS / TOURS';
  }
  if (scenario === 'malformed') {
    delete instruction.street;
    delete instruction.roadNumbers;
    delete instruction.maneuver;
    if (index === 1) delete instruction.travelTimeInSeconds;
  }
  return instruction;
}

function v1Route(scenario) {
  if (scenario === 'no-route') return { formatVersion: '0.0.12', routes: [] };
  const instructions = scenario === 'empty'
    ? []
    : Array.from({ length: 6 }, (_, index) => instruction(index, scenario));
  return {
    formatVersion: '0.0.12',
    routes: [{ summary: {}, legs: [], sections: [], guidance: { instructions } }],
  };
}

function v2025Route(scenario) {
  if (scenario === 'no-route') return { type: 'FeatureCollection', features: [] };
  const instructions = scenario === 'empty'
    ? []
    : Array.from({ length: 6 }, (_, index) => instruction(index, scenario));
  return {
    type: 'FeatureCollection',
    features: instructions.map(({ point, ...properties }) => ({
      type: 'Feature',
      geometry: scenario === 'malformed' ? undefined : {
        type: 'Point',
        coordinates: [point.longitude, point.latitude],
      },
      properties: {
        type: 'ManeuverPoint',
        durationInSeconds: properties.travelTimeInSeconds === 0 ? 0 : 3_600,
        towardsRoadName: properties.street,
        roadNumbers: properties.roadNumbers,
        signs: properties.signpostText ? [properties.signpostText] : undefined,
        instruction: {
          maneuverType: properties.maneuver,
        },
        steps: properties.street ? [{ names: [properties.street] }] : undefined,
      },
    })),
  };
}

function geocodeResponse(query, scenario) {
  if (scenario === 'no-result') return { type: 'FeatureCollection', features: [] };
  const city = query.replace(/(?:slow|error|no-result|malformed)/gi, '').trim() || 'Paris';
  const features = [
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [2.3522, 48.8566] },
      properties: {
        type: 'Locality',
        confidence: 'High',
        address: {
          locality: city,
          countryRegion: { name: 'France', ISO: 'FR' },
          adminDistricts: [{ shortName: 'IDF' }],
          formattedAddress: `${city}, Île-de-France, France`,
        },
      },
    },
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [2.295, 48.8738] },
      properties: {
        type: 'Street',
        confidence: 'Medium',
        address: scenario === 'malformed'
          ? {}
          : { formattedAddress: `${city} Centre, France` },
      },
    },
  ];
  return { type: 'FeatureCollection', features };
}

function json(response, status, value) {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(value));
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? '/', `http://localhost:${port}`);
    if (url.pathname === '/healthz') return json(response, 200, { healthy: true });
    const body = await bodyOf(request);
    const scenario = scenarioFor(`${url.search} ${body}`);

    if (scenario === 'slow') await new Promise((resolve) => setTimeout(resolve, slowDelay));
    if (scenario === 'error') return json(response, 500, { error: 'Simulated Azure Maps error' });
    if (url.pathname === '/geocode') {
      return json(response, 200, geocodeResponse(url.searchParams.get('query') ?? '', scenario));
    }
    if (url.pathname === '/route/directions/json' && url.searchParams.get('api-version') === '1.0') {
      return json(response, 200, v1Route(scenario));
    }
    if (
      url.pathname === '/route/directions'
      && ['GET', 'POST'].includes(request.method ?? '')
      && url.searchParams.get('api-version') === '2025-01-01'
    ) {
      return json(response, 200, v2025Route(scenario));
    }
    json(response, 404, { error: 'Unknown Azure Maps endpoint or api-version' });
  } catch (error) {
    json(response, 500, { error: String(error) });
  }
});

server.listen(port, () => console.log(`Azure Maps mock listening on http://localhost:${port}`));
