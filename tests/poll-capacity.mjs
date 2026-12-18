// 只能連臨時的本機 Worker。使用 worker/ 裡 Wrangler 的 esbuild 和 Miniflare。
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const worker = createRequire(new URL('../skills/html-slide-deck/references/live-poll/worker/package.json', import.meta.url));
const deps = createRequire(worker.resolve('wrangler'));
const { Miniflare, convertV4MiniflareOptions } = deps('miniflare');
const { buildSync } = deps('esbuild');
const bundle = buildSync({
  entryPoints: [worker.resolve('./src/index.js')], bundle: true, write: false,
  format: 'esm', external: ['cloudflare:workers']
});

for (const cap of [150, undefined]) {
  test(cap ? '每題限額、改選及重設' : '未設定時維持原本的行為', async t => {
    const key = randomUUID();
    const config = {
      host: '127.0.0.1', port: 0, modules: true, script: bundle.outputFiles[0].text,
      compatibilityDate: '2026-08-20', durableObjects: { ROOM: { className: 'Room', useSQLite: true } },
      bindings: { ADMIN_KEY: key, ...(cap ? { POLL_CAPACITY: String(cap) } : {}) }
    };
    const mf = new Miniflare(convertV4MiniflareOptions ? convertV4MiniflareOptions(config) : config);
    t.after(() => mf.dispose());
    const url = (await mf.ready).origin;
    const post = (path, body) => fetch(url + '/api/' + path, {
      method: 'POST', body: JSON.stringify(body),
      headers: path === 'control' ? { authorization: 'Bearer ' + key } : {}
    });
    const open = async poll => {
      const r = await post('control', { poll, phase: 'open', reset: true });
      assert.equal(r.status, 200);
      assert.equal((await r.json()).results.total, 0);
    };
    const vote = (voter, value = 0) => post('vote', { poll: 'warmup', voter, value });
    await open('warmup');
    const ids = Array.from({ length: 150 }, () => randomUUID());
    const responses = await Promise.all(ids.map(id => vote(id)));
    assert.ok(responses.every(r => r.ok));
    const extra = randomUUID();
    const last = await vote(extra);
    assert.equal(last.status, cap ? 429 : 200);
    if (cap) assert.equal((await last.json()).error, 'full');
    assert.equal((await vote(ids[0], 1)).status, 200);
    const snapshot = await (await fetch(url + '/api/results?poll=warmup')).json();
    assert.equal(snapshot.total, cap || 151);
    assert.equal(snapshot.counts[1], 1);
    await open('guess');
    assert.equal((await post('vote', { poll: 'guess', voter: extra, value: 200 })).status, 200);
    await open('warmup');
    assert.equal((await vote(extra)).status, 200);
  });
}
