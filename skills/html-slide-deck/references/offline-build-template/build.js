// 離線 HTML 內嵌 reveal.js、圖片和 QR。選用的短片另放在 dist/media/。
const fs = require('fs');
const path = require('path');
const QR = require('qrcode');
const { slides, tools = {}, cats = [], meta = {} } = require('./content.js');

const rv = (p) => fs.readFileSync(path.join(__dirname, 'node_modules/reveal.js', p), 'utf8');
const img = (name) => {
  for (const dir of ['shots', 'assets']) for (const ext of ['jpg', 'png']) {
    const f = path.join(__dirname, dir, `${name}.${ext}`);
    if (fs.existsSync(f)) return `data:image/${ext === 'jpg' ? 'jpeg' : 'png'};base64,${fs.readFileSync(f).toString('base64')}`;
  }
  return null;
};
// 沒有該圖片就不輸出背景屬性（新專案先不放 assets 也能 build）
const bgAttr = (name, opacity) => { const src = img(name); return src ? `data-background-image="${src}" data-background-size="cover" data-background-opacity="${opacity}"` : ''; };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// 注意：content.js 的文字欄位視為可信 HTML（可寫 <b>、<br>）；只有網址與標籤經 esc()。不要把不可信的外部文字直接貼進 content.js。
const host = (u) => u.replace(/^https?:\/\//, '').replace(/\/$/, '');
const COLORS = ['teal', 'teal', 'amber', 'coral', 'green', 'teal', 'amber'];
const HEX = { teal: '#3FC1B7', amber: '#F2B84B', coral: '#E8846B', green: '#6FCF97' };
const CIRC = ['', '①', '②', '③', '④', '⑤', '⑥'];

async function qr(url) {
  const svg = await QR.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0B1F2A', light: '#FFFFFF' } });
  return svg.replace('<svg ', '<svg class="qrsvg" ');
}
const qrCard = async (url, label, size = 'm') =>
  `<div class="qrcard ${size}" data-url="${esc(url)}">${await qr(url)}<div class="qrl">${esc(label || host(url))}</div></div>`;

const dots = `<span class="dot" style="background:#E8846B"></span><span class="dot" style="background:#F2B84B"></span><span class="dot" style="background:#6FCF97"></span>&nbsp; `;
const mock = (src, url) => !src ? '' : `<div class="mock" style="background:#fff;"><div class="top">${dots}${esc(url)}</div><img src="${src}" alt="${esc(url)}" style="display:block;width:100%;height:auto;margin:0;" /></div>`;
const notes = (n) => (n ? `<aside class="notes">${n}</aside>` : '');

// 只複製這次講稿指名的短片。輸入檔名不是 URL，含空格及中文時統一編碼一次。
const files = new Set();
function clipBar(clips) {
  const buttons = clips.map(({ file, label, fps, rate }) => {
    if (typeof file !== 'string' || !/^[\p{L}\p{M}\p{N} _().-]+\.(mp4|webm)$/iu.test(file) ||
        typeof label !== 'string' || !label.trim()) throw Error('短片需要本機 MP4 或 WebM 檔名和按鈕文字');
    const src = path.join(__dirname, 'media', file);
    if (!fs.existsSync(src) || !fs.lstatSync(src).isFile() || !fs.statSync(src).size) {
      throw Error('找不到可用的短片 media/' + file);
    }
    if (fps !== undefined && (!Number.isFinite(fps) || fps <= 0)) throw Error('fps 需要正數');
    if (rate !== undefined && (!Number.isFinite(rate) || rate < 0.25 || rate > 4)) throw Error('rate 需介於 0.25 到 4');
    const options = (fps ? ' data-fps="' + fps + '"' : '') + (rate ? ' data-rate="' + rate + '"' : '');
    files.add(file);
    return `<button type="button" data-clip="media/${encodeURIComponent(file)}" aria-haspopup="dialog"${options}>${esc(label)}</button>`;
  });
  return `<div class="clip-bar">${buttons.join('')}</div>`;
}

// 互動欄位用純文字，字幕只放在跳脫過的屬性中。
function link(url) {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url) || !URL.canParse(url)) {
    throw Error('需要完整的 http 或 https 網址');
  }
  return esc(url);
}
async function linkedQR(url, label) {
  return '<a href="' + link(url) + '" target="_blank" rel="noopener noreferrer">' +
    await qrCard(url, label) + '</a>';
}

function pacing(s, index) {
  const error = message => { throw Error('第 ' + (index + 1) + ' 頁 ' + message); };
  if (s.seconds === undefined && s.captions === undefined) return '';
  if (!Number.isFinite(s.seconds) || s.seconds <= 0) error('seconds 需要正數');
  const duration = ' data-seconds="' + s.seconds + '"';
  if (s.captions === undefined) return duration;
  if (!Array.isArray(s.captions) || !s.captions.length) error('captions 需要字幕');
  const cues = s.captions.map((cue, i) => {
    const { at, zh, en } = cue || {};
    if (!Number.isFinite(at) || at >= s.seconds || (i ? at <= s.captions[i-1].at : at !== 0)) {
      error('字幕須從 0 秒開始、依序遞增且早於本頁結束');
    }
    if (![zh, en].every(t => typeof t === 'string' && t.trim())) error('每句字幕都需要 zh 與 en');
    return { at, zh, en };
  });
  if (s.transcript !== undefined && cues.map(c => c.zh).join('') !== s.transcript) {
    error('中文字幕與 transcript 原稿不符');
  }
  return duration + ' data-captions="' + esc(JSON.stringify(cues)) + '"';
}

let part = '';
const R = {
  async title(s) {
    return `<section ${bgAttr('bg-cover', 0.9)}>
      <div style="padding:30px 38px; max-width:820px; background:rgba(11,31,42,0.66); border-radius:18px;">
        <div class="chip amber">${s.kicker}</div>
        <h1>${s.title}</h1>
        <p class="lead" style="font-size:0.8em;">${s.sub}</p>
        <p style="font-size:0.6em;color:var(--teal);font-weight:700;margin-top:1.4em;">${s.who}</p>
      </div>${notes(s.notes)}</section>`;
  },
  async about(s) {
    return `<section><div class="chip">開場</div><h2>${s.title}</h2>
      <div class="grid" style="grid-template-columns:1fr 1fr 250px;align-items:center;">
        <div class="card bar amber"><div class="t" style="color:var(--amber)">臨床</div><ul>${s.lines.map((l) => `<li>${l}</li>`).join('')}</ul></div>
        <div class="card bar"><div class="t" style="color:var(--teal)">教學與工具</div><ul>${s.side.map((l) => `<li>${l}</li>`).join('')}</ul></div>
        ${await qrCard(s.qr, s.qrLabel)}
      </div>${notes(s.notes)}</section>`;
  },
  async question(s) {
    return `<section><div class="chip amber">先想一個問題</div><p class="big" style="font-size:1.45em;line-height:1.5;">${s.q}</p>${notes(s.notes)}</section>`;
  },
  async three(s) {
    const cs = ['amber', 'teal', 'green'];
    return `<section><div class="chip">${part || '開場'}</div><h2>${s.title}</h2>
      <div class="grid g3">${s.items.map((it, i) => `<div class="card center ${cs[i]}"><span class="k">${it.h}</span><div class="d">${it.p}</div><div class="pill ${cs[i]}">${it.tag}</div></div>`).join('')}</div>
      ${s.foot ? `<div class="note">${s.foot}</div>` : ''}${notes(s.notes)}</section>`;
  },
  // 與原生 PPTX 的 table、photos 共用欄位。
  async table(s) {
    const width = s.rows[0]?.length;
    if (!width || [s.headRow, ...s.rows].filter(Boolean).some(row => row.length !== width)) {
      throw Error('表格欄數不一致：' + s.title);
    }
    const tr = (row, tag) => `<tr>${row.map(value => `<${tag}>${value}</${tag}>`).join('')}</tr>`;
    return `<section><div class="chip">${s.chip || part || '比較'}</div><h2>${s.title}</h2>
      ${s.lead ? `<p class="lead">${s.lead}</p>` : ''}
      <table class="deck-table">${s.headRow ? `<thead>${tr(s.headRow, 'th')}</thead>` : ''}
      <tbody>${s.rows.map(row => tr(row, 'td')).join('')}</tbody></table>
      ${s.foot ? `<div class="note">${s.foot}</div>` : ''}${notes(s.notes)}</section>`;
  },
  async photos(s) {
    const widths = s.widths || s.imgs.map(() => 1);
    if (!s.imgs.length || widths.length !== s.imgs.length || widths.some(w => !Number.isFinite(w) || w <= 0)) {
      throw Error('每張照片需要一個正數欄寬');
    }
    const photos = s.imgs.map((name, i) => {
      const src = img(name);
      if (!src) throw Error('找不到照片 ' + name);
      return `<figure><img src="${src}" alt="${esc(s.alts?.[i] || name)}" data-preview-image></figure>`;
    });
    return `<section>${s.title ? `<h2>${s.title}</h2>` : ''}
      <div class="deck-album" style="grid-template-columns:${widths.map(w => w + 'fr').join(' ')}">${photos.join('')}</div>
      ${s.cap ? `<p class="lead">${s.cap}</p>` : ''}${notes(s.notes)}</section>`;
  },
  async section(s) {
    part = `${s.num} ${s.title}`;
    const bg = s.bg || null;  // content.js 指定底圖名稱（assets/<bg>.jpg），沒有就純色
    return `<section class="chapter" ${bg ? bgAttr(bg, 0.95) : ''}>
      <div style="padding-left:30px;"><div class="num">${s.num}</div><h1>${s.title}</h1><p class="sub">${s.sub}</p></div>${notes(s.notes)}</section>`;
  },
  async agents(s) {
    const cs = ['amber', 'teal'];
    return `<section><div class="chip">${part}</div><h2>${s.title}</h2>
      <div class="grid g2">${s.cols.map((c, i) => `<div class="card bar ${cs[i]}"><div class="t" style="color:var(--${cs[i]})">${c.h}</div>
        <div class="tags">${c.items.map((x) => `<span class="tagx">${x}</span>`).join('')}</div><div class="d" style="margin-top:12px">${c.p}</div></div>`).join('')}</div>
      <div class="note">${s.foot}</div>${notes(s.notes)}</section>`;
  },
  async flow(s) {
    const cs = ['amber', 'amber', 'amber', 'teal', 'teal', 'green'];
    return `<section><div class="chip">${part}</div><h2>${s.title}</h2>
      <div class="flow6">${s.steps.map((st, i) => `${i ? '<div class="arrow">→</div>' : ''}<div class="card center ${cs[i]}"><span class="n">${i + 1}</span><div class="t">${st.h}</div><div class="d">${st.p}</div></div>`).join('')}</div>
      ${s.brace ? `<div class="brace"><span class="amber">${s.brace[0]}</span><span class="teal">${s.brace[1]}</span></div>` : ''}
      <div class="note">${s.foot}</div>${notes(s.notes)}</section>`;
  },
  async ladder(s) {
    const cs = ['coral', 'amber', 'teal', 'green'];
    return `<section><div class="chip">${part}</div><h2>${s.title}</h2>
      <div class="ladder">${s.steps.map((st, i) => `<div class="rung ${cs[i]}" style="margin-top:${(3 - i) * 44}px"><span class="lv">${st.lv}</span><div class="t">${st.h}</div><div class="d">${st.p}</div><div class="when">${st.when}</div></div>`).join('')}</div>
      ${notes(s.notes)}</section>`;
  },
  async prompt(s) {
    return `<section><div class="chip ${s.chip === '現場示範' ? 'amber' : ''}">${s.chip || part}</div><h2>${s.title}</h2>
      <div class="grid" style="grid-template-columns:1.55fr 1fr;align-items:start;">
        <div class="promptbox"><div class="pl">Prompt</div><pre>${esc(s.prompt)}</pre></div>
        <div class="card"><div class="t" style="color:var(--amber)">為什麼這樣寫</div><ul>${s.tips.map((t) => `<li>${t}</li>`).join('')}</ul></div>
      </div>${notes(s.notes)}</section>`;
  },
  async platform(s) {
    const src = s.shot && img(s.shot);
    return `<section><div class="chip">${part}</div><h2><span class="lvtag">${s.lv}</span>${s.title}</h2>
      <p class="lead">${s.sub}</p>
      <div class="grid" style="grid-template-columns:1fr 1.15fr;align-items:start;">
        <div><div class="card bar green" style="margin-bottom:14px"><div class="t" style="color:var(--green)">優點</div><ul>${s.pros.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        <div class="card bar coral"><div class="t" style="color:var(--coral)">注意</div><ul>${s.cons.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        ${s.example ? `<div class="note" style="display:flex;gap:16px;align-items:center;margin-top:14px"><div style="flex:1"><b>${s.example.name}</b><br>${s.example.p}</div>${await qrCard(s.example.url, host(s.example.url), 's')}</div>` : ''}</div>
        <div>${src ? mock(src, s.shotUrl) : ''}</div>
      </div>${notes(s.notes)}</section>`;
  },
  async terms(s) {
    const cs = ['amber', 'teal', 'coral', 'green'];
    return `<section><div class="chip">${part}</div><h2>${s.title}</h2>
      <div class="grid g4">${s.items.map((it, i) => `<div class="card center ${cs[i]}"><span class="k">${it.t}</span><div class="t">${it.z}</div><div class="d">${it.p}</div></div>`).join('')}</div>
      ${s.shot ? `<div class="short" style="margin-top:18px">${mock(img(s.shot), s.shotUrl || '')}</div>` : ''}
      ${notes(s.notes)}</section>`;
  },
  async fork(s) {
    return `<section><div class="chip">${part}</div><h2>${s.title}</h2>
      <div class="grid" style="grid-template-columns:1fr 260px;align-items:center;">
        <div><p class="big" style="font-size:0.85em">${s.p}</p>
        <div class="card"><div class="t" style="color:var(--teal)">可以改成</div><ul>${s.ideas.map((x) => `<li>${x}</li>`).join('')}</ul></div></div>
        ${await qrCard(s.qr, s.qrLabel)}
      </div>${notes(s.notes)}</section>`;
  },
  async steps(s) {
    if (s.layout === 'timeline') {
      return `<section><div class="chip">${s.chip || part || '時間軸'}</div><h2>${s.title}</h2>
        <ol class="deck-timeline">${s.steps.map(st => `<li><b>${st.h}</b><span>${st.p}</span></li>`).join('')}</ol>
        ${s.foot ? `<div class="note">${s.foot}</div>` : ''}${notes(s.notes)}</section>`;
    }
    return `<section><div class="chip">${part}</div><h2>${s.title}</h2>
      <ol class="steps">${s.steps.map((st) => `<li><b>${st.h}</b><span>${st.p}</span></li>`).join('')}</ol>
      ${s.foot ? `<div class="note">${s.foot}</div>` : ''}${notes(s.notes)}</section>`;
  },
  async autodeploy(s) {
    const cs = ['amber', 'amber', 'teal', 'green'];
    return `<section><div class="chip">${part}</div><h2>${s.title}</h2>
      <div class="flow4">${s.steps.map((st, i) => `${i ? '<div class="arrow">→</div>' : ''}<div class="card center ${cs[i]}"><span class="k">${i + 1}</span><div class="t">${st}</div></div>`).join('')}</div>
      <p class="big" style="margin-top:1em;font-size:0.95em">${s.foot}</p>${notes(s.notes)}</section>`;
  },
  async domains(s) {
    return `<section><div class="chip">${part}</div><h2>${s.title}</h2>
      <div class="domains"><div class="root">${s.root}</div><div class="subs">${s.subs.map((x) => `<span>${x}<i>.${s.root}</i></span>`).join('')}</div></div>
      <div class="note">${s.foot}</div>${notes(s.notes)}</section>`;
  },
  async backend(s) {
    return `<section><div class="chip">${part}</div><h2>${s.title}</h2>
      <div class="grid g2">
        <div class="card bar teal"><div class="t" style="color:var(--teal)">不需要後端</div><ul>${s.no.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        <div class="card bar green"><div class="t" style="color:var(--green)">需要後端</div><ul>${s.yes.map((x) => `<li>${x}</li>`).join('')}</ul></div>
      </div>${notes(s.notes)}</section>`;
  },
  async compare(s) {
    return `<section><div class="chip">${part}</div><h2>${s.title}</h2>
      <table class="cmp"><thead><tr>${s.head.map((h, i) => `<th class="${['', 'green', 'teal', 'amber'][i]}">${h}</th>`).join('')}</tr></thead>
      <tbody>${s.rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th>${c}</th>`)).join('')}</tr>`).join('')}</tbody></table>
      ${s.foot ? `<div class="note">${s.foot}</div>` : ''}${notes(s.notes)}</section>`;
  },
  async decision(s) {
    const q = (t) => `<div class="dq">${t}</div>`;
    const o = (c, lv, t) => `<div class="do ${c}"><b>${lv}</b> ${t}</div>`;
    const yes = (l) => `<div class="da">${l}　→</div>`;
    const down = (l) => `<div class="dd">↓ ${l}</div><div></div><div></div>`;
    const rows = (s.rows || []).map((r) => q(r.q) + yes(r.yes) + o(r.to.c, r.to.lv, r.to.t) + (r.down ? down(r.down) : '')).join('');
    const last = s.last ? o(s.last.c, s.last.lv, s.last.t) + '<div></div><div></div>' : '';
    return `<section><div class="chip">${part}</div><h2>${s.title}</h2><div class="dgrid">${rows}${last}</div>${notes(s.notes)}</section>`;
  },
  async catoverview(s) {
    part = s.chip || '工具';
    return `<section ${s.bg ? bgAttr(s.bg, 0.35) : ''}>
      <div class="chip">${part}</div><h2>${s.title}</h2>
      <div class="grid g3">${cats.slice(1).map((c, i) => `<div class="card ${COLORS[i + 1]}"><span class="k">${CIRC[i + 1]} ${c.name}</span><div class="d">${c.pain}</div><div class="cnt">${c.keys.length} 個工具</div></div>`).join('')}</div>
      ${notes(s.notes)}</section>`;
  },
  async cat(s) {
    const c = cats[s.c], col = COLORS[s.c];
    return `<section class="chapter">
      <div style="padding-left:30px;"><div class="num" style="color:var(--${col})">${CIRC[s.c]}</div><h1>${c.name}</h1>
      <p class="sub">教學痛點：${c.pain}</p>
      <p class="tools" style="color:var(--${col})">${c.keys.map((k) => tools[k].name).join('・')}</p></div>${notes(s.notes)}</section>`;
  },
  async tool(s) {
    const t = tools[s.key], col = COLORS[t.cat], shot = img(s.key);
    return `<section><div class="chip" style="color:var(--${col})">${CIRC[t.cat]} ${cats[t.cat].name}</div><h2>${t.name}</h2>
      <div class="grid" style="grid-template-columns:1fr 270px;align-items:start;gap:34px;">
        <div><p class="lead" style="font-size:0.82em;color:var(--text);line-height:1.6">${t.one}</p>
          ${shot ? `<div class="toolshot">${mock(shot, host(t.url))}</div>` : ''}
          <div class="t" style="font-weight:700;font-size:0.6em;color:var(--${col});margin:1em 0 0.4em">教學用法</div>
          <ol class="steps sm c-${col}">${t.use.map((u) => `<li><b>${u}</b></li>`).join('')}</ol></div>
        ${await qrCard(t.url, host(t.url), 'l')}
      </div>${notes(s.notes)}</section>`;
  },
  async demosteps(s) {
    return `<section><div class="chip amber">現場示範</div><h2>${s.title}</h2>
      <div class="demo">${s.steps.map((st, i) => `<div class="card center"><div class="time">${st.t}</div><span class="k">${i + 1}. ${st.h}</span><div class="d">${st.p}</div></div>`).join('<div class="arrow">→</div>')}</div>
      <div class="note"><b>${s.foot}</b></div>${notes(s.notes)}</section>`;
  },
  async risk(s) {
    part = s.chip || part;
    const cs = ['coral', 'amber', 'teal'];
    return `<section><div class="chip">${part}</div><h2>${s.title}</h2>
      <ol class="steps">${s.items.map((it) => `<li><b>${it.h}</b><span>${it.p}</span></li>`).join('')}</ol>${notes(s.notes)}</section>`;
  },
  async resources(s) {
    return `<section><div class="chip">收尾</div><h2>${s.title}</h2>
      <div class="grid g4 res">${(await Promise.all(s.items.map(async (it) => `<div class="card center"><div class="t" style="color:var(--teal)">${it.h}</div>${await qrCard(it.url, it.label, 's')}</div>`))).join('')}</div>
      ${notes(s.notes)}</section>`;
  },
  async explore(s) {
    const topics = s.topics;
    if (!Array.isArray(topics) || !topics.length) throw Error('explore 需要 topics');
    const src = s.img && img(s.img);
    if (s.img && !src) throw Error('找不到導覽圖片');
    const markers = [];
    const links = topics.map(({ label, question, url, x, y }, i) => {
      if (![label, question].every(t => typeof t === 'string' && t.trim())) throw Error('每個主題都需要名稱及問題');
      if (x !== undefined || y !== undefined) {
        if (!src || ![x, y].every(n => Number.isFinite(n) && n >= 0 && n <= 100)) throw Error('標記需要圖片和 0 到 100 的 x、y');
        markers.push(`<button type="button" data-point="${i}" aria-label="${esc(label)}" style="left:${x}%;top:${y}%">${i+1}</button>`);
      }
      return `<a href="${link(url)}" target="_blank" rel="noopener noreferrer" data-question="${esc(question)}">${esc(label)}</a>`;
    });
    const picture = src ? `<div class="topic-map"><img src="${src}" alt="${esc(s.alt || '')}">${markers.join('')}</div>` : '';
    return `<section><h2>${s.title}</h2><div class="deck-explore">${picture}
      <div class="topics"><nav>${links.join('')}</nav><div aria-live="polite">
      <h3>${esc(topics[0].label)}</h3><p>${esc(topics[0].question)}</p>
      <a class="topic-open" href="${link(topics[0].url)}" target="_blank" rel="noopener noreferrer">開啟單元</a>
      </div></div>${s.qr ? await linkedQR(s.qr, s.qrLabel) : ''}</div>${notes(s.notes)}</section>`;
  },
  async end(s) {
    const pair = s.qr2 ? '<div class="qr-pair">' + await linkedQR(s.qr, s.qrLabel) +
      await linkedQR(s.qr2, s.qrLabel2) + '</div>' : null;
    return `<section ${bgAttr('bg-closing', 0.85)}>
      <div style="display:flex;align-items:center;gap:50px;padding-left:30px;">
        <div style="flex:1"><h1>${s.title}</h1><p class="lead" style="font-size:0.85em">${s.sub}</p>
        <p style="font-size:0.6em;color:var(--teal);font-weight:700;">${s.who || ''}</p></div>
        ${pair || await qrCard(s.qr, s.qrLabel)}
      </div>${notes(s.notes)}</section>`;
  },
};

const EXTRA_CSS = fs.readFileSync(path.join(__dirname, 'styles/deck.css'), 'utf8');

(async () => {
  const refCss = fs.readFileSync(path.join(__dirname, 'styles/base.css'), 'utf8');
  const secs = [];
  for (const [i, s] of slides.entries()) {
    if (!R[s.type]) throw new Error('no renderer ' + s.type);
    let section = await R[s.type](s);
    const attrs = pacing(s, i);
    if (attrs) section = section.replace('<section', () => '<section' + attrs);
    if (s.motion) {
      if (s.motion !== 'sequence' && !(s.motion === 'columns' && s.type === 'table')) {
        throw Error('不支援的進場模式：' + s.motion);
      }
      section = section.replace('<section', `<section data-motion="${s.motion}"`);
    }
    if (s.clips != null && !Array.isArray(s.clips)) throw Error('clips 必須是陣列');
    if (s.clips?.length) section = section.replace(/<\/section>$/, () => clipBar(s.clips) + '</section>');
    secs.push(`\n<!-- ${i + 1} ${s.type} -->\n` + section);
  }
  const playback = files.size || slides.some(s => s.motion);
  const presenter = meta.presenter === true;
  const interactive = presenter || slides.some(s => s.captions || s.type === 'explore');
  const styled = playback || slides.some(s => ['photos', 'table'].includes(s.type) || s.layout === 'timeline');
  const inline = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
  const strip = (css) => css.replace(/@import[^;]+;/g, '');
  const html = `<!DOCTYPE html>
<html lang="zh-TW">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(meta.title || (slides[0] && slides[0].title) || 'Slides')}</title>
<style>${strip(rv('dist/reset.css'))}</style>
<style>${strip(rv('dist/reveal.css'))}</style>
<style>${strip(rv('dist/theme/night.css'))}</style>
<style>${refCss}${EXTRA_CSS}${styled ? inline('styles/playback.css') : ''}${interactive || slides.some(s => s.qr2) ? inline('styles/stage.css') : ''}</style>
</head>
<body${presenter ? ' data-presenter' : ''}>
<div class="reveal"><div class="slides">${secs.join('\n')}
</div></div>
<script>${rv('dist/reveal.js')}</script>
${presenter ? '' : '<script>' + rv('plugin/notes/notes.js') + '</script>'}
<script>
${playback ? inline('scripts/playback.js') : ''}
${interactive ? inline('scripts/stage.js') : ''}
Reveal.initialize({ width: 1280, height: 720, margin: 0.06, hash: true, transition: 'slide', backgroundTransition: 'fade',
  center: true, progress: true, controls: true, slideNumber: 'c/t', pdfSeparateFragments: false, plugins: [ ${presenter ? '' : 'RevealNotes'} ] });
</script>
</body></html>`;
  fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
  if (files.size) {
    const dest = path.join(__dirname, 'dist/media');
    if (fs.lstatSync(dest, { throwIfNoEntry: false })?.isSymbolicLink()) throw Error('dist/media 不可為符號連結');
    fs.mkdirSync(dest, { recursive: true });
    for (const file of files) {
      const target = path.join(dest, file);
      if (fs.lstatSync(target, { throwIfNoEntry: false })?.isSymbolicLink()) throw Error('影片輸出不可為符號連結');
      fs.copyFileSync(path.join(__dirname, 'media', file), target);
    }
  }
  fs.writeFileSync(path.join(__dirname, 'dist/index.html'), html);
  console.log('slides', slides.length, 'bytes', html.length);
})();
