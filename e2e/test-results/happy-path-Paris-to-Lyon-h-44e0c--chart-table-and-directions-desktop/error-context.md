# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: happy-path.spec.js >> Paris to Lyon happy path includes chart, table, and directions
- Location: tests/happy-path.spec.js:88:1

# Error details

```
Error: page.goto: net::ERR_NAME_NOT_RESOLVED at https://directionsoleil.fr/app/journey
Call log:
  - navigating to "https://directionsoleil.fr/app/journey", waiting until "load"

```

# Test source

```ts
  1   | import { test, expect } from '@playwright/test';
  2   | 
  3   | const ORIGIN = 'Paris';
  4   | const DESTINATION = 'Lyon';
  5   | 
  6   | function pad(value) {
  7   |   return String(value).padStart(2, '0');
  8   | }
  9   | 
  10  | function dayOfYear(date) {
  11  |   const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  12  |   const current = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  13  |   return Math.floor((current - start) / 86_400_000);
  14  | }
  15  | 
  16  | function getSunsetUtc(date) {
  17  |   const latitude = 48.8566;
  18  |   const longitude = 2.3522;
  19  |   const lngHour = longitude / 15;
  20  |   const t = dayOfYear(date) + ((18 - lngHour) / 24);
  21  |   const m = (0.9856 * t) - 3.289;
  22  |   let l = m + (1.916 * Math.sin(m * Math.PI / 180))
  23  |     + (0.020 * Math.sin(2 * m * Math.PI / 180)) + 282.634;
  24  |   l = (l + 360) % 360;
  25  |   let ra = Math.atan(0.91764 * Math.tan(l * Math.PI / 180)) * 180 / Math.PI;
  26  |   ra = (ra + 360) % 360;
  27  |   ra += (Math.floor(l / 90) * 90) - (Math.floor(ra / 90) * 90);
  28  |   ra /= 15;
  29  |   const sinDec = 0.39782 * Math.sin(l * Math.PI / 180);
  30  |   const cosDec = Math.cos(Math.asin(sinDec));
  31  |   const cosH = (Math.cos(90.833 * Math.PI / 180)
  32  |     - (sinDec * Math.sin(latitude * Math.PI / 180)))
  33  |     / (cosDec * Math.cos(latitude * Math.PI / 180));
  34  |   let h = (360 - Math.acos(cosH) * 180 / Math.PI) / 15;
  35  |   const ut = h + ra - (0.06571 * t) - 6.622 - lngHour;
  36  |   const normalized = (ut + 24) % 24;
  37  |   return normalized;
  38  | }
  39  | 
  40  | function getDepartureDate() {
  41  |   const parisDate = new Date();
  42  |   parisDate.setDate(parisDate.getDate() + 1);
  43  | 
  44  |   const sunsetUtcHour = getSunsetUtc(parisDate);
  45  |   const utcSunset = new Date(Date.UTC(
  46  |     parisDate.getUTCFullYear(),
  47  |     parisDate.getUTCMonth(),
  48  |     parisDate.getUTCDate(),
  49  |     Math.floor(sunsetUtcHour),
  50  |     Math.round((sunsetUtcHour % 1) * 60),
  51  |   ));
  52  | 
  53  |   const parisParts = new Intl.DateTimeFormat('en-GB', {
  54  |     timeZone: 'Europe/Paris',
  55  |     year: 'numeric',
  56  |     month: '2-digit',
  57  |     day: '2-digit',
  58  |     hour: '2-digit',
  59  |     minute: '2-digit',
  60  |     hour12: false,
  61  |   }).formatToParts(utcSunset).reduce((parts, part) => {
  62  |     if (part.type !== 'literal') parts[part.type] = part.value;
  63  |     return parts;
  64  |   }, {});
  65  | 
  66  |   const departure = new Date(Date.UTC(
  67  |     Number(parisParts.year),
  68  |     Number(parisParts.month) - 1,
  69  |     Number(parisParts.day),
  70  |     Number(parisParts.hour),
  71  |     Number(parisParts.minute),
  72  |   ));
  73  |   departure.setUTCHours(departure.getUTCHours() - 2);
  74  |   return {
  75  |     date: `${departure.getUTCFullYear()}-${pad(departure.getUTCMonth() + 1)}-${pad(departure.getUTCDate())}`,
  76  |     time: `${pad(departure.getUTCHours())}:${pad(departure.getUTCMinutes())}`,
  77  |   };
  78  | }
  79  | 
  80  | async function searchAndSelect(page, label, query, resultName) {
  81  |   const input = page.getByLabel(label);
  82  |   await input.fill(query);
  83  |   await input.press('Enter');
  84  |   await page.getByRole('radio', { name: resultName }).check();
  85  |   await page.getByRole('button', { name: 'Submit' }).click();
  86  | }
  87  | 
  88  | test('Paris to Lyon happy path includes chart, table, and directions', async ({ page }) => {
> 89  |   await page.goto('/app/journey');
      |              ^ Error: page.goto: net::ERR_NAME_NOT_RESOLVED at https://directionsoleil.fr/app/journey
  90  | 
  91  |   await searchAndSelect(page, 'Start:', ORIGIN, /Paris/);
  92  |   await searchAndSelect(page, 'Destination:', DESTINATION, /Lyon/);
  93  | 
  94  |   await page.getByLabel('Departure:').selectOption('at');
  95  |   const departure = getDepartureDate();
  96  |   await page.getByLabel('Date:').fill(departure.date);
  97  |   await page.getByLabel('Time:').fill(departure.time);
  98  | 
  99  |   await page.getByRole('link', { name: 'Continue' }).click();
  100 | 
  101 |   await expect(page.locator('#chart-container[role="img"][aria-label="Cumulative durations chart"]')).toBeVisible();
  102 |   await expect(page.locator('#chart-container canvas')).toBeVisible();
  103 |   await expect(page.locator('#sun-position-table table')).toBeVisible();
  104 |   await expect(page.locator('#sun-position-table tbody tr').first()).toBeVisible();
  105 | 
  106 |   await expect(page.getByRole('rowheader', { name: 'Without sun' })).toBeVisible();
  107 | 
  108 |   await page.getByRole('link', { name: 'Directions' }).click();
  109 |   await expect(page.locator('#directions dl dt')).not.toHaveCount(0);
  110 |   await expect(page.locator('#directions dl dd')).not.toHaveCount(0);
  111 | 
  112 |   const legDirections = page.locator('#directions dl dd');
  113 |   await expect(legDirections.first()).toContainText(/mostly|h|m/i);
  114 |   const legTexts = await legDirections.allTextContents();
  115 |   let totalMinutes = 0;
  116 |   for (const text of legTexts) {
  117 |     const hourMatch = text.match(/(\d+)h/);
  118 |     const minuteMatch = text.match(/(\d+)min/);
  119 |     if (hourMatch) totalMinutes += Number(hourMatch[1]) * 60;
  120 |     if (minuteMatch) totalMinutes += Number(minuteMatch[1]);
  121 |   }
  122 |   expect(totalMinutes).toBeGreaterThanOrEqual(180);
  123 |   expect(totalMinutes).toBeLessThanOrEqual(420);
  124 | });
  125 | 
```