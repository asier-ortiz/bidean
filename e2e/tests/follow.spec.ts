import { expect, test, type Locator } from '@playwright/test';
import { expectAccessible } from './support';

test('a road followed from its page shows on the home page until the list unfollows it', async ({
  page,
}) => {
  await page.goto('/es/carretera/ap-68');
  await page.getByRole('button', { name: 'Seguir', exact: true }).click();
  // Followed, the button says so and opens what can be done about it; the result is said back.
  await expect(page.getByRole('button', { name: 'Siguiendo' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(page.getByText('Sigues la AP-68')).toBeVisible();

  // The message that says so offers the road's notifications: their settings open over the page.
  // Asked for with the keyboard, by whoever the focus is kept for: a click leaves it on no button
  // in Safari, where there is then nothing for it to go back to.
  await page
    .locator('bd-live-notices')
    .getByRole('button', { name: 'Activar notificaciones' })
    .press('Enter');
  const settings = page.getByRole('dialog', { name: 'Notificaciones en este dispositivo' });
  await expect(settings).toBeVisible();
  await expectAccessible(page);
  // Escape closes them. The message's button has gone meanwhile: the focus goes to the road's own.
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  const onTheRoad = page.locator('.road-actions').getByRole('button', {
    name: 'Activar notificaciones',
  });
  await expect(onTheRoad).toBeFocused();
  // A followed road's page keeps them one press away, and gets the focus back when they close.
  await onTheRoad.press('Enter');
  await expect(settings).toBeVisible();
  await settings.getByRole('button', { name: 'Cerrar' }).click();
  await expect(settings).toBeHidden();
  await expect(onTheRoad).toBeFocused();

  await page.goto('/es/');
  const mine = page.getByRole('region', { name: 'Tus carreteras' });
  await expect(mine.getByRole('link', { name: /AP-68/ })).toBeVisible();
  // The home page offers them too, in a line that says what they are for.
  await mine.getByRole('button', { name: /Activar notificaciones/ }).click();
  await expect(settings).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  // The map draws it too, and its legend says what the line is.
  const map = page.locator('bd-live-map');
  await map.getByRole('button', { name: 'Leyenda' }).click();
  await expect(map.getByRole('list', { name: 'Leyenda del mapa' })).toContainText('Tus carreteras');
  await expectAccessible(page);

  await page.goto('/es/carreteras');
  await page.getByRole('button', { name: 'Dejar de seguir la AP-68' }).click();
  await expect(page.getByRole('button', { name: 'Seguir la AP-68' })).toBeVisible();
  // Unfollowed by mistake, it comes back at a tap.
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByRole('button', { name: 'Dejar de seguir la AP-68' })).toBeVisible();
  await page.getByRole('button', { name: 'Dejar de seguir la AP-68' }).click();
  await expect(page.getByRole('button', { name: 'Seguir la AP-68' })).toBeVisible();

  await page.goto('/es/');
  await expect(
    page.getByRole('link', { name: /Pulsa la estrella de una carretera/ }),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'Tus carreteras' })).toHaveCount(0);
});

/** From this width the home page is two columns: its lists, and the map at their side. */
const TWO_COLUMNS_FROM = 960;

/** Where a part of the page is drawn. */
async function drawn(part: Locator): Promise<{ x: number; y: number; width: number }> {
  await expect(part).toBeVisible();
  const box = await part.boundingBox();
  if (!box) {
    throw new Error('A part of the page that shows has no place on it');
  }
  return box;
}

test("whoever follows roads has them first on the home page, and the map at the lists' side where there is room", async ({
  page,
}) => {
  // Followed on an earlier visit, as the browser keeps it.
  await page.addInitScript(() => {
    if (!localStorage.getItem('bidean.roads')) {
      localStorage.setItem(
        'bidean.roads',
        JSON.stringify({ version: 3, roads: [{ road: 'AP-68' }] }),
      );
    }
  });
  await page.goto('/es/');
  const mine = page.getByRole('region', { name: 'Tus carreteras' });
  await expect(mine.getByRole('link', { name: /AP-68/ })).toBeVisible();

  const roads = await drawn(mine);
  const summary = await drawn(page.getByRole('region', { name: 'En Euskadi ahora mismo' }));
  const map = await drawn(page.locator('bd-live-map'));
  // Their roads before what is going on everywhere, on any screen.
  expect(roads.y).toBeLessThan(summary.y);
  if ((page.viewportSize()?.width ?? 0) >= TWO_COLUMNS_FROM) {
    // Two columns: the map beside the lists from the top, not under them in their column, which is
    // where the order a phone gives a follower once put it on every screen.
    expect(map.x).toBeGreaterThanOrEqual(roads.x + roads.width);
    expect(map.y).toBeLessThan(roads.y);
  } else {
    // One column: the map after both.
    expect(map.y).toBeGreaterThan(summary.y);
  }
});

test('whoever follows no road yet sees what is going on before the invitations to follow, where there is one column', async ({
  page,
}) => {
  await page.goto('/es/');
  const invitation = await drawn(
    page.getByRole('link', { name: /Pulsa la estrella de una carretera/ }),
  );
  const summary = await drawn(page.getByRole('region', { name: 'En Euskadi ahora mismo' }));
  const map = await drawn(page.locator('bd-live-map'));
  if ((page.viewportSize()?.width ?? 0) >= TWO_COLUMNS_FROM) {
    // Two columns: the invitations keep their place over the summary, and the map is at their side.
    expect(invitation.y).toBeLessThan(summary.y);
    expect(map.x).toBeGreaterThanOrEqual(summary.x + summary.width);
  } else {
    // One column: what is going on and its map come first, the invitations after.
    expect(summary.y).toBeLessThan(map.y);
    expect(map.y).toBeLessThan(invitation.y);
  }
});

/** Safari on an iPhone, which has no notifications for a web that is not on the home screen. */
const onAnIphone = ({ browserName, isMobile }: { browserName: string; isMobile: boolean }) =>
  browserName === 'webkit' && isMobile;

test('on an iPhone the settings say that notifications reach the installed web, and how to install it', async ({
  page,
  browserName,
  isMobile,
}) => {
  test.skip(!onAnIphone({ browserName, isMobile }), 'What Safari shows on an iPhone');
  await page.goto('/es/carretera/ap-68');
  await page.getByRole('button', { name: 'Seguir', exact: true }).click();
  await page
    .locator('.road-actions')
    .getByRole('button', { name: 'Activar notificaciones' })
    .click();

  const settings = page.getByRole('dialog', { name: 'Notificaciones en este dispositivo' });
  await expect(settings).toContainText(
    'En el iPhone y el iPad las notificaciones solo llegan a la web instalada',
  );
  await expect(settings).toContainText('Añadir a pantalla de inicio');
  // Nothing to fill in until then: no days, no hours, nothing to turn on.
  await expect(settings.getByRole('group')).toHaveCount(0);
  await expect(settings.getByRole('button')).toHaveCount(1);
  await expectAccessible(page);
  await settings.getByRole('button', { name: 'Cerrar' }).click();
  await expect(settings).toBeHidden();
});

test.describe('where the browser has yet to be asked about notifications', () => {
  test.skip(onAnIphone, 'An iPhone shows how to install the web instead: the test before this');
  // Playwright's own headless Chromium says notifications are blocked whatever it is granted, and
  // the settings then show that note instead of their form. A visitor's browser says "default"
  // until it is asked, and the page is told the same here.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Notification, 'permission', {
        configurable: true,
        get: () => 'default',
      });
    });
  });

  test('the notifications of a road followed one way can watch the other way on the way back', async ({
    page,
    request,
  }) => {
    const [firstTown] = (await (await request.get('/api/v1/roads/ap-68')).json()).towns;
    await page.goto('/es/carretera/ap-68');
    await page
      .getByRole('group', { name: 'Sentido' })
      .getByRole('radio', { name: `Hacia ${firstTown}` })
      .check();
    await page.getByRole('button', { name: 'Seguir', exact: true }).click();
    await page
      .locator('.road-actions')
      .getByRole('button', { name: 'Activar notificaciones' })
      .click();
    const settings = page.getByRole('dialog', { name: 'Notificaciones en este dispositivo' });

    // One pair of hours, the weekday mornings, until the way back is asked for.
    const hours = settings.getByRole('group', { name: 'Horas' });
    await expect(hours.getByLabel('Desde')).toHaveValue('07:00');
    await settings.getByLabel('Avisar también a la vuelta').check();
    await expect(settings.getByRole('group', { name: 'Ida' }).getByLabel('Hasta')).toHaveValue(
      '09:30',
    );
    const back = settings.getByRole('group', { name: 'Vuelta' });
    await expect(back.getByLabel('Desde')).toHaveValue('17:00');
    await expect(back.getByLabel('Hasta')).toHaveValue('19:30');
    // The road is followed towards one end: home is the other way, unless told otherwise.
    await expect(
      settings.getByLabel('A la vuelta, en el sentido contrario al que sigues'),
    ).toBeChecked();
    await expectAccessible(page);
  });
});

test('a road followed one way, from its page showing that way, shows so on the home page', async ({
  page,
  request,
}) => {
  // Decreasing kilometres head for the road's first town, whatever names it in the test data.
  const [firstTown] = (await (await request.get('/api/v1/roads/ap-68')).json()).towns;
  await page.goto('/es/carretera/ap-68');
  const ways = page.getByRole('group', { name: 'Sentido' });
  // "Both", by its whole name or by the short one of a narrow screen.
  await expect(ways.getByRole('radio', { name: /^(Los dos sentidos|Ambos)$/ })).toBeChecked();
  // Works towards Zaragoza, which the AP-68 heads for as its kilometres grow.
  const towardsZaragoza = page.locator('bd-incident-card').filter({ hasText: 'Sentido Zaragoza' });
  await expect(towardsZaragoza.first()).toBeVisible();

  await ways.getByRole('radio', { name: `Hacia ${firstTown}` }).check();
  await expect(towardsZaragoza).toHaveCount(0);
  await page.getByRole('button', { name: 'Seguir', exact: true }).click();
  const following = page.getByRole('button', { name: /^Siguiendo/ });
  await expect(following).toContainText(`Hacia ${firstTown}`);
  // What can be done about it opens under the button, with the way it is followed in marked.
  await following.click();
  const followedWay = page.getByRole('group', { name: 'Sentido que sigues' });
  await expect(followedWay.getByRole('button', { name: `Hacia ${firstTown}` })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await expect(followedWay).toHaveCount(0);

  await page.goto('/es/');
  const road = page
    .getByRole('region', { name: 'Tus carreteras' })
    .getByRole('link', { name: /AP-68/ });
  await expect(road).toContainText(`Hacia ${firstTown}`);

  // Both ways again.
  await page.goto('/es/carretera/ap-68');
  await following.click();
  await followedWay.getByRole('button', { name: 'Los dos sentidos' }).click();
  await expect(page.getByText('Sigues la AP-68 · Los dos sentidos')).toBeVisible();
  await expect(following).not.toContainText('Hacia');
  await page.goto('/es/');
  await expect(road).toBeVisible();
  await expect(road).not.toContainText('Hacia');
});
