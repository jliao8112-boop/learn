# AI 科學單字記憶教練（`learn`）

專為國小英語學習設計的**零安裝、免註冊、純靜態**跨平台單字記憶卡網站，部署於 GitHub Pages，支援手機、平板與桌機單頁練習。

- **線上網址**：`https://jliao8112-boop.github.io/learn/?openExternalBrowser=1`
- **指定課別直連**：在網址後加上 `?deck=<題庫ID>` 或 `?group=<年級分組>`（例如 `?deck=d_72b968c0&openExternalBrowser=1`）。

---

## 一、快速加課與更新題庫（放檔即上架）

### 1. 資料夾與檔名規則
將題庫 CSV 放入 `decks/<年級學期>/` 目錄下：

```text
decks/
  三上英語/
    01_第一課_打招呼與名字.csv
  四上英語/
    01_第一課_天氣與教室用語.csv
    05_全冊總複習_完整重點反覆練.csv
```

- **資料夾名稱**＝首頁年級／學期頁籤名稱（自動依中文年級自然排序：`三上 < 三下 < 四上 < 四下 < 五上 < 六上`）。
- **檔名前綴 `NN_`**（如 `01_`、`02_`）＝課別排序，畫面顯示時自動隱藏。
- **檔名格式**：`NN_課名_副標題.csv`。
- **金色總複習橫幅**：課名包含「總複習」或「複習」時，自動套用跨 2 欄金色樣式與 🏆 圖示。

### 2. CSV 格式規範（固定 UTF-8、11 欄）
第 1 列標題必須完全符合以下 11 欄順序：

```csv
word,audio_url,image_url,pos,zh,forms,example_en,example_zh,phonics,fake_pron,mnemonic
```

| 欄位 | 說明與範例 |
| :--- | :--- |
| `word` | 英文單字或句型（必填，如 `sunny`） |
| `audio_url` | 預錄音檔網址或相對路徑（選填；留空時自動使用 `en-US` 語音朗讀） |
| `image_url` | 預留欄位（介面預設隱藏以維持單頁完整顯示） |
| `pos` | 詞性（如 `adj.`、`n.`、`sentence`） |
| `zh` | 中文翻譯（如 `晴朗的`） |
| `forms` | 關聯詞彙，支援 `英文|中文;英文2|中文2`（如 `weather|天氣;forecast|預報`）或舊式 `英文(中文)/英文2(中文2)`；無填 `無` |
| `example_en` | 英文情境例句（含逗號時請以雙引號包住） |
| `example_zh` | 中文例句翻譯 |
| `phonics` | 自然發音重點（無則留空或填 `無`，畫面自動隱藏） |
| `fake_pron` | 輔助發音提示（如 `ㄙ-ㄢ-ㄋ-ㄧ`） |
| `mnemonic` | 聯想記憶秘訣 |

### 3. 更新與發佈流程
- **方式 A（本機點兩下一鍵發佈，最推薦）**：
  1. 將新的 CSV 放入 `decks/<年級學期>/`。
  2. 直接雙擊根目錄的 **`publish_decks.bat`**（會自動同步遠端、更新 `decks.json`、執行全套自動化守門測試，全部通過才精準提交並推送至 `main`；測試未過自動中止不傷線上網站）。
  3. 如需先預覽不推送，可於終端機執行 `publish_decks.bat --dry-run`。
- **方式 B（本機指令手動推送）**：
  1. 放入或修改 `decks/` 內的 CSV。
  2. 執行 `python scripts/build_manifest.py` 自動更新 `decks.json`。
  3. 執行 `python tests/verify_learn.py` 確認所有守門測試通過。
  4. 推送至 GitHub `main` 分支，GitHub Actions 會自動驗證並於約 30 秒內部署上線。
- **方式 C（GitHub 網頁直接上傳）**：
  - 於 GitHub 網頁進入 `decks/<年級學期>/` 拖曳上傳 CSV 並提交至 `main`，GitHub Actions 會自動重產 `decks.json`、驗證並部署。

> **注意**：`decks.json` 為自動產出檔，請勿手動編輯。

---

## 二、本機預覽與維護指令

本專案僅使用 **Python 3 內建標準庫**，不需安裝 Node.js 或任何第三方套件。

| 用途 | 指令 |
| :--- | :--- |
| 重新掃描 `decks/` 並更新 `decks.json` | `python scripts/build_manifest.py` |
| 檢查 `decks.json` 是否與題庫同步 | `python scripts/build_manifest.py --check` |
| 稽核題庫內容品質（重複字／欄位異常警示） | `python scripts/build_manifest.py --lint` |
| 執行全專案自動化守門測試 | `python tests/verify_learn.py` |
| 啟動本機無快取預覽伺服器（防瀏覽器舊快取） | `python scripts/dev_server.py` |

啟動無快取伺服器後，開啟瀏覽器前往 `http://127.0.0.1:8000/` 即可實測，結束後按 `Ctrl + C` 關閉。

---

## 三、專案架構一覽

```text
.
├── index.html                  # 語意 HTML 骨架與內聯圖示
├── manifest.json               # PWA 桌面捷徑設定
├── decks.json                  # 自動產出之題庫清單（勿手改）
├── assets/
│   ├── app.css                 # 樣式與四段 RWD 斷點規則
│   ├── csv.js                  # RFC-4180 CSV 解析與關聯詞雙格式解析
│   ├── srs.js                  # SRS 四段記憶排程純邏輯
│   ├── storage.js              # 各課獨立存檔（remainingKeys 瘦身＋舊版相容）
│   ├── app.js                  # UI 渲染、事件綁定與語音播放主控
│   └── icon.svg                # 網站與桌面捷徑向量圖示
├── decks/                      # 各年級學期題庫 CSV
├── scripts/
│   ├── build_manifest.py       # 題庫掃描、自然排序與品質稽核腳本
│   └── dev_server.py           # 本機無快取測試伺服器
├── tests/
│   └── verify_learn.py         # 自動化防回歸守門測試
└── .github/workflows/deploy.yml # 自動掃描、測試與 _site/ 隔離部署
```
