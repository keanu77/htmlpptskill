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
      topics: slide.querySelectorAll('.deck-explore nav a').length,
      captions: JSON.parse(slide.dataset.captions || '[]').length,
      clips: slide.querySelectorAll('.clip-bar [data-clip]').length
    }));
  });
  const dialog = page.locator('.clip-viewer');
  const video = dialog.locator('video');
  let tested = 0;
  const moving = slides.filter(s => s.motion);
  const interactive = slides.filter(s => s.topics || s.captions);
  assert.ok(moving.length || interactive.length || slides.some(s => s.clips), '找不到進場、短片、選題或字幕，請確認輸入檔案');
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
    const current = page.locator('section.present').last();
    if (s.topics) {
      const links = current.locator('.deck-explore nav a');
      const hub = current.locator('.deck-explore .qrcard');
      const original = await hub.count() ? await hub.getAttribute('data-url') : null;
      let position;
      for (let j = 0; j < s.topics; j++) {
        const a = links.nth(j);
        await a.click();
        assert.equal(await current.locator('.topics p').textContent(), await a.getAttribute('data-question'), label + ' 選題內容');
        assert.equal(await current.locator('.topic-open').getAttribute('href'), await a.evaluate(el => el.href), label + ' 單元網址');
        assert.ok(await current.locator('.topics').evaluate(el => {
          const r = el.getBoundingClientRect();
          return el.scrollWidth <= el.clientWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1;
        }), label + ' 選題內容溢出');
        if (original) {
          assert.equal(await hub.getAttribute('data-url'), original, label + ' 總覽 QR 網址變動');
          const rect = await hub.boundingBox();
          position ??= rect;
          assert.ok(rect && Math.abs(position.y - rect.y) <= 1 && Math.abs(position.x - rect.x) <= 1,
            label + ' 切換題目時總覽 QR 移動，請縮短題目或增加預留高度');
        }
      }
    }
    if (s.captions) {
      const rows = JSON.parse(await current.getAttribute('data-captions'));
      const box = current.locator('.stage-captions');
      // 不依賴字幕播放到哪一秒。先逐句退到第一句，再逐句核對原稿和邊界。
      for (let j = 0; j < rows.length; j++) await page.keyboard.press(',');
      for (const [j, cue] of rows.entries()) {
        if (j) await page.keyboard.press('.');
        assert.equal(await box.locator('[lang=zh-Hant]').textContent(), cue.zh, label + ' 中文字幕');
        assert.equal(await box.locator('[lang=en]').textContent(), cue.en, label + ' 英文字幕');
        assert.ok(await box.evaluate(el => {
          const r = el.getBoundingClientRect();
          return el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1 &&
            r.bottom <= innerHeight + 1 && r.top >= -1;
        }), label + ' 字幕第 ' + (j + 1) + ' 句溢出，請拆句');
      }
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
      const fps = Number(await button.getAttribute('data-fps'));
      const rate = Number(await button.getAttribute('data-rate') || 1);
      assert.equal(await video.evaluate(v => v.playbackRate), rate, label + ' 播放速度');
      assert.equal(await dialog.locator('.clip-steps').isVisible(), !!fps, label + ' 逐格控制');
      if (start + 5 < duration) {
        await page.keyboard.press('ArrowRight');
        assert.ok(Math.abs(await video.evaluate(v => v.currentTime) - start - 5) < 0.25, label + ' 快轉失敗');
        await page.keyboard.press('ArrowLeft');
        assert.ok(Math.abs(await video.evaluate(v => v.currentTime) - start) < 0.25, label + ' 倒轉失敗');
      }
      if (fps && duration * fps >= 2) {
        await video.evaluate((v, fps) => { v.currentTime = 0.5 / fps; }, fps);
        for (const [key, index] of [['.', 1], [',', 0], [',', 0]]) {
          await page.keyboard.press(key);
          await page.waitForFunction(() => !document.querySelector('.clip-viewer video').seeking);
          assert.equal(await video.evaluate((v, fps) => Math.floor(v.currentTime * fps), fps), index, label + ' 逐格定位');
        }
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
  console.log('離線驗收通過，進場', moving.length, '頁，選題或字幕', interactive.length, '頁，影片', tested, '個按鈕');
} finally {
  await browser.close();
}
