import {test} from './fixtures';

// DEBUG-a4f2: the second navigation right after the panel's first, with and without waiting for the network to be quiet
test('DEBUG-a4f2 second goto', async ({house}) => {
  test.setTimeout(900_000);
  house.errors.length = 0;
  const pending = new Map<string, string>();
  house.page.on('request', r => pending.set(r.url(), r.resourceType()));
  house.page.on('requestfinished', r => pending.delete(r.url()));
  house.page.on('requestfailed', r => pending.delete(r.url()));
  const out: string[] = [];
  const stats = {plain: {n: 0, hang: 0}, quiet: {n: 0, hang: 0}};
  for (let i = 0; i < 80; i++) {
    const mode = i % 2 ? 'quiet' : 'plain';
    const s = stats[mode];
    await house.page.goto('/?house=full&lang=en&admin=1', {waitUntil: 'commit', timeout: 20_000}).catch(e => out.push(`first goto ${mode}: ${String(e.message).split('\n')[0]}`));
    await house.root().locator('#rail').first().waitFor({state: 'attached', timeout: 20_000}).catch(e => out.push(`rail ${mode}: ${String(e.message).split('\n')[0]}`));
    if (mode === 'quiet') await house.page.waitForLoadState('networkidle', {timeout: 20_000}).catch(() => out.push('never idle'));
    pending.clear();
    const t0 = Date.now();
    s.n++;
    try {
      await house.page.goto(`/?house=bare&lang=en&admin=1&kit=${i % 4 < 2 ? '1' : 'form'}`, {timeout: 12_000});
    } catch (e) {
      s.hang++;
      out.push(`#${i} ${mode} hang after ${Date.now() - t0}ms: ${String((e as Error).message).split('\n')[0]} pending=${JSON.stringify([...pending])}`);
      // the page is unusable now: take a fresh navigation to see whether it recovers
      await house.page.goto('about:blank', {timeout: 5000}).catch(() => out.push('   about:blank also hung'));
    }
  }
  console.log(`DEBUG-a4f2 ${JSON.stringify(stats)}\n${out.join('\n')}`);
});
