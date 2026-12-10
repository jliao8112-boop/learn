# AGENTS.md — AI 科學單字記憶教練（`learn`）Antigravity 專案設定檔（v2.8・防白屏＋異常自動卸除自救版）

> **首次導入**：將本專案檔案放入本機 `learn` 目錄，開啟 Antigravity 新對話後輸入：
> 「請讀取 `AGENTS.md`，執行 `python tests/verify_learn.py` 確認所有守門測試通過，並存下初始 Git 還原點。」
> 之後每次開新對話皆自動載入生效，無須重複口頭交代。

## 1. 核心運作原則
- **語言與範圍**：所有回覆、註解、Commit 與自訂 Skill 一律使用**繁體中文（台灣慣用語）**；新建 Skill 一律放於本專案 `.agents/skills/`，禁止汙染全域設定。
- **先查證再修改（Read-Before-Edit）**：修改前必須實際讀取目標檔案（如 `index.html`、`scripts/build_manifest.py`、`decks.json`）與呼叫端，禁止憑記憶臆測函式簽名、樣式規則或行號。
- **重大變更先提計畫**：跨區塊重構、SRS 排程演算法異動、`localStorage` 存檔結構變更、CSV 欄位格式調整或刪除既有功能前，須先列計畫與影響範圍，經確認後再動手。
- **確定性防護優先**：凡能以測試腳本（`tests/verify_learn.py`）、`.gitignore` 或 GitHub Actions 硬攔截的規則（CSV 11 欄結構、JSON 同步、禁用屬性檢查），優先寫成程式檢查而非僅靠文字提醒。

## 2. 不可妥協紅線（Hard Guardrails）
1. **最小範圍修補（Minimal Diff）**：各前端模組（`index.html`、`assets/app.css`、`assets/*.js`）修改時一律精準修補並保留原檔 UTF-8 編碼與換行符號（LF）；`.bat` 腳本須保留 `chcp 65001`。
2. **禁止手改自動產出物 `decks.json`**：`decks.json` 由 `scripts/build_manifest.py` 自動掃描 `decks/` 產生，新增／修改題庫後一律執行腳本重產（或由 GitHub Actions 自動更新），禁止手工編輯 `decks.json`。
3. **禁止竄改測試求過關（No Test Tampering）**：嚴禁透過刪除斷言、`skip` 測試或放寬欄位驗證來假裝通過測試。
4. **三振熔斷機制（3-Strike Circuit Breaker）**：同一錯誤嘗試修復 **2～3 次仍失敗時，強制停手**，還原失敗異動，列出根因與 2 個替代方案向使用者請示，禁止陷入無限修錯迴圈。
5. **公開倉庫零隱私與零機密外洩**：本專案部署於**公開 GitHub Pages**，嚴禁提交任何學生個資、真實姓名、API Key、密碼、權杖、個人本機絕對路徑（如 `C:\Users\...`）或未授權的私人雲端硬碟連結。
6. **零外部依賴**：`scripts/*.py` 與 `tests/verify_learn.py` 僅限使用 Python 3 內建標準庫；前端採 100% 原生 HTML/CSS/JS 與內聯 SVG 圖示（零外部 CDN、零 Node/npm 套件）。
7. **禁止盲目 `git add -A` 與帶錯存檔**：Commit 前必先檢視 `git status -s` 與 `git diff --stat`，確認無暫存檔／機密檔且驗證全過後，才明確 `git add <指定檔案>`；任一測試或本機實測失敗嚴禁建還原點。

## 3. 風險分級推進閉環（依改動規模執行，不浪費額度）

| 風險等級 | 適用情境 | 強制執行步驟 |
| :--- | :--- | :--- |
| **L1 輕量** | 純註解、文案微調、於 `decks/<年級學期>/` 新增標準 CSV | 執行 `python scripts/build_manifest.py` → `python tests/verify_learn.py` → 精準 `git add` 建還原點。 |
| **L2 標準** | 單一樣式調整、按鈕互動微調、一般 Bug 修復 | 1. 執行全套自動化驗證＋補防回歸守門 → 2. 本機瀏覽器快速確認受影響斷點 → 3. 精準建還原點。 |
| **L3 關鍵** | RWD 版面重構、SRS 排程／存檔結構異動、CSV 解析器修改、Workflow／掃描腳本改版 | L2 全步驟 ＋ **本機 `127.0.0.1` 無快取伺服器三裝置實測**（手機 `390×844`、平板直立 `768×1024`、桌機 `1280×800`，驗證 Console 零 Error、無直排折行、單頁完整顯示後立即關伺服器）＋ **`AGENTS.md` 對齊與快照** ＋ 建立 `restore-point-*` Tag。 |

### `AGENTS.md` 自動對齊與前版快照規則
- 凡涉及架構調整、新增腳本／測試、`localStorage` Key 異動或新增紅線時：**先將舊版 `AGENTS.md` 備份至 `backups/agents_snapshots/AGENTS_<YYYYMMDD>_<前版short_hash>.md`**，再同步更新本檔，確保新對話視窗永遠與實際檔案 100% 對齊。
- 完成後精簡回報：**測試項數與結果、三裝置實測摘要、是否更新 `AGENTS.md`（含快照檔名）與新 Commit Hash／Tag**。

## 4. 跨裝置與多工具協作
- **手機／平板 Gemini 施工單接力**：以本機 Git 專案為唯一真相來源；收到外部修改檔或新題庫 CSV 時，先跑 `git status`／`git diff` 安全合併，再依第 3 節對應等級完成驗證與還原點。階段完成後建議開新對話視窗保持上下文乾淨。
- **GitHub 自動同步與部署**：開工前確認工作區乾淨並 `git pull`；收工通過驗證後 `git push --follow-tags` 推送至 `main`，`.github/workflows/deploy.yml` 會自動重產 `decks.json`、執行驗證並於約 30 秒內部署上線。

## 5. 分層文件指標（保持本檔精悍，長篇細節外移）
- 專案操作與加課手冊：`README.md`（或 `guide.html`）
- 專案層級自動化技能：`.agents/skills/`
- 歷次規範快照備份：`backups/agents_snapshots/`（查還原點標籤：`git tag -n`）

## 6. 本專案專屬對齊區（`learn` — AI 科學單字記憶教練・方案 A）
- **專案名稱與定位**：`learn` — AI 科學單字記憶教練（GitHub Pages：`https://jliao8112-boop.github.io/learn/`），採「資料夾即分類＋GitHub Actions 自動掃描」零套件靜態架構，提供國小家長與學生免安裝、免註冊、免下載題庫的跨平台英語單字卡練習。
- **執行環境與技術棧**：
  - 前端：純原生 HTML5 + CSS3 + Vanilla ES6 JS + 內聯 SVG 圖示 + PWA `manifest.json` + Web Speech API `speechSynthesis` + `localStorage`（**零外部 CDN 依賴**）。
  - 自動化與測試：Python 3 內建標準庫（零第三方套件）＋ GitHub Actions 自動部署（Pages Source 設為 **GitHub Actions**）。
- **核心檔案與相依結構**：
  - `index.html`：精簡語意 HTML 骨架（內嵌純 ES5 啟動設定自檢與異常自動卸除看門狗、支援 `?purge=1` 強制清舊資料、內聯 18 枚 SVG 圖示 Sprite、PWA meta 與 `manifest.json`、統一快取版本參數 `?v=` 引入 `assets/app.css` 與 `assets/*.js`，無 inline `onclick`）。
  - `manifest.json` ＋ `assets/icon.svg`：PWA 行動端「加入主畫面」捷徑與向量圖示。
  - `assets/app.css`：樣式、`height: 100vh; height: 100dvh;` 雙備援（防舊行動瀏覽器白屏）、`.ui-icon`（`pointer-events: none`）、`touch-action: manipulation`、長句與文法題自適應字級（`data-word-len`）、文法對照排版（`.word-contrast`）、首頁子分類與搜尋列樣式及四段 RWD 斷點規則（含 `.icon-btn` `box-sizing: border-box` 與 `.card-image { display: none !important; }`）。
  - `assets/csv.js`（`window.LearnCSV`）：RFC-4180 CSV 解析器、關聯詞雙格式解析（`;`/`|` 與 `/`/`()`，含 `\|` 轉義清洗）、`無` 字過濾、文法對照拆分（`splitGrammarContrast`）與英文 TTS 朗讀清理（`cleanTextForTTS`）。
  - `assets/srs.js`（`window.LearnSRS`）：SRS 四段排程純邏輯模組（零 DOM 依賴）。
  - `assets/storage.js`（`window.LearnStorage`）：各課獨立存檔與字體設定管理（保留鍵名 `ai_flashcard_progress_map_v3` / `ai_flashcard_font_size_v3`，內建題庫精簡儲存 `remainingKeys` 並向下相容舊結構，具備 `QuotaExceededError` 自動清理與提示、`hasActiveProgress()` 一致進度判斷、`clearAllAppData()` 一鍵卸除全部舊資料）。
  - `assets/app.js`：主控模組（`decks.json` 與 `encodeURI(item.file)` 載入、大分類頁籤＋子分類分區＋即時搜尋、舊版進度自動遷移與失效紀錄清理 `reconcileSavedProgressWithManifest`、雙擊防呆一鍵卸除舊資料並重整、全 DOM API／`textContent`／`createElementNS` 安全渲染零 `innerHTML`、自適應字級與文法對照呈現、無關聯詞自動隱藏區塊、`audio_url` 優先播放與 `en-US` TTS 降級、三段語速與字體、自動播放、網址參數 `?deck=<id>&group=<group>`、自訂 CSV 匯入）。
  - `decks/<大分類>/<子分類>/NN_課名_副標題.csv`（亦相容單層 `decks/<年級學期>/*.csv`）：題庫資料夾（第一層＝首頁大分類頁籤、第二層＝子分類分區；自動依學齡階段／中文年級／中文序數自然排序；檔名含「總複習／複習」自動套用金色跨欄橫幅；固定 UTF-8 編碼、11 欄：`word, audio_url, image_url, pos, zh, forms, example_en, example_zh, phonics, fake_pron, mnemonic`）。
  - `decks.json`：**自動產出之題庫總目錄**（禁止手改，由 `scripts/build_manifest.py` 產生，含 `group` 與 `subgroup`）。
  - `scripts/build_manifest.py`：自動掃描 `decks/`、驗證 11 欄標題列與有效題數、智慧拆解長檔名並依學齡／年級／中文序數自然排序產出 `decks.json`（支援 `--check` 與 `--lint`）。
  - `scripts/dev_server.py`：本機無快取測試伺服器（強制 `Cache-Control: no-store`，防實測讀到舊快取）。
  - `publish_decks.bat`：Windows 雙擊一鍵同步遠端、重產 `decks.json`、跑守門測試並精準推送 `decks/` 與 `decks.json` 腳本（含 `chcp 65001`、`PYTHONUTF8=1` 與 `--dry-run`）。
  - `tests/verify_learn.py`：全專案自動化守門測試（同步性、CSV 11 欄標題列、版本參數一致、零外部 CDN、PWA 與全前端安全／紅線／RWD 掃描、`_site/` 部署隔離與自然排序驗證）。
  - `README.md`：一頁式加課、本機測試與維護速查手冊。
  - `.github/workflows/deploy.yml`：推上 `main` 時自動重產 `decks.json`、跑測試、僅組裝公開檔案至 `_site/`（`index.html`、`decks.json`、`manifest.json`、`decks/`、`assets/`）並部署至 GitHub Pages（隔離開發檔與備份檔）。
- **本專案專屬設計紅線（修改時不可破壞）**：
  1. **隱藏配圖＋單頁完整顯示**：維持 `.card-image { display: none !important; }`，不得恢復上方圖片區塊以免擠壓例句。
  2. **四段 RWD 斷點守門**：
     - 手機（`≤ 600px`）：頂欄上下兩列（上排統計膠囊、下排功能按鈕等寬），底部 SRS 按鈕上圖示下文字不折行。
     - 平板直立（`601px–899px`）：頂欄 `.deck-badge` 與 `.stat-chip` 保留 `white-space: nowrap; flex-shrink: 0`。
     - 平板橫放／筆電／桌機（`≥ 900px` 橫向或 `≥ 1080px`）：翻面維持左右雙欄（28%／72%）。
     - 首頁不加回漸層表頭橫幅；`#welcome-screen` 子區塊保留 `flex-shrink: 0`；底部間距維持精簡（`8px–10px + env(safe-area-inset-bottom)`）。
  3. **跨平台與存檔相容守門**：
     - `<input type="file" id="csv-upload-main">` 嚴禁加上 `accept=".csv"`（防 iOS Safari 選檔反灰）。
     - `localStorage` 鍵名 `ai_flashcard_progress_map_v3` 與 `ai_flashcard_font_size_v3` 不可更名或破壞相容；所有存取包在 `try/catch` 內。
     - 嚴禁使用原生 `alert()`／`confirm()`／`prompt()`，提示一律使用 `#app-toast`。
     - 讀取題庫 URL 須保留 `encodeURI(item.file)` 以相容中文資料夾與檔名。
  4. **文案與說明規範**：不使用「新手」字眼、不加入 LINE 分享按鈕；對外分享連結附帶 `?openExternalBrowser=1`。
- **自動化測試與建置指令**：
  - 重新掃描題庫清單：`python scripts/build_manifest.py`
  - 題庫品質稽核：`python scripts/build_manifest.py --lint`
  - 全套自動化守門測試：`python tests/verify_learn.py`
  - 本機無快取實測：`python scripts/dev_server.py`（於 `http://127.0.0.1:8000/` 實測三種裝置寬度與 Console 零錯誤，測完即關）
- **部署指令**：通過驗證後 `git add <指定檔案>` → `git commit` → `git push --follow-tags` 至 `main`，GitHub Actions 自動更新 `decks.json` 並部署至 `https://jliao8112-boop.github.io/learn/`。
- **最新里程碑還原點**：`restore-point-v2.8-auto-recover`（Git Tag ＋ 本機 ZIP＋SHA-256 驗證快照於 `backups/restore_points/`）
