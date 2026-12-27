import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

const WIREMOCK = process.env['WIREMOCK_URL'] ?? 'http://localhost:8089';

/** Moves the DATEX scenario of infra/wiremock/mappings/datex.json: "Started" or "accident". */
export async function setScenario(state: 'Started' | 'accident'): Promise<void> {
  const response = await fetch(`${WIREMOCK}/__admin/scenarios/live/state`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state }),
  });
  if (!response.ok) {
    throw new Error(`WireMock refused the scenario state ${state}: ${response.status}`);
  }
}

export async function resetScenario(): Promise<void> {
  await fetch(`${WIREMOCK}/__admin/scenarios/reset`, { method: 'POST' });
}

/** No WCAG 2.1 A or AA violation that axe-core can find. */
export async function expectAccessible(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const violations = results.violations.map(
    (violation) =>
      `${violation.id} (${violation.impact}): ${violation.help}\n` +
      violation.nodes.map((node) => `    ${node.target.join(' ')}`).join('\n'),
  );
  expect(violations, violations.join('\n')).toEqual([]);
}

/**
 * Presses the key that takes the focus to the next stop, or back to the one before: Tab, and in
 * Safari's engine Option+Tab. There Tab alone passes over every link and button, as it does in
 * Safari until its settings say otherwise, and Option+Tab is what stops at each.
 */
export async function pressTab(page: Page, back = false): Promise<void> {
  const webkit = page.context().browser()?.browserType().name() === 'webkit';
  await page.keyboard.press(`${webkit ? 'Alt+' : ''}${back ? 'Shift+' : ''}Tab`);
}

/** Collects the page's console errors, to assert at the end of a test that there were none. */
export function consoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}
