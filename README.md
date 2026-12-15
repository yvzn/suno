# suno
Direction of the sun during car trips.

The front-end is a [Preact](https://preactjs.com/) website packaged with [ViteJS](https://vitejs.dev/).

The back-end is a serverless [Azure Function app](https://docs.microsoft.com/en-us/azure/azure-functions/).

See [demo website](https://app.directionsoleil.fr/).

## Run locally

### To run the front-end locally

1. run the following commands

```bash
cd app
npm install
npm run dev
```

2. then open http://localhost:5173 in browser of choice

### To run the back-end locally

1. copy `local.settings.json.sample` to `local.settings.json`
2. update `AZURE_MAPS_API_KEY` with an API key for Azure Maps
3. run the following commands

```bash
cd api
dotnet clean && dotnet build
func host start
```

4. open http://localhost:7071 in browser of choice

## End-to-end happy path

The dedicated Playwright test lives in `e2e/`. It uses English, searches for Paris
and Lyon, derives a departure that straddles sunset, and verifies the chart,
duration table, and directions.

```bash
cd e2e
npm install
npx playwright install chromium

# Run against the deployed production app
npm run test:e2e

# Run against a local Vite server (starts it automatically if needed)
npm run test:e2e:local
```

Set `E2E_BASE_URL` to override the target URL. Local runs require the app API to
be reachable; use the configured production API or start the local Azure Functions
host with `AZURE_MAPS_API_KEY` as described above.

The E2E run is intended as a manual or scheduled live-service check. It is not
currently blocking the Azure Pipelines deployment.

## Licence

[MIT License](https://choosealicense.com/licenses/mit/)

Copyright (c) 2023-2024 Yvan Razafindramanana

### Third parties

This project uses open-source, third party software:

- [ViteJS](https://github.com/vitejs/vite): MIT License, Copyright (c) 2019-present Evan You & Vite Contributors
- [Preact](https://preactjs.com/): MIT License, Copyright (c) 2015-present Jason Miller
- [preact-i18n](https://github.com/synacor/preact-i18n): BSD 3-Clause "New" or "Revised" License, Copyright (c) 2017, Synacor, Inc.
- [Chart.js](https://www.chartjs.org/): MIT License, Copyright (c) 2014-2022 Chart.js Contributors
- [Azure Function Core Tools](https://github.com/Azure/azure-functions-core-tools): MIT License, Copyright (c) .NET Foundation

This project uses graphics under Creative Commons licence:

- Icons by [Simple Icons](https://github.com/simple-icons/simple-icons): CC0 1.0 Universal
- Icons by [Remixicon](https://remixicon.com/) - Apache License 2.0
- Phone Mockups by [Flowbite](https://flowbite.com/docs/components/device-mockups/)

The website is a derivative of [Laurent Begey](https://github.com/lbegey/tw-app-tpl/)'s work: MIT License, Copyright (c) 2024 Laurent Begey

Service worker is a derivative from [Service Worker boilerplate](https://gist.github.com/cferdinandi/0d7937dc333236ba0ee60f1ba9fc0457): MIT License, (c) Chris Ferdinandi


Additional tooling:

- Favicons: [RealFaviconGenerator](https://realfavicongenerator.net/) and [Maskable​.app](https://maskable.app/)