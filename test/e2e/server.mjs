// Static server for the end-to-end tests: /panel/* comes from dist/ (the built panel), /styles/* from src/ui/styles/ (the kit's own stylesheets, for the kit's test pages), /houses/* from test/houses/ (the made-up
// houses, plain ES modules the unit tests import too), /api/image/serve/<id>/* a made-up picture for an upload (spec 41, D9: test/e2e/wallpapers/<id>.svg, else photo.svg),
// everything else from test/e2e/ (harness.html). Started by Playwright as its web server; PORT picks the port (default 4173).
import http from 'node:http';
import {createReadStream, existsSync, statSync} from 'node:fs';
import {dirname, extname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIST = resolve(HERE, '..', '..', 'dist');
const HOUSES = resolve(HERE, '..', 'houses');
const STYLES = resolve(HERE, '..', '..', 'src', 'ui', 'styles');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.map': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
};

export function createServer() {
  return http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    // Home Assistant's image upload serves an upload at /api/image/serve/<id>/original (and its thumbnails): the harness's ids are made-up pictures
    const served = /^\/api\/image\/serve\/([\w-]+)\/[\w-]+$/.exec(u);
    const photo = served && resolve(HERE, 'wallpapers', `${served[1]}.svg`);
    const f = served
      ? existsSync(photo)
        ? photo
        : resolve(HERE, 'wallpapers', 'photo.svg')
      : u.startsWith('/panel/')
        ? resolve(DIST, '.' + u.slice(6))
        : u.startsWith('/houses/')
          ? resolve(HOUSES, '.' + u.slice(7))
          : u.startsWith('/styles/')
            ? resolve(STYLES, '.' + u.slice(7))
            : resolve(HERE, '.' + (u === '/' ? '/harness.html' : u));
    const inside = [DIST, HOUSES, STYLES, HERE].some(dir => f.startsWith(dir + '/'));
    if (!inside || !existsSync(f) || !statSync(f).isFile()) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, {'content-type': MIME[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store'});
    createReadStream(f).pipe(res);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = +(process.env.PORT || 4173);
  createServer().listen(port, () => console.log(`test house on http://localhost:${port}/ (panel from ${DIST})`));
}
