// 在 repo 根目錄執行 node tests/playback.mjs。用範本的 npm 套件及 FFmpeg 合成測試素材。
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const root = fileURLToPath(new URL('../skills/html-slide-deck/', import.meta.url));
const template = join(root, 'references/offline-build-template');
const scripts = join(root, 'scripts');
const dir = mkdtempSync(join(tmpdir(), 'slides-'));
process.chdir(dir);
for (const sub of ['scripts', 'styles', 'assets', 'media']) mkdirSync(sub);
for (const file of ['build.js', 'scripts/playback.js', 'styles/base.css', 'styles/deck.css', 'styles/playback.css']) {
  copyFileSync(join(template, file), file);
}
symlinkSync(join(template, 'node_modules'), 'node_modules', 'junction');
const run = (bin, ...args) => execFileSync(bin, args, { stdio: 'inherit' });
const python = process.env.PYTHON || 'python3';
const pack = join(scripts, 'pack-playback.py');
const clip = '試播 01.webm';
const slides = [
  { type: 'table', motion: 'columns', title: '本季練習計畫', headRow: ['月份', '四月', '五月', '六月'],
    rows: [['每週次數', '2', '3', '3'], ['每次時間', '20 分鐘', '25 分鐘', '30 分鐘']] },
  { type: 'photos', title: '測試圖卡', motion: 'sequence', imgs: ['wide', 'tall'], widths: [2, 1], cap: '橫式與直式',
    clips: [{ label: '短片 A', file: clip, fps: 12, rate: 0.5 }, { label: '短片 B', file: 'second.webm' }] },
  { type: 'steps', layout: 'timeline', motion: 'sequence', title: '從準備到回顧',
    steps: [{ h: '四月', p: '設定目標' }, { h: '五月', p: '記錄進度' }, { h: '六月', p: '回顧成果' }] }
].map(s => ({ ...s, notes: s.title }));
writeFileSync('content.js', 'module.exports = ' + JSON.stringify({ slides }));
for (const [file, size] of [['wide', '480x240'], ['tall', '180x240']]) {
  run('ffmpeg', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=' + size, '-frames:v', '1', 'assets/' + file + '.png');
}
assert.match(spawnSync(process.execPath, ['build.js'], { encoding: 'utf8' }).stderr, /找不到可用的短片/);
run('ffmpeg', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=12',
  '-t', '7', '-c:v', 'libvpx', '-threads', '2', 'media/' + clip);
copyFileSync('media/' + clip, 'media/second.webm');
writeFileSync('media/unused.webm', 'unused');
run(process.execPath, 'build.js');
assert.equal(readdirSync('dist/media').length, 2);
writeFileSync('dist/media/old.mp4', 'unused');
const html = readFileSync('dist/index.html', 'utf8');
const reject = (text, reason) => {
  writeFileSync('dist/reject.html', text);
  assert.match(spawnSync(python, [pack, 'dist/reject.html', 'reject.zip'], { encoding: 'utf8' }).stderr, reason);
};
reject(html + '<button data-clip="media/missing.mp4"></button>', /短片缺漏/);
reject(html + '<button data-clip="media/..%2Foutside.mp4"></button>', /單一 MP4/);
reject(html + '<script>window.POLL_CFG={"key":null};</script>', /控場設定/);
run(python, pack, 'dist/reject.html', 'teacher.private.zip', '--speaker');
run(python, pack, 'dist/index.html', 'show.zip');
run(python, '-m', 'zipfile', '-e', 'show.zip', 'unpacked');
assert.deepEqual(readdirSync('unpacked').sort(), ['index.html', 'media']);
assert.deepEqual(readdirSync('unpacked/media').sort(), ['second.webm', clip]);
run(process.execPath, join(scripts, 'qa-playback.mjs'), 'unpacked/index.html');
// 用模擬投票確認整數上下限，並在找不到影片時檢查返回鍵。
const polls = JSON.parse(readFileSync(join(root, 'references/live-poll/worker/src/polls.json')));
polls.polls.guess.answer = 84;
writeFileSync('polls.json', JSON.stringify(polls));
writeFileSync('dist/input.html', html.replace('<section ', '<section data-poll="guess"></section><section '));
run(process.execPath, join(scripts, 'poll-slides.mjs'), 'dist/input.html', 'dist/demo.html', '--polls', 'polls.json', '--sim', '1');
run(python, pack, 'dist/demo.html', 'sim.zip');
const { chromium } = createRequire(join(template, 'package.json'))('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ offline: true });
  page.setDefaultTimeout(6000);
  await page.goto(pathToFileURL(join(dir, 'dist/demo.html')).href + '?static&motion=1');
  await page.waitForFunction(() => document.querySelector('.lp-total')?.textContent === '1');
  await page.keyboard.press('a');
  assert.match(await page.locator('.lp-answer-h').textContent(), /68–100/);
  await page.evaluate(() => {
    Reveal.configure({ transition: 'none' });
    Reveal.slide(2);
    document.querySelector('[data-clip]').dataset.clip = 'media/missing.webm';
  });
  assert.equal(await page.evaluate(() => document.getAnimations().filter(a => a.id === 'deck-enter').length), 0);
  await page.locator('.clip-bar button').first().click();
  await page.locator('.clip-viewer [role=alert]').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => Reveal.getIndices().h), 2);
  assert.equal(await page.evaluate(() => Reveal.isOverview()), false);
} finally {
  await browser.close();
}
console.log('測試資料夾', dir);
