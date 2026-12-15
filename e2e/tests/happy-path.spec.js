import { test, expect } from '@playwright/test';

const ORIGIN = 'Paris';
const DESTINATION = 'Lyon';

function pad(value) {
  return String(value).padStart(2, '0');
}

function dayOfYear(date) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const current = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.floor((current - start) / 86_400_000);
}

function getSunsetUtc(date) {
  const latitude = 48.8566;
  const longitude = 2.3522;
  const lngHour = longitude / 15;
  const t = dayOfYear(date) + ((18 - lngHour) / 24);
  const m = (0.9856 * t) - 3.289;
  let l = m + (1.916 * Math.sin(m * Math.PI / 180))
    + (0.020 * Math.sin(2 * m * Math.PI / 180)) + 282.634;
  l = (l + 360) % 360;
  let ra = Math.atan(0.91764 * Math.tan(l * Math.PI / 180)) * 180 / Math.PI;
  ra = (ra + 360) % 360;
  ra += (Math.floor(l / 90) * 90) - (Math.floor(ra / 90) * 90);
  ra /= 15;
  const sinDec = 0.39782 * Math.sin(l * Math.PI / 180);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosH = (Math.cos(90.833 * Math.PI / 180)
    - (sinDec * Math.sin(latitude * Math.PI / 180)))
    / (cosDec * Math.cos(latitude * Math.PI / 180));
  let h = (360 - Math.acos(cosH) * 180 / Math.PI) / 15;
  const ut = h + ra - (0.06571 * t) - 6.622 - lngHour;
  const normalized = (ut + 24) % 24;
  return normalized;
}

function getDepartureDate() {
  const parisDate = new Date();
  parisDate.setDate(parisDate.getDate() + 1);

  const sunsetUtcHour = getSunsetUtc(parisDate);
  const utcSunset = new Date(Date.UTC(
    parisDate.getUTCFullYear(),
    parisDate.getUTCMonth(),
    parisDate.getUTCDate(),
    Math.floor(sunsetUtcHour),
    Math.round((sunsetUtcHour % 1) * 60),
  ));

  const parisParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(utcSunset).reduce((parts, part) => {
    if (part.type !== 'literal') parts[part.type] = part.value;
    return parts;
  }, {});

  const departure = new Date(Date.UTC(
    Number(parisParts.year),
    Number(parisParts.month) - 1,
    Number(parisParts.day),
    Number(parisParts.hour),
    Number(parisParts.minute),
  ));
  departure.setUTCHours(departure.getUTCHours() - 2);
  return {
    date: `${departure.getUTCFullYear()}-${pad(departure.getUTCMonth() + 1)}-${pad(departure.getUTCDate())}`,
    time: `${pad(departure.getUTCHours())}:${pad(departure.getUTCMinutes())}`,
  };
}

async function searchAndSelect(page, label, query, resultName) {
  const input = page.getByLabel(label);
  await input.fill(query);
  await input.press('Enter');
  await page.getByRole('radio', { name: resultName }).check();
  await page.getByRole('button', { name: 'Submit' }).click();
}

test('Paris to Lyon happy path includes chart, table, and directions', async ({ page }) => {
  await page.goto('/app/journey');

  await searchAndSelect(page, 'Start:', ORIGIN, /Paris/);
  await searchAndSelect(page, 'Destination:', DESTINATION, /Lyon/);

  await page.getByLabel('Departure:').selectOption('at');
  const departure = getDepartureDate();
  await page.getByLabel('Date:').fill(departure.date);
  await page.getByLabel('Time:').fill(departure.time);

  await page.getByRole('link', { name: 'Continue' }).click();

  await expect(page.locator('#chart-container[role="img"][aria-label="Cumulative durations chart"]')).toBeVisible();
  await expect(page.locator('#chart-container canvas')).toBeVisible();
  await expect(page.locator('#sun-position-table table')).toBeVisible();
  await expect(page.locator('#sun-position-table tbody tr').first()).toBeVisible();

  await expect(page.getByRole('rowheader', { name: 'Without sun' })).toBeVisible();

  await page.getByRole('link', { name: 'Directions' }).click();
  await expect(page.locator('#directions dl dt')).not.toHaveCount(0);
  await expect(page.locator('#directions dl dd')).not.toHaveCount(0);

  const legDirections = page.locator('#directions dl dd');
  await expect(legDirections.first()).toContainText(/mostly|h|m/i);
  const legTexts = await legDirections.allTextContents();
  let totalMinutes = 0;
  for (const text of legTexts) {
    const hourMatch = text.match(/(\d+)h/);
    const minuteMatch = text.match(/(\d+)min/);
    if (hourMatch) totalMinutes += Number(hourMatch[1]) * 60;
    if (minuteMatch) totalMinutes += Number(minuteMatch[1]);
  }
  expect(totalMinutes).toBeGreaterThanOrEqual(180);
  expect(totalMinutes).toBeLessThanOrEqual(420);
});
