import { request } from '@playwright/test';
import { resetScenario } from './tests/support';

/**
 * Waits until the stack has read WireMock's feeds: incidents, cameras, the history, the towns and the
 * weather warnings.
 */
export default async function globalSetup(): Promise<void> {
  await resetScenario();
  const api = await request.newContext({
    baseURL: process.env['E2E_BASE_URL'] ?? 'https://localhost:8443',
    ignoreHTTPSErrors: true,
  });
  const ready = async (): Promise<boolean> => {
    try {
      const [incidents, cameras, coverage, towns, weather] = await Promise.all(
        [
          '/api/v1/incidents/active',
          '/api/v1/cameras',
          '/api/v1/history/coverage',
          '/api/v1/towns',
          '/api/v1/weather/warnings',
        ].map(async (path) => (await api.get(path)).json()),
      );
      return (
        incidents.features.length > 0 &&
        cameras.features.length > 0 &&
        coverage.incidents > 0 &&
        towns.length > 0 &&
        weather.warnings.length > 0
      );
    } catch {
      return false;
    }
  };
  const deadline = Date.now() + 120_000;
  while (!(await ready())) {
    if (Date.now() > deadline) {
      throw new Error('The stack has no data after two minutes: is `make e2e-up` running?');
    }
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  await api.dispose();
}
