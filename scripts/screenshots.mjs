// Retake every README screenshot: npm run build && npm run screenshots
// Serves dist/ itself, loads one mid-game position and photographs each surface. Set
// PLAYWRIGHT_CHROMIUM to use a particular browser.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const PORT = 4179;
const URL = `http://localhost:${PORT}/`;
const OUT = 'screenshots';

const units = (regular, elite = 0, special_elite = 0) => ({ regular, elite, special_elite });
const named = (faction, name) => ({ kind: 'named', faction, name });
const generic = (faction) => ({ kind: 'generic', faction });
const legion = (faction, area, u, leaders = [], deploymentTokens = 0) => ({ faction, area, units: u, leaders, deploymentTokens });

/** A busy round 3, laid over the built-in demo position. */
const position = {
  legions: [
    legion('harkonnen', 's1_11', units(3, 1), [named('harkonnen', 'Beast Rabban')]),
    legion('harkonnen', 'carthag', units(2, 1), [generic('harkonnen')]),
    legion('harkonnen', 'arrakeen', units(2, 0, 1), [generic('harkonnen')]),
    legion('harkonnen', 'north_pole', units(2)),
    legion('harkonnen', 'imperial_basin', units(1, 1)),
    legion('atreides', 'gara_kulon', units(2, 1), [generic('atreides')]),
    legion('atreides', 's1_5', units(3, 1), [named('atreides', 'Stilgar')]),
    legion('atreides', 'sihaya_ridge', units(1), [named('atreides', 'Lady Jessica')], 1),
    legion('atreides', 'habbanya_ridge', units(0), [], 2),
  ],
  vehicles: [{ type: 'harvester', location: 's3_4' }, { type: 'harvester', location: 's1_2' }],
  wormsigns: [{ area: 's1_10' }, { area: 's3_1' }, { area: 's4_1' }],
  sandworms: [{ area: 's2_1' }],
};

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-server.pid); } catch { /* already gone */ } };
for (let i = 0; ; i++) {
  if (await fetch(URL).then((r) => r.ok, () => false)) break;
  if (i > 50) { stop(); throw new Error('vite preview did not start — run npm run build first'); }
  await new Promise((r) => setTimeout(r, 200));
}

const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {});

/** A fresh visitor's page; `patch` is laid over the demo position (null: the opening screen). */
async function open(patch, { phone = false, settings = {} } = {}) {
  const ctx = await browser.newContext(phone
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { throw e; });
  await page.goto(URL);
  if (patch) {
    await page.evaluate((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, { 'dwfa.v2.welcomed': 'yes', ...settings });
    await page.reload();
    await page.waitForFunction(() => localStorage.getItem('dwfa.state.v1'));
    // Written as the next page starts, so the running app cannot save over it.
    const json = await page.evaluate((p) => JSON.stringify({ ...JSON.parse(localStorage.getItem('dwfa.state.v1')), ...p }), patch);
    await page.addInitScript((j) => { if (!sessionStorage.getItem('shot')) { sessionStorage.setItem('shot', '1'); localStorage.setItem('dwfa.state.v1', j); } }, json);
    await page.reload();
  }
  await page.waitForTimeout(900);
  return page;
}
async function shot(page, name, clip) {
  await page.waitForTimeout(700); // let the camera and sheets settle
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 82, clip });
  console.log(name);
}
async function sheet(page, name, key) {
  const dock = page.locator('.dock').getByRole('button', { name, exact: true });
  if (await dock.isVisible()) return dock.click();
  const row = page.getByTestId(`menu-${key}`);
  if ((await row.getAttribute('aria-expanded')) !== 'true') await row.click();
  await page.getByTestId(`menu-${key}-full`).click();
}
const tapArea = (page, id) => page.locator(`path[data-area="${id}"]`).dispatchEvent('click');
const hkTurn = { ...position, actionTurn: 'harkonnen' };
const atTurn = { ...position, actionTurn: 'atreides' };

try {
  let p = await open(hkTurn);
  await shot(p, 'stage');
  await p.locator('.g-dice').getByRole('button', { name: 'Deployment' }).click();
  await shot(p, 'directive');

  p = await open(hkTurn);
  await p.locator('.g-dice').getByRole('button', { name: 'Strategy' }).click();
  await p.locator('.dc-battle').click();
  await p.getByRole('button', { name: 'Rank 2' }).click();
  await p.getByRole('button', { name: /Begin battle/ }).click();
  await shot(p, 'battle', { x: 0, y: 0, width: 1280, height: 640 });

  p = await open(atTurn);
  await p.getByTestId('at-open').click();
  await shot(p, 'your-turn');
  await p.getByTestId('at-move').click();
  await tapArea(p, 's1_5');
  await shot(p, 'move');

  p = await open(atTurn);
  await tapArea(p, 'gara_kulon');
  await shot(p, 'area-sheet');

  p = await open(atTurn);
  await sheet(p, 'Atreides', 'at');
  await shot(p, 'you-sheet');

  p = await open(hkTurn);
  await sheet(p, 'Harkonnen', 'hk');
  await shot(p, 'turn-sheet');

  p = await open(hkTurn);
  await sheet(p, 'More', 'more');
  await shot(p, 'more-sheet');

  p = await open(null);
  await p.getByRole('button', { name: 'Set up a new game' }).click();
  await p.getByTestId('setup-flow').waitFor();
  await p.waitForTimeout(4000); // the "New game" toast fades
  await shot(p, 'guided-setup');

  p = await open(hkTurn, { settings: { 'dwfa.theme': 'dark' } });
  await shot(p, 'dark-mode');

  p = await open(hkTurn, { phone: true });
  await shot(p, 'mobile');
} finally {
  await browser.close();
  stop();
}
