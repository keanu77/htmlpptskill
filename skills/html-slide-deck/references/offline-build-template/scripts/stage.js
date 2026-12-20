// 在目前的 section 找控制項，插頁或交換頁序不需要重編快捷鍵。
(() => {
  const query = new URLSearchParams(location.search);
  if (query.has('static') || query.has('print-pdf') || query.has('receiver') ||
      query.get('view') === 'scroll' || (navigator.webdriver && query.get('motion') !== '1')) return;

  const enabled = document.body.hasAttribute('data-presenter');
  const viewer = document.querySelector('.clip-viewer');
  let speaker, slide, links = [], cues = [], line = -1, timer;
  let hidden = false, started = null, frozen = null, origin = 0, held = null;
  const now = () => frozen ?? performance.now();
  const stamp = seconds => {
    const s = Math.ceil(Math.abs(seconds));
    return (seconds < 0 ? '超時 ' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };
  const panel = () => speaker && !speaker.closed ? speaker.document : null;
  function button(parent, label, run) {
    const b = parent.ownerDocument.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.onclick = () => { b.blur(); run(); };
    parent.append(b);
    return b;
  }

  function choose(i) {
    const topic = links[i];
    if (!topic) return;
    const box = topic.closest('.deck-explore');
    links.forEach(a => a.setAttribute('aria-pressed', String(a === topic)));
    box.querySelectorAll('[data-point]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.point === i)));
    box.querySelector('h3').textContent = topic.textContent;
    box.querySelector('p').textContent = topic.dataset.question;
    box.querySelector('.topic-open').href = topic.href;
    panel()?.querySelectorAll('#topics button').forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
  }
  document.querySelectorAll('.deck-explore').forEach(box => {
    box.querySelectorAll('nav a').forEach((a, i) => {
      a.setAttribute('role', 'button');
      a.onclick = e => {
        if (e.metaKey || e.ctrlKey || Reveal.isOverview()) return;
        e.preventDefault();
        choose(i);
      };
    });
    box.querySelectorAll('[data-point]').forEach(b => {
      b.onclick = () => choose(+b.dataset.point);
    });
  });

  // Reserve the two lines before Reveal centers the slide. C hides the text
  // without shifting a QR code that an audience member might be scanning.
  for (const section of document.querySelectorAll('section[data-captions]')) {
    section.insertAdjacentHTML('beforeend', '<div class="stage-captions" role="status" aria-atomic="true">' +
      '<div lang="zh-Hant"></div><div lang="en"></div></div>');
  }
  const elapsed = () => held ?? (now() - origin) / 1000;
  function tick(force = false) {
    const d = panel();
    if (d) {
      const t = started === null ? 0 : (now() - started) / 1000;
      const output = d.querySelector('output');
      const budget = +output.dataset.total;
      const value = budget ? '剩餘 ' + stamp(budget - t) : '已用 ' + stamp(Math.floor(t));
      if (output.textContent !== value) output.textContent = value;
    }
    if (!cues.length) return;
    const t = elapsed();
    const index = cues.findLastIndex(c => c.at <= t);
    if (index !== line || force) {
      line = index;
      const cue = cues[line];
      const box = slide.querySelector('.stage-captions');
      box.style.visibility = hidden ? 'hidden' : '';
      box.querySelector('[lang=zh-Hant]').textContent = cue.zh;
      box.querySelector('[lang=en]').textContent = cue.en;
      if (d) {
        d.querySelector('#cue').textContent = (line + 1) + ' / ' + cues.length + '　' + cue.zh + '\n' + cue.en;
        d.querySelector('#cc').textContent = hidden ? '顯示字幕 C' : '隱藏字幕 C';
      }
    }
    if (d) {
      const label = t >= +slide.dataset.seconds ? '重播字幕 P' : held === null ? '暫停字幕 P' : '繼續字幕 P';
      if (d.querySelector('#play').textContent !== label) d.querySelector('#play').textContent = label;
    }
  }
  function caption(key) {
    if (!cues.length) return;
    tick();
    if (key === 'c') hidden = !hidden;
    else {
      hidden = false;
      if (key === ',' || key === '.') {
        const i = Math.min(cues.length - 1, Math.max(0, line + (key === '.' ? 1 : -1)));
        held = cues[i].at;
      } else if (key === 'reset' || elapsed() >= +slide.dataset.seconds) {
        held = null; origin = now();
      } else if (held === null) held = elapsed();
      else { origin = now() - held * 1000; held = null; }
    }
    tick(true);
  }
  function clock() {
    const t = performance.now();
    if (started === null) { started = t; origin = t; held = null; }
    else if (frozen === null) frozen = t;
    else {
      started += t - frozen;
      origin += t - frozen;
      frozen = null;
    }
    drawPanel();
    tick(true);
  }
  function drawPanel() {
    const d = panel();
    if (!d || !slide) return;
    const slides = Reveal.getSlides();
    const index = slides.indexOf(slide);
    const title = s => s?.querySelector('h1,h2,.big')?.textContent.trim() || '';
    const times = slides.map(s => +s.dataset.seconds);
    const sum = a => a.reduce((n, x) => n + x, 0);
    const total = times.every(Boolean) ? sum(times) : 0;
    d.querySelector('output').dataset.total = total;
    d.querySelector('#clock').textContent = started === null ? '開始計時' : frozen === null ? '暫停計時' : '繼續計時';
    d.querySelector('h1').textContent = (index + 1) + ' / ' + slides.length + '　' + title(slide);
    d.querySelector('#plan').textContent = total ? '預定 ' + stamp(sum(times.slice(0, index))) + ' 至 ' +
      stamp(sum(times.slice(0, index + 1))) : times[index] ? '本頁 ' + times[index] + ' 秒' : '';
    d.querySelector('footer').textContent = index + 1 < slides.length ? '下一頁　' + title(slides[index + 1]) : '結束';
    const notes = slide.querySelector('aside.notes')?.cloneNode(true);
    notes?.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
    notes?.querySelectorAll('p,li').forEach(p => p.append('\n'));
    d.querySelector('main').textContent = notes?.textContent || '';
    d.querySelector('#track').hidden = !cues.length;
    const topics = d.querySelector('#topics');
    topics.replaceChildren();
    links.forEach((a, i) => button(topics, a.textContent, () => choose(i)).setAttribute('aria-pressed', a.getAttribute('aria-pressed')));
  }
  function enter({ currentSlide }) {
    clearInterval(timer);
    slide = currentSlide;
    links = [...slide.querySelectorAll('.deck-explore nav a')];
    cues = JSON.parse(slide.dataset.captions || '[]');
    line = -1; origin = now(); held = null;
    choose(0);
    drawPanel();
    tick(true);
    if (enabled || cues.length) timer = setInterval(tick, 100);
  }

  function open() {
    if (panel()) { speaker.focus(); return; }
    speaker = window.open('', '_blank', 'popup,width=940,height=720');
    if (!speaker) return;
    const d = speaker.document;
    d.open();
    d.write('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>講者視窗</title>' +
      '<style>body{background:#0b1f2a;color:#f3f7f8;font:22px/1.55 system-ui,sans-serif;margin:24px}' +
      'h1{font-size:25px}output{float:right;color:#86eadd}button{margin:4px;padding:7px 12px;background:#13303c;' +
      'font:inherit;font-size:18px;color:inherit;border:1px solid #3fc1b7;border-radius:6px;cursor:pointer}' +
      'button:is(:hover,:focus-visible,[aria-pressed=true]){color:#0b1f2a;background:#86eadd}' +
      'main,#cue{white-space:pre-wrap;overflow-wrap:anywhere;margin:16px 0}#cue,#plan,footer{color:#86eadd}</style>' +
      '<body><output></output><h1></h1><div id="plan"></div><nav></nav><div id="topics"></div>' +
      '<div id="track"><div id="cue"></div></div><main></main><footer></footer></body></html>');
    d.close();
    const nav = d.querySelector('nav'), track = d.querySelector('#track');
    button(nav, '', clock).id = 'clock';
    button(nav, '上一步', () => Reveal.prev());
    button(nav, '下一步', () => Reveal.next());
    button(track, '', () => caption('c')).id = 'cc';
    button(track, '上一句', () => caption(','));
    button(track, '', () => caption('p')).id = 'play';
    button(track, '下一句', () => caption('.'));
    button(track, '從頭播放', () => caption('reset'));
    d.addEventListener('keydown', keys, true);
    drawPanel(); tick(true);
  }
  function keys(e) {
    if (!slide || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || viewer?.open || Reveal.isOverview()) return;
    if (e.target.closest?.('input,textarea,select,[contenteditable=true]')) return;
    const key = e.key.toLowerCase();
    const take = run => { e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat) run(); };
    if (e.target.closest?.('.deck-explore :is([data-point],nav a)') && [' ', 'enter'].includes(key)) return take(() => e.target.click());
    if (enabled && key === 's') return take(open);
    if (cues.length && ['c', 'p', ',', '.'].includes(key)) return take(() => caption(key));
    if (e.currentTarget !== document) {
      if (key === 't') return take(clock);
      if (['arrowleft','pageup'].includes(key)) return take(() => Reveal.prev());
      if (['arrowright','pagedown'].includes(key) || (key === ' ' && !e.target.closest?.('button'))) return take(() => Reveal.next());
    }
  }
  document.addEventListener('keydown', keys, true);
  Reveal.on('ready', enter);
  Reveal.on('slidechanged', enter);
})();
