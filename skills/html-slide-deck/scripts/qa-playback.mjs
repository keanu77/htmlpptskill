// 對解壓後、可信的 HTML 跑實際動畫與媒體測試。只記錄頁碼，不輸出投票設定。
import assert from 'node:assert/strict';
import { requirePkg, launchOpts, fileUrl, waitReveal } from './resolve.mjs';

const html = process.argv[2];
if (!html) throw Error('usage: node qa-playback.mjs path/to/index.html');
const { chromium } = requirePkg('playwright');
const browser = await chromium.launch(launchOpts());
try {
  const page = await browser.newPage({ offline: true, reducedMotion: 'no-preference', serviceWorkers: 'block' });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.name));
  page.on('request', req => { if (/^https?:/.test(req.url())) errors.push('HTTP'); });
  page.on('websocket', () => errors.push('WebSocket'));
  const url = await fileUrl(html);
  await page.goto(url + '?offline&motion=1');
  await waitReveal(page, 0);
  const slides = await page.evaluate(() => {
    Reveal.configure({ transition: 'none', backgroundTransition: 'none' });
    return Reveal.getSlides().map((slide, i) => ({
      i, ...Reveal.getIndices(slide), motion: slide.dataset.motion,
      clips: slide.querySelectorAll('.clip-bar [data-clip]').length
    }));
  });
  const dialog = page.locator('.clip-viewer');
  const video = dialog.locator('video');
  let tested = 0;
  const moving = slides.filter(s => s.motion);
  assert.ok(moving.length || slides.some(s => s.clips), '找不到進場或影片按鈕，請確認輸入檔案');
  const visit = s => page.evaluate(({ h, v }) => {
    Reveal.slide(h, v || 0);
    return Reveal.getCurrentSlide().getAnimations({ subtree: true }).filter(a => a.id === 'deck-enter')
      .map(a => ({ delay: a.effect.getTiming().delay, column: a.effect.target.cellIndex }));
  }, s);
  for (const s of slides) {
    const label = '第 ' + (s.i + 1) + ' 頁';
    const timings = await visit(s);
    if (s.motion) {
      assert.ok(timings.length, label + ' 沒有進場項目');
      const delays = new Set(timings.map(t => t.delay));
      if (s.motion === 'columns') {
        const groups = new Map();
        for (const { column, delay } of timings) {
          if (groups.has(column)) assert.equal(delay, groups.get(column), label + ' 同欄延遲不一致');
          groups.set(column, delay);
        }
        assert.equal(delays.size, groups.size, label + ' 欄位未依序出現');
      } else assert.equal(delays.size, timings.length, label + ' 元素未依序出現');
    }
    for (let i = 0; i < s.clips; i++) {
      const button = page.locator('section.present .clip-bar [data-clip]').nth(i);
      await button.click();
      await dialog.waitFor();
      await page.waitForFunction(() => {
        const v = document.querySelector('.clip-viewer video');
        return v.error || (v.videoWidth && v.currentTime > 0 && !v.paused);
      });
      assert.equal(await video.evaluate(v => v.error?.code || 0), 0, label + ' 影片無法解碼');
      await page.keyboard.press('Space');
      const [paused, start, duration] = await video.evaluate(v => [v.paused, v.currentTime, v.duration]);
      assert.ok(paused && Number.isFinite(duration), label + ' 無法暫停');
      if (start + 5 < duration) {
        await page.keyboard.press('ArrowRight');
        assert.ok(Math.abs(await video.evaluate(v => v.currentTime) - start - 5) < 0.25, label + ' 快轉失敗');
        await page.keyboard.press('ArrowLeft');
        assert.ok(Math.abs(await video.evaluate(v => v.currentTime) - start) < 0.25, label + ' 倒轉失敗');
      }
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      await button.click();
      await page.waitForFunction(() => document.querySelector('.clip-viewer video').readyState >= 2);
      await video.evaluate(v => { v.currentTime = Math.max(0, v.duration - 0.35); });
      await dialog.waitFor({ state: 'hidden' });
      assert.equal(await video.getAttribute('src'), null, label + ' 關閉後影片未釋放');
      assert.equal(await page.evaluate(() => Reveal.getSlides().indexOf(Reveal.getCurrentSlide())), s.i, label + ' 返回頁碼錯誤');
      tested++;
    }
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const s of slides) assert.equal((await visit(s)).length, 0, '減少動態效果時仍有進場動畫');
  assert.deepEqual(errors, []);
  console.log('離線驗收通過，進場', moving.length, '頁，影片', tested, '個按鈕');
} finally {
  await browser.close();
}
