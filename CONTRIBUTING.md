# 貢獻指南

- `skills/` 是唯一來源；改了腳本或範本，`README.md` 的目錄樹與 `CHANGELOG.md` 一起更新。
- 改 `.mjs` 跑 `node --check`；改 Python 跑 `ruff check`；改 shell 跑 `bash -n`（有 shellcheck 更好）。
- 範本與範例不得含個人資訊、金鑰、只在某台機器成立的路徑；占位一律用 `〈…〉` 或 `example.com`。
- 動到 QA 或範本時，本機跑一次 `skills/html-slide-deck/references/offline-build-template` 的 `npm run all`，再用 `scripts/qa-screenshots.mjs` 跑 `dist/index.html`。
- 開 issue 請附：CLI 與版本、作業系統、Node 版本、指令與完整錯誤訊息。

## 本機放映與投票測試

從 repo 根目錄執行。先在 `skills/html-slide-deck/references/offline-build-template/` 安裝範本依賴與 Chromium，在 `skills/html-slide-deck/references/live-poll/worker/` 安裝 Wrangler 相依套件。測試不需要正式場次或講者金鑰。

```bash
node tests/stage.mjs
node tests/playback.mjs
node --test tests/poll-capacity.mjs
```

`stage.mjs` 使用範本套件，測試離線選題、雙 QR、講者控制和字幕配時。`playback.mjs` 需要 Python 3 與含 libvpx 的 FFmpeg，使用合成色卡和暫存資料夾，會驗證打包、解壓、影片操作、減少動態效果、錯誤提示及模擬投票。名額測試僅在本機暫存的 Miniflare 房間送票。
