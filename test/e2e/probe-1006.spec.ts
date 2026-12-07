// PROBE (temporary): does this engine draw a backdrop-filter blur in a screenshot?
import {test} from '@playwright/test';

for (const form of [
  'backdrop-filter: blur(28px) saturate(1.8)',
  '-webkit-backdrop-filter: blur(28px) saturate(1.8)',
  'backdrop-filter: blur(28px) saturate(1.8); -webkit-backdrop-filter: blur(28px) saturate(1.8)',
  'backdrop-filter: blur(28px)',
])
  test(`backdrop probe: ${form}`, async ({page, browserName}) => {
    await page.goto('/');
    await page.setContent(`<body style="margin:0;background:#fff">
      <div style="position:absolute;left:0;top:0;width:200px;height:100px;background:#000"></div>
      <div style="position:absolute;left:0;top:0;width:400px;height:100px;${form};background:rgba(255,255,255,0.01)"></div></body>`);
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const png = await page.screenshot({clip: {x: 0, y: 0, width: 400, height: 100}});
    const info = await page.evaluate(async b64 => {
      const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bytes], {type: 'image/png'}));
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(bmp, 0, 0);
      const row = ctx.getImageData(0, 50, 400, 1).data;
      const at = (x: number) => row[x * 4];
      return {
        x190: at(190),
        x199: at(199),
        x200: at(200),
        x210: at(210),
        x230: at(230),
        supports: CSS.supports('backdrop-filter', 'blur(1px)'),
        supportsPrefixed: CSS.supports('-webkit-backdrop-filter', 'blur(1px)'),
      };
    }, png.toString('base64'));
    console.log(`PROBE-BACKDROP ${browserName} [${form}] ${JSON.stringify(info)}`);
  });
