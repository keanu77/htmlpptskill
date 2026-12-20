// 用範本現有依賴驗證離線講者視窗、雙語字幕、互動選題和雙 QR。
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const src = fileURLToPath(new URL('../skills/html-slide-deck/references/offline-build-template/', import.meta.url));
const load = createRequire(join(src, 'package.json'));
const { chromium } = load('playwright'), { PNG } = load('pngjs'), decode = load('jsqr');
const base = load('./example-stage.cjs');
const dir = mkdtempSync(join(tmpdir(), 'template-stage-'));
process.chdir(dir);
console.log('測試資料夾', dir);
for (const folder of ['styles', 'scripts']) cpSync(join(src, folder), folder, { recursive: true });
copyFileSync(join(src, 'build.js'), 'build.js');
symlinkSync(join(src, 'node_modules'), 'node_modules', 'junction');
const save = content => writeFileSync('content.js', 'module.exports = ' + JSON.stringify(content));
const build = content => { save(content); execFileSync(process.execPath, ['build.js']); };
for (const [bad, reason] of [
  [{ transcript: '不一致' }, /原稿不符/],
  [{ seconds: 0 }, /正數/],
  [{ seconds: 10 }, /遞增/],
  [{ captions: [{ at: 1, zh: '甲', en: 'A' }] }, /遞增/],
  [{ captions: [{ at: 0, zh: '甲', en: 'A' }, { at: 0, zh: '乙', en: 'B' }] }, /遞增/],
  [{ captions: [{ at: 0, zh: '甲', en: '' }] }, /zh 與 en/],
  [{ qr2: 'javascript:void(0)' }, /網址/],
]) {
  save({ slides: [{ ...base.slides[2], ...bad }] });
  assert.match(spawnSync(process.execPath, ['build.js'], { encoding: 'utf8' }).stderr, reason);
}
const sample = structuredClone(base);
const [, explorer, end] = sample.slides;
mkdirSync('assets');
const image = new PNG({ width: 300, height: 400 });
image.data.fill(190);
writeFileSync('assets/map.png', PNG.sync.write(image));
explorer.img = 'map';
Object.assign(explorer.topics[1], { x: 30, y: 22 });
end.captions[1].en = 'Text <b>only</b> & "quoted" </script>';
build(sample);
const url = pathToFileURL(join(dir, 'dist/index.html')).href;
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const errors = [];
try {
  const ctx = await b.newContext({ offline: true, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
  ctx.on('request', r => { if (/^https?:/.test(r.url())) errors.push('HTTP'); });
  ctx.on('page', tab => tab.on('pageerror', e => errors.push(e.message)));
  ctx.setDefaultTimeout(6000);
  const p = await ctx.newPage();
  const goto = async query => {
    await p.goto(url + query);
    await p.waitForFunction(() => window.Reveal?.isReady());
    await p.evaluate(() => Reveal.configure({ transition: 'none', backgroundTransition: 'none' }));
  };
  await goto('?motion=1');
  const [sp] = await Promise.all([ctx.waitForEvent('page'), p.keyboard.press('s')]);
  assert.match(await sp.locator('output').innerText(), /0:40/);
  await sp.locator('#clock').click();
  await sp.keyboard.press('t');
  assert.equal(await sp.locator('#clock').innerText(), '繼續計時');
  await sp.keyboard.press('t');
  await sp.keyboard.press('ArrowRight');
  const open = p.locator('.topic-open');
  const hub = p.locator('.deck-explore .qrcard');
  const original = await hub.boundingBox();
  await p.locator('[data-point]').click();
  assert.equal(await open.getAttribute('href'), explorer.topics[1].url);
  assert.equal(await sp.locator('#topics [aria-pressed=true]').innerText(), explorer.topics[1].label);
  await sp.locator('#topics button').last().click();
  assert.equal(await open.getAttribute('href'), explorer.topics[2].url);
  assert.equal(await hub.getAttribute('data-url'), explorer.qr);
  assert.deepEqual(await hub.boundingBox(), original);
  await p.locator('.topics nav a').first().press('Space');
  assert.equal(await open.getAttribute('href'), explorer.topics[0].url);
  await sp.keyboard.press('ArrowRight');
  const box = p.locator('.stage-captions');
  await box.waitFor();
  await p.keyboard.press('p');
  await sp.keyboard.press('.');
  assert.equal(await box.locator('[lang=en]').textContent(), end.captions[1].en);
  assert.equal(await box.locator('b').count(), 0);
  assert.match(await sp.locator('#cue').innerText(), /2 \/ 3/);
  await p.keyboard.press('c');
  assert.equal(await box.isVisible(), false);
  await sp.locator('#cc').click();
  await sp.keyboard.press(',');
  assert.equal(await box.locator('[lang=zh-Hant]').innerText(), end.captions[0].zh);
  const cards = p.locator('section.present .qrcard');
  assert.equal(await cards.count(), 2);
  const bounds = await box.boundingBox();
  assert.ok(bounds.y + bounds.height <= 720);
  for (const [i, expected] of [end.qr, end.qr2].entries()) {
    const card = cards.nth(i);
    const r = await card.boundingBox();
    assert.ok(r.y + r.height < bounds.y);
    const png = PNG.sync.read(await card.screenshot());
    assert.equal(decode(new Uint8ClampedArray(png.data), png.width, png.height)?.data, expected);
    assert.equal(await card.evaluate(el => el.closest('a').href), expected);
  }
  await p.screenshot({ path: 'closing.png' });
  await sp.screenshot({ path: 'speaker.png' });
  await sp.keyboard.press('ArrowLeft');
  assert.equal(await sp.locator('#track').isVisible(), false);
  assert.equal(await open.getAttribute('href'), explorer.topics[0].url);
  await sp.keyboard.press('ArrowRight');
  assert.equal(await box.locator('[lang=zh-Hant]').innerText(), end.captions[0].zh);
  await sp.close();
  await goto('?static&motion=1');
  assert.equal(await box.count(), 0);
  assert.equal(await p.locator('.topics nav a[role=button]').count(), 0);
  assert.equal(await p.locator('.topics nav a').nth(1).getAttribute('href'), explorer.topics[1].url);
  // 真正走過計時器的停住、恢復與結束，使用縮短的示範軌。
  build({ slides: [{ ...end, seconds: 1.6, captions: end.captions.map((c, i) => ({ ...c, at: i * 0.6 })) }] });
  await goto('?motion=1&short');
  await p.keyboard.press('p');
  await p.waitForTimeout(750);
  assert.equal(await box.locator('[lang=zh-Hant]').innerText(), end.captions[0].zh);
  await p.keyboard.press('p');
  await p.waitForFunction(zh => document.querySelector('.stage-captions [lang=zh-Hant]').textContent === zh, end.captions[2].zh);
  assert.deepEqual(errors, []);
  build(base);
  console.log('講者、計時、字幕、圖片標記、靜態連結與雙 QR 通過');
} finally { await b.close(); }
