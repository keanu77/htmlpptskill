// 由 build.js 在 Reveal.initialize 前內嵌，沒有動畫時 DOM 就是講義的最終狀態。
(() => {
  const query = new URLSearchParams(location.search);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fixed = query.has('static') || query.has('print-pdf') || query.get('view') === 'scroll' ||
    (navigator.webdriver && query.get('motion') !== '1');
  let running = [];

  function cancel() {
    running.forEach(animation => animation.cancel());
    running = [];
  }

  function enter({ currentSlide: slide }) {
    cancel();
    if (!slide?.dataset.motion || fixed || reduced.matches || Reveal.isOverview() || !Element.prototype.animate) return;
    const columns = slide.dataset.motion === 'columns';
    const explicit = slide.querySelectorAll('[data-enter]');
    const targets = columns ? slide.querySelectorAll('.deck-table :is(th,td)') :
      explicit.length ? explicit : slide.querySelectorAll(
        '.grid > .card, .deck-timeline > li, .steps > li, .ladder > .rung, .demo > .card, .flow4 > .card, .flow6 > .card, .deck-album > figure, .deck-table tbody > tr');
    const items = [...targets].filter(el => !el.closest('.fragment, aside.notes'));
    const count = columns ? slide.querySelector('.deck-table tr').cells.length : items.length;
    const gap = Math.min(190, 700 / Math.max(1, count - 1));
    items.forEach((el, index) => {
      // 同一欄的表頭和數值共用延遲，translate 保留照片既有的 transform。
      const delay = 90 + (columns ? el.cellIndex : index) * gap;
      running.push(el.animate([{ opacity: 0.08, translate: '-24px 0' }, { opacity: 1, translate: '0 0' }],
        { id: 'deck-enter', duration: 600, delay, easing: 'cubic-bezier(.2,.75,.22,1)', fill: 'backwards' }));
    });
  }
  Reveal.on('ready', enter);
  Reveal.on('slidechanged', enter);
  Reveal.on('overviewshown', cancel);
  reduced.addEventListener('change', cancel);
  window.addEventListener('beforeprint', cancel);

  const triggers = document.querySelectorAll('.clip-bar button[data-clip]');
  if (!triggers.length) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'clip-viewer';
  dialog.setAttribute('aria-labelledby', 'clip-title');
  dialog.innerHTML = '<header><h2 id="clip-title"></h2><button type="button" autofocus>回簡報</button></header>' +
    '<div class="clip-steps" hidden><button type="button">上一格</button><output></output><button type="button">下一格</button></div>' +
    '<video controls playsinline preload="none" aria-labelledby="clip-title"></video>' +
    '<p role="alert" hidden>無法播放。請確認 media 資料夾和檔案格式，或按 Esc 回到簡報。</p>';
  document.body.append(dialog);
  const video = dialog.querySelector('video');
  const error = dialog.querySelector('[role=alert]');

  const steps = dialog.querySelector('.clip-steps');
  let fps = 0;
  function showFrame() {
    if (fps && Number.isFinite(video.duration)) {
      steps.querySelector('output').textContent = '第 ' + (Math.floor(video.currentTime * fps) + 1) + ' 格';
    }
  }
  function step(delta) {
    if (!fps || !Number.isFinite(video.duration) || video.duration <= 0) return;
    video.pause();
    // 定幀率片源。定位在幀內，避開時間戳四捨五入的邊界。
    const last = Math.max(0, Math.round(video.duration * fps) - 1);
    const frame = Math.max(0, Math.min(last, Math.floor(video.currentTime * fps) + delta));
    video.currentTime = Math.min((frame + 0.5) / fps, video.duration);
    showFrame();
  }
  steps.querySelectorAll('button').forEach((b, i) => { b.onclick = () => step(i ? 1 : -1); });
  video.addEventListener('timeupdate', showFrame);
  video.addEventListener('seeked', showFrame);
  function close() {
    if (!dialog.open) return;
    video.pause();
    fps = 0;
    dialog.close();
    video.removeAttribute('src');
    video.load();
  }
  function play() {
    video.play().catch(e => {
      if (dialog.open && !['AbortError', 'NotAllowedError'].includes(e.name)) error.hidden = false;
    });
  }
  for (const button of triggers) {
    button.addEventListener('click', () => {
      if (dialog.open || Reveal.isOverview()) return;
      if (query.get('view') !== 'scroll' && !Reveal.getCurrentSlide().contains(button)) return;
      dialog.querySelector('h2').textContent = button.textContent;
      error.hidden = true;
      fps = Number(button.dataset.fps || 0);
      steps.hidden = !fps;
      steps.querySelector('output').textContent = '';
      video.defaultPlaybackRate = Number(button.dataset.rate || 1);
      video.src = button.dataset.clip;
      video.playbackRate = video.defaultPlaybackRate;
      dialog.showModal();
      play();
    });
  }
  dialog.querySelector('button').addEventListener('click', close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  video.addEventListener('error', () => { if (dialog.open && video.error) error.hidden = false; });
  video.addEventListener('ended', close);
  Reveal.on('slidechanged', close);
  document.addEventListener('visibilitychange', () => { if (document.hidden) video.pause(); });
  document.addEventListener('keydown', event => {
    if (!dialog.open) return;
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (fps && [',', '.'].includes(event.key)) {
      event.preventDefault();
      step(event.key === '.' ? 1 : -1);
    } else if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) video.paused ? play() : video.pause();
    } else if (['ArrowRight', 'ArrowLeft'].includes(event.key) && Number.isFinite(video.duration)) {
      event.preventDefault();
      const step = event.key === 'ArrowRight' ? 5 : -5;
      video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + step));
    }
  }, true);
})();
