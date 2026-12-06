// Static checks keeping index.html, src/main.js, src/icons.js, and shipped assets in sync.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, root), 'utf8');

const html = read('index.html');
const main = read('src/main.js');
const icons = read('src/icons.js');

test('every element id referenced by src/main.js exists in index.html', () => {
  const htmlIds = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const wanted = new Set([...main.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]));
  assert.ok(wanted.size >= 20, 'expected controller to reference many element ids');
  for (const id of wanted) {
    assert.ok(htmlIds.has(id), `index.html is missing #${id}`);
  }
});

test('every data-icon and icon() call names a defined icon in src/icons.js', () => {
  const defined = new Set([...icons.matchAll(/^\s{2}(\w+): '/gm)].map((m) => m[1]));
  const used = new Set([
    ...[...html.matchAll(/data-icon="([^"]+)"/g)].map((m) => m[1]),
    ...[...main.matchAll(/icon\(([^)]+)\)/g)].flatMap((m) =>
      [...m[1].matchAll(/'(\w+)'/g)].map((n) => n[1])
    ),
  ]);
  assert.ok(used.size >= 10);
  for (const name of used) {
    assert.ok(defined.has(name), `src/icons.js has no "${name}" icon`);
  }
});

test('mobile D-pad covers all four directions', () => {
  const dirs = [...html.matchAll(/class="dpad-btn[^"]*" data-dir="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(new Set(dirs), new Set(['up', 'right', 'down', 'left']));
});

test('all shipped static assets and vendored Three.js files exist', () => {
  const required = [
    'vendor/three/three.module.min.js',
    'vendor/three/three.core.min.js',
    'vendor/three/LICENSE',
    'src/fonts/germania-one-latin-400-normal.woff2',
    'src/fonts/OFL-GermaniaOne.txt',
    'favicon.svg',
    'favicon.ico',
    'favicon-32x32.png',
    'apple-touch-icon.png',
    'icon-192.png',
    'icon-512.png',
    'og-image.png',
    'site.webmanifest',
    '_headers',
  ];
  for (const rel of required) {
    assert.ok(existsSync(new URL(rel, root)), `missing required asset: ${rel}`);
  }
});

test('canonical URL, social preview, and manifest match their shipped assets', () => {
  const canonical = html.match(/rel="canonical" href="([^"]+)"/)[1];
  const meta = (name) => html.match(
    new RegExp(`<meta (?:property|name)="${name}" content="([^"]+)"`)
  )[1];
  assert.equal(canonical, 'https://wurstgame.win/');
  assert.equal(meta('og:url'), canonical);
  assert.equal(meta('twitter:card'), 'summary_large_image');
  assert.equal(meta('twitter:image'), meta('og:image'));
  assert.equal(meta('twitter:image:alt'), meta('og:image:alt'));

  const pngDimensions = (path) => {
    const png = readFileSync(new URL(path, root));
    return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
  };
  const imageUrl = new URL(meta('og:image'));
  assert.equal(imageUrl.origin, new URL(canonical).origin);
  assert.equal(pngDimensions('.' + imageUrl.pathname),
    `${meta('og:image:width')}x${meta('og:image:height')}`);

  const stripQuery = (ref) => ref.split('?')[0];
  const manifest = JSON.parse(read(stripQuery(html.match(/rel="manifest" href="([^"]+)"/)[1])));
  for (const field of ['id', 'start_url', 'scope']) {
    assert.equal(new URL(manifest[field], canonical).href, canonical);
  }
  assert.equal(manifest.display, 'standalone');
  for (const entry of manifest.icons.filter((icon) => icon.type === 'image/png')) {
    assert.equal(pngDimensions(stripQuery(entry.src)), entry.sizes);
  }
});

test('Germania One is preloaded from the same local font used by the tavern HUD', () => {
  const preload = html.match(/<link rel="preload" href="([^"]+)" as="font" type="font\/woff2" crossorigin>/)[1];
  const css = read('src/style.css');
  assert.match(css, /@font-face\s*\{[^}]*font-family: 'Germania One'/);
  const cssPath = css.match(/src: url\('([^']+\.woff2)'\)/)[1];
  assert.equal(new URL(preload, root).href, new URL(cssPath, new URL('src/style.css', root)).href);
});
