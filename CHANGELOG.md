# Changelog

## Unreleased

- 離線範本可選用講者視窗、逐頁配速、中英預排字幕、圖片選題和結尾雙 QR，新增三頁示例與操作指引。原生 PPTX 將選題整理為可點選的清單。
- 本機影片新增倍速及定幀率逐格控制。實播驗收涵蓋字幕、題目連結與逐格定位，另有講者視窗同步測試。

- 離線範本支援時間軸、表格、等比相簿與自動進場，列印與減少動態效果時直接顯示完整內容。
- 新增同頁點播短片、`pack-playback.py` 選檔打包及 `qa-playback.mjs` 離線實播檢查。圖片講義與 PDF 隱藏播放按鈕。
- 投票 Worker 新增可選的每題名額 `POLL_CAPACITY`。修正猜數字揭曉範圍，使顯示的整數上下限符合計票條件。
- 修正 `content-to-pptx.mjs`：段落內混排粗體時，pptxgenjs 會在每個文字片段前各寫一個 `<a:pPr>`，違反 OOXML 每段最多一個的規定。PowerPoint 開檔時可能要求修復，條列符號也會消失。匯出後現在只保留每段第一個 `<a:pPr>`。workshop 範例有 9 個段落受影響。
- 修正 `pptx-renderers.mjs` 的 `stats` 版型：`textWidth` 已經以英吋為單位，原本又乘了 72，所有數字因此都是 44 pt，長數字會超出卡片。現在依卡片寬度縮小字級，最小 20 pt。

- 新增 `scripts/content-to-pptx.mjs`：做法 B 的 content.js 直接轉**原生可編輯 PPTX**（16:9 寬版、文字／表格／卡片皆可編輯、講者備註、QR 圖＋超連結）。版面工具在 `pptx-kit.mjs`（HTML 片段轉文字 run、依字寬估算自動縮字、`stack` 直向堆疊找最大可用字級、圖片等比放置、表格列高估算），內建 17 種版型在 `pptx-renderers.mjs`，專案版型用 `--renderers` 覆蓋；欄位對不上時改用通用版面並警告，不讓整份失敗。可能超框的頁寫入 `<out>.pptx.warnings.txt`，`--strict` exit 1。源自 2026-11 講座（192 頁，PowerPoint 轉 PDF 逐頁檢查、QR 解碼通過）。
- **Live Demo**（GitHub Pages）：`demo/` 原始檔 → `docs/index.html`，12 頁示範逐步出現、Auto-Animate、3D 翻卡、頁內測驗、手機投票、滑桿對比；build 時量實際檔案大小當猜數字題的答案。
- 手機投票新增**模擬模式**：`poll-slides.mjs --polls <polls.json> --sim [人數]`，不連後端、不含 key，可公開；`live-poll.js` 依 `POLL_CFG.sim` 自動跑出作答過程。
- 新增 `README.en.md`（英文完整說明）、`SECURITY.md`（漏洞回報、ADMIN_KEY 處理與輪替、QA 會執行 JS）；README 開頭放 Live Demo 連結與 45 秒流程 GIF（`docs/demo.gif`）。
- 乾淨環境安裝測試（OrbStack Ubuntu 24.04，照 README 從 clone 到離線 QA、講義、PDF、做法 B 全程）：發現 **Node 18 跑不了 Playwright**，需求改為 Node 20+（README 徽章、install.sh 檢查、SKILL.md、engines），疑難排解補上；`build-handout.mjs` 找不到 render 目錄時改成明確錯誤訊息。
- 修正 PR #3／#4 的 Codex 審查意見：數字題中位數偶數筆改取中間兩筆平均（抽出 `worker/src/stats.js` 並加 `node --test` 測試，CI 一併執行）；投影片端快速換頁不再重開已離開的題目（控制請求排隊＋換頁序號）；手機頁回前景時不會多開一條 WebSocket；模擬模式開在加入頁時就顯示模擬人數；`qrcode` 改為 skill 自帶套件，照文件安裝即可跑 `poll-slides.mjs`；README 部署指令改用子 shell，不會停在 `my-poll` 裡；Live Demo 安裝頁改為 Node 20+。
- 投票投影片端：斷線超過 5 秒時，開題／離開的控制請求逾時後會以退避（1、2、4… 秒，上限 15 秒、每次換頁最多 8 次）重送**目前這頁**的狀態，網路恢復（`online` 事件或 WebSocket 重連）時立即重送；換頁後舊的重送作廢，揭曉、清空不重送。也修正斷線時連過兩張非投票頁、後端停在上一題的情況。

## 1.3.0 — 2026-10-18

- 新增觀眾手機即時投票 `skills/html-slide-deck/references/live-poll/`：Cloudflare Worker＋Durable Object 後端（手機頁、題目 JSON、WebSocket 推播、斷線輪詢）、投影片端 `screen/live-poll.js`／`.css`、`load-test.mjs`（150 支手機壓測）；新腳本 `scripts/poll-slides.mjs` 把占位 section 換成加入頁與投票頁並注入講者端程式。源自 2026-10 學會演講的做法（現場 60 人使用）。
- 新增 `references/interactive-pages.md`：互動地圖（經緯度投影 SVG、距離圈）、製作技巧頁（格式比較表＋AI 協作清單）、PPTX 轉 HTML 插入互動頁與頁碼重編。`docs/TECHNIQUES.md` 補 4.5–4.7，README 同步。
- X 簡報技巧整理的「流程與設計原則」「現成 Skill 與工具」併入 skill：`references/design-principles.md`，SKILL.md 第 1 步要求規劃前先讀；原 docs 檔標註兩處一起改。
- README 新增不收合的「📱 現場互動」章節與截圖（`docs/live-poll.png`），導覽列與流程圖同步。
- 新增 `docs/html-slides-tips-from-x-2026-10-17.md`：整理自 X 使用者分享的 HTML 簡報流程原則、現成 Skill／工具與本專案固定規則（含來源連結）；README 目錄樹補連結。
- 修正：固定規則原本只在 `docs/`，`install.sh` 不會安裝、skill 也沒引用。改為在兩個 skill 各附 `references/fixed-rules.md`（規則文字照抄），並在各自 `SKILL.md` 要求先讀並遵守；README 開頭簡介補上這兩點。

## 1.2.0 — 2026-09-30
- 新增 `docs/TECHNIQUES.md`：播放快捷鍵、換場設定、逐步出現／Auto-Animate／3D 翻卡／卡片牆飛入／GSAP 逐字／Three.js 粒子／Spotlight／計時條／lightbox／頁內測驗的可複製程式碼、STATIC 開關、常見的坑。
- 建議換場改為全場 `fade`＋`fast`、章節頁 `zoom`；範例腳本同步。
- `examples/three-particles-entry.js`：Three.js 封面粒子模組。

## 1.1.0 — 2026-09-29
四模型審查（Codex／Claude／Grok／Gemini）後的整批修正：
- 安裝：`install.sh` 支援 Claude Code／Codex／Gemini／Grok 與 `--project`（.agents/skills）、既有目錄先備份、Node 版本檢查；加 Claude Code plugin 設定（`.claude-plugin/`）與根 `AGENTS.md`／`CLAUDE.md`。
- QA：有問題回傳 exit 1；逐張 `.qrcard` 解碼比對 `data-url`；記錄對外請求（`QA_OFFLINE=1` 時視為失敗）；支援垂直子頁、`CHROMIUM_PATH`、含空白的路徑；截圖檔名三位數；`render-slides` 直接輸出 JPEG。
- 新腳本 `inline-assets.mjs`（CDN 範本 → 離線單檔）；`print-pdf.mjs` 讀 Reveal 尺寸並等待就緒；`pptx-to-pdf.sh` 只關自己開的文件、路徑安全傳遞、非 macOS 明確退出；`gen-image.sh` 支援 `GEN_CMD`、在空目錄跑、prompt 前綴限制。
- 離線範本：`build.js` 全部文字改由 `content.js` 供給（含決策樹、標題、章節底圖）、`qrCard` 加 `data-url`、`pdfSeparateFragments:false`、reveal.js ^5.2；中性 8 頁起手 `content.js`；補 `PLAN.md`、`ROLE-AUTHOR.md`／`ROLE-REVIEWER.md`；50 頁實例移到 `examples/workshop-2026/`。
- SKILL.md 去廠商化（`$SKILL` 路徑、無 subagent／瀏覽器外掛名稱），`html-slide-effects` 補觸發語、STATIC 開關、翻卡 fragment 修正、快捷鍵衝突。
- 單檔範本：reveal.js 5.2.1、占位 QR（example.com）、去除個人內容。
- 新增 README 快速開始、支援矩陣、疑難排解、CONTRIBUTING、requirements.txt、CI。

## 1.0.0 — 2026-09-29
首次公開：html-slide-deck、html-slide-effects 兩個 skill、腳本、離線範本、回灌實例。
