import type {AddressInfo} from 'node:net';
import {test} from './fixtures';
// @ts-expect-error plain module
import {createServer} from './server.mjs';

// DEBUG-a4f2: a second navigation made about five seconds after the first, against the static server as it is (A) and with its keep-alive timeout off (B)
test('DEBUG-a4f2 second goto after five seconds', async ({house}) => {
  test.setTimeout(900_000);
  house.errors.length = 0;
  const servers = {A: createServer(), B: createServer()};
  servers.B.keepAliveTimeout = 0;
  const ports: Record<string, number> = {};
  for (const [k, s] of Object.entries(servers)) {
    await new Promise<void>(r => s.listen(0, r));
    ports[k] = (s.address() as AddressInfo).port;
  }
  const stats: Record<string, {n: number; hang: number}> = {A: {n: 0, hang: 0}, B: {n: 0, hang: 0}};
  const out: string[] = [];
  for (let i = 0; i < 30; i++) {
    for (const k of ['A', 'B']) {
      const base = `http://localhost:${ports[k]}`;
      await house.page.goto(`${base}/?house=full&lang=en&admin=1`, {timeout: 20_000}).catch(e => out.push(`first ${k}: ${String(e).split('\n')[0]}`));
      await house.page.waitForTimeout(4600 + Math.random() * 800);
      stats[k].n++;
      const t0 = Date.now();
      try {
        await house.page.goto(`${base}/?house=bare&lang=en&admin=1&kit=${i % 2 ? '1' : 'form'}`, {timeout: 12_000});
      } catch (e) {
        stats[k].hang++;
        out.push(`#${i} ${k} hang after ${Date.now() - t0}ms: ${String(e).split('\n')[0]}`);
        await house.page.goto('about:blank', {timeout: 5000}).catch(() => out.push('   about:blank also hung'));
      }
    }
  }
  for (const s of Object.values(servers)) s.close();
  console.log(`DEBUG-a4f2 ${JSON.stringify(stats)}\n${out.join('\n')}`);
});
