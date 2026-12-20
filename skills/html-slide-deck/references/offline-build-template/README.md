# 離線 reveal.js 簡報範本（做法 B：內容／版型分離）

```bash
cp -R <本目錄> my-deck && cd my-deck
npm install && npx playwright install chromium   # 已有 Chromium 可改設 CHROMIUM_PATH
# 編輯 content.js（一頁一個物件），底圖放 assets/、工具截圖放 shots/<key>.png
npm run all      # build → dist/index.html，再逐頁截圖驗收（check-output/）
```

- 版型（type）：title、about、question、three、section、agents、flow、ladder、prompt、platform、terms、fork、steps、autodeploy、domains、backend、compare、decision、catoverview、cat、tool、demosteps、risk、resources、explore、end（渲染函式在 build.js）。
- 50 頁完整實例：repo 的 `examples/workshop-2026/content.js`，複製過來取代 content.js 即可 build（截圖與底圖需自備）。
- `content.js` 的文字欄位視為可信 HTML；網址與標籤會跳脫。
- 講義 PPTX／PDF：用 html-slide-deck 的 `render-slides.mjs`、`build-handout.mjs`、`print-pdf.mjs` 對 `dist/index.html` 跑。

## 講者配速與互動展示

[放映指引](STAGE.md) 與 [三頁示例](example-stage.cjs) 包含 `meta.presenter` 講者視窗、逐頁 `seconds`、`captions` 中英字幕、`explore` 圖片選題與 `end` 雙 QR。可各自使用，不需要另外安裝套件。短片可另設 `rate`、`fps` 支援慢放與逐格教學。

## 放映時自動進場

第 3 頁示範三欄依序出現。下列物件可各自貼入 `content.js` 的 `module.exports` 之前。依序進場不消耗翻頁按鍵，想讓講者控制節奏時用 Reveal 的 `fragment`。模板略過位於 fragment 內的動畫目標。

```js
S({
  type: 'steps', layout: 'timeline', motion: 'sequence',
  title: '從準備到回顧',
  steps: [{ h: '四月', p: '設定目標' }, { h: '五月', p: '記錄進度' }, { h: '六月', p: '回顧成果' }],
  notes: '先回想今年訂過的一個目標。',
});
S({
  type: 'table', motion: 'columns', title: '本季練習計畫',
  headRow: ['月份', '四月', '五月', '六月'],
  rows: [['每週次數', '2', '3', '3'], ['每次時間', '20 分鐘', '25 分鐘', '30 分鐘']],
  notes: '比較每週次數和單次時間如何改變。',
});
```

- `motion: 'sequence'` 依序帶出卡片、步驟、照片或表格各列。也可以在自訂版型裡對要一起移動的容器加 `data-enter`。同頁有這個標記時，依序模式只處理這些容器。
- `motion: 'columns'` 適用於 `table`，同一欄的表頭與數值一起出現。換頁會停止舊動畫，回到該頁可重播。
- 移除 `motion` 即可停用該頁特效。開啟 `?static`、`?print-pdf`、`?view=scroll`、系統減少動態效果或自動截圖時直接顯示完整內容。自動測試可用 `?motion=1` 啟用動畫，仍尊重系統減少動態效果。

## 相簿與離線短片

在範本根目錄建立 `media/`，將下列範例用到的圖片放入 `assets/`，影片放入 `media/`。每個按鈕都要有名稱與檔名。檔名可用中文、英數、空格、底線、括號、點和連字號，只接受單層 MP4、WebM。

```js
S({
  type: 'photos', motion: 'sequence', title: '練習紀錄',
  imgs: ['group', 'start'], widths: [2, 1], alts: ['全隊合照', '起跑動作'],
  cap: '從團隊練習到個人動作',
  clips: [{ label: '出發', file: '出發 01.mp4' }, { label: '回顧', file: 'review.webm' }],
  notes: '先看照片，再選一支短片討論。',
});
```

`imgs` 對應 `group.jpg` 與 `start.png` 等檔案，沿用範本的 JPG、PNG 搜尋規則。`widths` 按比例分配相簿欄寬，省略時等寬，圖片完整顯示。`clips` 可放在其他版型上。建置會把列出的影片複製到 `dist/media/`，缺檔就停止。列印和圖片講義隱藏影片按鈕。轉可編輯 PPTX 時沿用靜態流程、表格與等寬相簿。

點按鈕才載入影片。空白鍵暫停或繼續，左右鍵各跳 5 秒，按 Esc 或播完回原頁。切到其他分頁會暫停。更新投票版 HTML 時，請輸出到同一個 `dist/` 內以保留影片路徑。

## 換電腦前驗證

把 `SKILL` 設為安裝好的 `html-slide-deck` 絕對路徑。在專案目錄執行以下指令，使用新的 ZIP 名稱及空白解壓目錄。

```bash
npm run all
python3 "$SKILL/scripts/pack-playback.py" dist/index.html show.zip
python3 -m zipfile -e show.zip rehearsal
QA_OFFLINE=1 node "$SKILL/scripts/qa-screenshots.mjs" rehearsal/index.html check-output/rehearsal
node "$SKILL/scripts/qa-playback.mjs" rehearsal/index.html
```

- 僅打包指定 HTML 和 `data-clip` 按鈕用到的影片。其他自訂外部資源請另行處理。壓縮前仍須檢查照片、備註與內容是否能分享。
- 一般模式拒絕 `poll-slides.mjs` 產生的正式控場檔。講者換機可執行 `python3 "$SKILL/scripts/pack-playback.py" dist/live.html talk.private.zip --speaker`，解壓後使用 `speaker-private.html`。ZIP 未加密，含控場權限，只能由講者保管。公開示範使用模擬投票版。
- `qa-playback.mjs` 適用於有上述動畫或影片的可信簡報。會在離線瀏覽器檢查進場延遲、減少動態效果、實際解碼、暫停、Esc、播完返回及足夠長影片的快轉與倒轉。含 H.264 的 MP4 請將 `CHROMIUM_PATH` 指到能播放該影片的 Chrome。現場收票仍需要網路。
