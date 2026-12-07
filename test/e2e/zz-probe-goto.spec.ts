import {test, fontsLoaded} from './fixtures';

test('DEBUG-a4f2 goto hang', async ({house}) => {
  test.setTimeout(600_000);
  const pending = new Map<string, string>();
  house.page.on('request', r => pending.set(r.url(), r.resourceType()));
  house.page.on('requestfinished', r => pending.delete(r.url()));
  house.page.on('requestfailed', r => pending.delete(r.url()));
  const hangs: string[] = [];
  const times: number[] = [];
  for (let i = 0; i < 40; i++) {
    const url = new URL(house.page.url());
    url.searchParams.set('house', 'bare');
    url.searchParams.set('kit', i % 2 ? 'form' : '1');
    pending.clear();
    const t0 = Date.now();
    await house.page.goto(url.pathname + url.search, {waitUntil: 'commit'});
    const ok = await house.page
      .waitForLoadState('load', {timeout: 8000})
      .then(() => true)
      .catch(() => false);
    times.push(Date.now() - t0);
    if (!ok) {
      const info = await Promise.race([
        house.page
          .evaluate(
            () =>
              new Promise(resolve => {
                const w = window as unknown as {kit?: unknown};
                const raf = new Promise(r => requestAnimationFrame(() => r('raf-ok')));
                const state = {
                  ready: document.readyState,
                  kit: !!w.kit,
                  fonts: document.fonts.status,
                  vis: document.visibilityState,
                  res: performance.getEntriesByType('resource').length,
                };
                Promise.race([raf, new Promise(r => setTimeout(() => r('raf-none'), 2000))]).then(raf => resolve({...state, raf}));
              }),
          )
          .then(v => JSON.stringify(v)),
        new Promise<string>(r => setTimeout(() => r('evaluate-hung'), 5000)),
      ]);
      hangs.push(`#${i} after ${Date.now() - t0}ms pending=${JSON.stringify([...pending])} state=${info}`);
      // let it finish, to see whether it is only slow
      const late = await house.page.waitForLoadState('load', {timeout: 20000}).then(() => 'loaded-late', () => 'never');
      hangs.push(`   -> ${late} after ${Date.now() - t0}ms`);
    }
  }
  console.log(`DEBUG-a4f2 loads=${times.length} hangs=${hangs.filter(h => h.startsWith('#')).length} times=${times.join(',')}\n${hangs.join('\n')}`);
});
