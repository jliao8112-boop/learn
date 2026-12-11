#!/usr/bin/env python3
"""
learn 專案自動化防回歸守門測試（零第三方套件依賴）。
執行方式：python3 tests/verify_learn.py
"""

import csv
import json
import os
import re
import subprocess
import sys
from pathlib import Path

for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8", errors="replace")

ROOT_DIR = Path(__file__).resolve().parent.parent
INDEX_HTML = ROOT_DIR / "index.html"
ASSETS_DIR = ROOT_DIR / "assets"
MANIFEST_PATH = ROOT_DIR / "decks.json"

REQUIRED_ASSETS = [
    "app.css",
    "csv.js",
    "srs.js",
    "storage.js",
    "app.js",
]

EXPECTED_CSV_HEADERS = [
    "word", "audio_url", "image_url", "pos", "zh",
    "forms", "example_en", "example_zh", "phonics", "fake_pron", "mnemonic",
]


def assert_true(cond: bool, msg: str):
    if not cond:
        print(f"❌ 測試失敗：{msg}", file=sys.stderr)
        sys.exit(1)
    print(f"  ✓ {msg}")


def main():
    print("🔍 開始執行 learn 專案自動化驗證...")

    # 1. 檢查 decks.json 與 decks/*.csv 同步及 11 欄結構
    child_env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8")
    res = subprocess.run(
        [sys.executable, str(ROOT_DIR / "scripts" / "build_manifest.py"), "--check"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=child_env,
    )
    assert_true(res.returncode == 0, f"decks.json 與 decks/ 題庫同步驗證通過（{res.stdout.strip() or res.stderr.strip()}）")

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    decks = manifest.get("decks", [])
    assert_true(len(decks) > 0, f"至少包含 1 份有效題庫（目前 {len(decks)} 份）")

    seen_ids = set()
    for d in decks:
        assert_true(d["id"] not in seen_ids, f"題庫 ID 唯一：{d['id']}（{d['title']}）")
        seen_ids.add(d["id"])
        csv_file = ROOT_DIR / d["file"]
        assert_true(csv_file.exists(), f"題庫檔案存在：{d['file']}")
        with csv_file.open("r", encoding="utf-8-sig", newline="") as f:
            header = [c.strip() for c in next(csv.reader(f), [])]
        assert_true(header[:11] == EXPECTED_CSV_HEADERS, f"題庫標題列符合 11 欄規範：{d['file']}")

    # 1.5 檢查全題庫資料內容品質守門（防欄位右移錯位、注音誤植、格式污染、重複題目）
    col_count_errors = []
    shift_errors = []
    backslash_errors = []
    ellipsis_pron_errors = []
    zhuyin_typo_errors = []
    dup_word_errors = []
    corrupt_cell_errors = []
    spreadsheet_err_re = re.compile(r"^(?:#REF!|#NAME\?|#VALUE!|#N/A|#DIV/0!)$", re.I)

    for d in decks:
        csv_file = ROOT_DIR / d["file"]
        with csv_file.open("r", encoding="utf-8-sig", newline="") as f:
            rows = list(csv.reader(f))
        seen_words = {}
        for row_idx, row in enumerate(rows[1:], start=2):
            if not any(c.strip() for c in row):
                continue
            if len(row) != 11:
                col_count_errors.append(f"{d['file']}:{row_idx}（實際 {len(row)} 欄）")
                continue
            word, _, _, _, zh, forms, ex_en, ex_zh, phonics, fake_pron, _ = [c.strip() for c in row]
            wkey = re.sub(r"\s+", " ", word).lower()
            if wkey:
                if wkey in seen_words:
                    dup_word_errors.append(f"{d['file']}:{row_idx}「{word}」與第 {seen_words[wkey]} 列重複")
                else:
                    seen_words[wkey] = row_idx
            if (
                forms.endswith("\\")
                or (ex_en and ex_en != "無" and not re.search(r"[A-Za-z]", ex_en))
                or (ex_zh and ex_zh != "無" and not re.search(r"[\u4e00-\u9fff]", ex_zh))
                or (phonics.endswith("。") and not re.search(r"[A-Za-z「」/\[\]]", phonics))
            ):
                shift_errors.append(f"{d['file']}:{row_idx}「{word}」（forms={forms[:20]}, phonics={phonics[:20]}）")
            if r"\|" in forms:
                backslash_errors.append(f"{d['file']}:{row_idx}「{word}」")
            if re.match(r"^\.\.\.\s*\(", fake_pron):
                ellipsis_pron_errors.append(f"{d['file']}:{row_idx}「{word}」（{fake_pron}）")
            if re.search(r"[\u4e00-\u9fff]-[\u3105-\u3129]|[\u3105-\u3129]-[\u4e00-\u9fff]|-\s*-", fake_pron):
                zhuyin_typo_errors.append(f"{d['file']}:{row_idx}「{word}」（{fake_pron}）")
            for cell in row:
                if "\ufffd" in cell or spreadsheet_err_re.match(cell.strip()):
                    corrupt_cell_errors.append(f"{d['file']}:{row_idx}「{word}」")
                    break

    assert_true(not col_count_errors, f"所有題庫每一資料列均為精準 11 欄（異常：{col_count_errors[:3]}）")
    assert_true(not shift_errors, f"所有題庫無欄位右移錯位（forms／例句中英文皆對齊；異常：{shift_errors[:3]}）")
    assert_true(not backslash_errors, f"所有題庫 forms 欄無殘留 Markdown 轉義 \\|（異常：{backslash_errors[:3]}）")
    assert_true(not ellipsis_pron_errors, f"所有題庫 fake_pron 無殘留 ... () 截斷格式（異常：{ellipsis_pron_errors[:3]}）")
    assert_true(not zhuyin_typo_errors, f"所有題庫注音發音無誤植中文字或缺漏符號（異常：{zhuyin_typo_errors[:3]}）")
    assert_true(not dup_word_errors, f"單一題庫內無重複單字／題目（異常：{dup_word_errors[:3]}）")
    assert_true(not corrupt_cell_errors, f"所有題庫無亂碼字元或試算表錯誤代碼（異常：{corrupt_cell_errors[:3]}）")

    # 2. 檢查前端主程式與模組檔案存在
    assert_true(INDEX_HTML.exists(), "主程式 index.html 存在")
    html = INDEX_HTML.read_text(encoding="utf-8")

    asset_texts = {}
    asset_versions = set()
    for name in REQUIRED_ASSETS:
        asset_path = ASSETS_DIR / name
        assert_true(asset_path.exists(), f"前端靜態模組存在：assets/{name}")
        asset_texts[name] = asset_path.read_text(encoding="utf-8")
        ver_match = re.search(rf"assets/{re.escape(name)}\?v=([0-9A-Za-z._-]+)", html)
        assert_true(ver_match is not None, f"index.html 已正確引入 assets/{name} 並附帶快取版本參數 ?v=")
        asset_versions.add(ver_match.group(1))
    assert_true(len(asset_versions) == 1, f"所有靜態資產快取版本號一致：{sorted(asset_versions)}")

    css_text = asset_texts["app.css"]
    csv_js = asset_texts["csv.js"]
    srs_js = asset_texts["srs.js"]
    storage_js = asset_texts["storage.js"]
    app_js = asset_texts["app.js"]
    all_js = "\n".join([csv_js, srs_js, storage_js, app_js])
    all_frontend = "\n".join([html, css_text, all_js])

    # 3. 檢查不可妥協紅線（掃描全部前端檔案）
    assert_true(".card-image { display: none !important; }" in css_text, "維持隱藏上方配圖（單頁完整顯示）")
    assert_true("encodeURI(item.file)" in app_js, "CSV 讀取具備 encodeURI() 支援中文資料夾與檔名")
    assert_true("ai_flashcard_progress_map_v3" in storage_js, "保留各課獨立存檔鍵名 ai_flashcard_progress_map_v3")
    assert_true("ai_flashcard_font_size_v3" in storage_js, "保留字體大小記憶鍵名 ai_flashcard_font_size_v3")
    assert_true('accept=".csv"' not in all_frontend and "accept='.csv'" not in all_frontend, "未加上 accept=.csv（確保 iOS Safari 可選檔）")
    assert_true("alert(" not in all_frontend and "confirm(" not in all_frontend and "prompt(" not in all_frontend, "未使用原生 alert/confirm/prompt 阻斷視窗")
    assert_true("新手" not in all_frontend, "介面不含「新手」字眼")

    # 4. 檢查 RWD 與資料渲染防回歸守門
    assert_true("box-sizing: border-box;" in css_text and ".icon-btn {" in css_text, "頂欄按鈕具備 box-sizing: border-box 防高度不一致")
    assert_true("@media (min-width: 900px) and (orientation: landscape), (min-width: 1080px)" in css_text and "flex: 0 0 28%;" in css_text, "保留桌機／橫向翻面 28%/72% 左右雙欄斷點")
    assert_true("@media (max-width: 899px) and (min-width: 601px)" in css_text, "保留平板直立斷點（601px–899px）")
    assert_true("@media (max-width: 600px)" in css_text and ".srs-main { flex-direction: column;" in css_text, "保留手機斷點（<=600px）與底部 SRS 上圖下字防折行")
    assert_true("white-space: nowrap; flex-shrink: 0;" in css_text, "頂欄標籤與統計膠囊保留 nowrap 防直排折行")
    assert_true("parseRelatedForms(" in csv_js and "normalizeOptionalField(" in csv_js, "具備關聯詞雙格式解析與「無」字過濾")
    assert_true("cleanTextForTTS(" in csv_js and "splitGrammarContrast(" in csv_js, "具備文法對照題上下拆分與 TTS 朗讀清理")
    assert_true("data-word-len" in css_text and "dataset.wordLen" in app_js, "具備長句與文法題自適應字級縮放防爆版")
    assert_true("deck-search-input" in html and "subgroup-header" in app_js, "首頁具備子分類分區與即時搜尋列")
    assert_true(".innerHTML" not in all_js, "所有前端 JS 已全面改用 textContent 與 DOM API（零 innerHTML 拼接防 XSS）")
    assert_true("onclick=" not in html, "index.html 已清除 inline onclick（改由事件監聽統一管理）")

    # 5. 檢查架構優化守門（存檔瘦身、SRS 模組、音檔降級、部署邊界、年級自然排序）
    assert_true("applyRating(" in srs_js and "LearnSRS" in srs_js, "SRS 四段排程已抽離為獨立純邏輯模組 assets/srs.js")
    assert_true("remainingKeys" in storage_js and "reconstructDeckFromSaved(" in storage_js and "hasActiveProgress(" in storage_js, "內建題庫採用 remainingKeys 精簡存檔並具備一致進度判斷")
    assert_true("clearAllAppData(" in storage_js and "reconcileSavedProgressWithManifest(" in app_js, "具備舊版題庫進度自動遷移與一鍵卸除全部舊資料功能")
    assert_true("btn-clear-all-home" in html and "btn-clear-all-modal" in html and "btn-dismiss-resume" in html, "首頁與說明彈窗提供免 confirm 的卸除舊資料與移除單筆紀錄按鈕")
    assert_true("validateStoredSettings()" in html and "triggerAutoRecover(" in html and "__LEARN_APP_READY__" in app_js, "具備啟動設定自檢與異常自動卸除重載看門狗")
    assert_true("btn-copy-dns-url" in html and "chrome://settings/security" in html and "Google (Public DNS)" in html, "說明彈窗與緊急救援畫面提供 Chrome 安全 DNS 切換指引與一鍵複製按鈕")
    assert_true("height: 100vh;" in css_text and "height: 100dvh;" in css_text, "body 同時具備 100vh 與 100dvh 高度備援（防舊版行動瀏覽器白屏）")
    assert_true("pointer-events: none;" in css_text and "touch-action: manipulation;" in css_text, "行動端 SVG 穿透點擊與觸控防延遲樣式已啟用")
    assert_true("QuotaExceededError" in storage_js, "localStorage 具備配額不足容錯與提示機制")
    assert_true("currentCard.audio_url" in app_js and "pickEnglishVoice(" in app_js, "發音引擎支援 audio_url 優先播放與 en-US 語音降級")

    deploy_yml = (ROOT_DIR / ".github" / "workflows" / "deploy.yml").read_text(encoding="utf-8")
    assert_true('path: "_site"' in deploy_yml and 'path: "."' not in deploy_yml and "assets" in deploy_yml and "manifest.json" in deploy_yml, "GitHub Pages 僅發佈 _site/ 公開檔並包含 assets/ 與 manifest.json（隔離開發與備份檔）")

    gitignore_text = (ROOT_DIR / ".gitignore").read_text(encoding="utf-8")
    assert_true("_site/" in gitignore_text and "backups/restore_points/" in gitignore_text, ".gitignore 已排除 _site/ 與 backups/restore_points/")

    sys.path.insert(0, str(ROOT_DIR / "scripts"))
    import build_manifest
    sample_groups = ["六上英語", "四上英語", "三下英語", "五上英語", "三上英語", "四下英語"]
    sorted_groups = sorted(sample_groups, key=build_manifest.group_sort_key)
    expected_groups = ["三上英語", "三下英語", "四上英語", "四下英語", "五上英語", "六上英語"]
    assert_true(sorted_groups == expected_groups, f"中文年級／學期自然排序正確：{sorted_groups}")

    stage_groups = ["國中英文", "高中英文", "國小英語"]
    assert_true(sorted(stage_groups, key=build_manifest.group_sort_key) == ["國小英語", "國中英文", "高中英文"], "學齡大分類自然排序正確（國小 < 國中 < 高中）")

    sample_subgroups = ["國小生活主題", "六年級", "三年級", "國小總複習", "四上英語", "五年級"]
    sorted_subgroups = sorted(sample_subgroups, key=build_manifest.subgroup_sort_key)
    expected_subgroups = ["三年級", "四上英語", "五年級", "六年級", "國小生活主題", "國小總複習"]
    assert_true(sorted_subgroups == expected_subgroups, f"子分類自然排序正確（生活主題排在各年級之後）：{sorted_subgroups}")

    sample_stages = [(999, "第三階段-a", "第三階段"), (999, "第一階段-b", "第一階段"), (999, "第四階段-c", "第四階段"), (999, "第二階段-d", "第二階段")]
    sorted_stages = [x[2] for x in sorted(sample_stages, key=lambda x: build_manifest.item_natural_sort_key(*x))]
    assert_true(sorted_stages == ["第一階段", "第二階段", "第三階段", "第四階段"], f"中文序數階段自然排序正確：{sorted_stages}")

    # 6. 檢查操作手冊與無快取測試伺服器
    readme_path = ROOT_DIR / "README.md"
    assert_true(readme_path.exists(), "專案操作與加課手冊 README.md 存在")
    assert_true("新手" not in readme_path.read_text(encoding="utf-8"), "README.md 不含「新手」字眼")

    dev_server_path = ROOT_DIR / "scripts" / "dev_server.py"
    assert_true(dev_server_path.exists(), "本機無快取預覽腳本 scripts/dev_server.py 存在")
    assert_true("no-store" in dev_server_path.read_text(encoding="utf-8"), "scripts/dev_server.py 強制輸出 Cache-Control: no-store")

    assert_true(callable(getattr(build_manifest, "lint_all_decks", None)), "build_manifest.py 具備 CSV 內容品質稽核函式 lint_all_decks()")

    # 7. 檢查零外部 CDN 依賴（內聯 SVG 圖示）與 PWA 桌面捷徑設定
    assert_true("cdnjs.cloudflare.com" not in html and "font-awesome" not in html, "零外部 CDN 依賴（已全面改用內聯 SVG 圖示，校園內網／離線不破圖）")
    assert_true('id="ic-house"' in html and 'id="ic-volume-high"' in html and 'createIconSvg(' in app_js, "具備完整內聯 SVG 圖示 Sprite 與動態 DOM 建立函式")

    pwa_manifest_path = ROOT_DIR / "manifest.json"
    assert_true(pwa_manifest_path.exists() and 'rel="manifest"' in html, "PWA manifest.json 存在且已於 index.html 引入")
    pwa_data = json.loads(pwa_manifest_path.read_text(encoding="utf-8"))
    assert_true(bool(pwa_data.get("name")) and bool(pwa_data.get("icons")), "PWA manifest.json 結構合法且包含名稱與圖示")

    icon_svg_path = ASSETS_DIR / "icon.svg"
    assert_true(icon_svg_path.exists() and "<svg" in icon_svg_path.read_text(encoding="utf-8"), "PWA 向量圖示 assets/icon.svg 存在且合法")

    og_card_path = ASSETS_DIR / "og-card.jpg"
    assert_true(og_card_path.exists() and og_card_path.read_bytes().startswith(b"\xff\xd8\xff") and og_card_path.stat().st_size < 500 * 1024, "LINE／Open Graph 分享預覽圖 assets/og-card.jpg 存在、格式合法且輕量（<500KB）")

    apple_icon_path = ASSETS_DIR / "apple-touch-icon.png"
    assert_true(apple_icon_path.exists() and apple_icon_path.read_bytes().startswith(b"\x89PNG\r\n\x1a\n"), "平板／iOS 桌面圖示 assets/apple-touch-icon.png 存在且為合法 PNG")

    assert_true(
        'property="og:title"' in html
        and 'property="og:description"' in html
        and 'property="og:image" content="https://jliao8112-boop.github.io/learn/assets/og-card.jpg"' in html
        and 'name="twitter:card"' in html
        and 'rel="apple-touch-icon"' in html,
        "index.html 具備完整 Open Graph、絕對 HTTPS og:image 與 apple-touch-icon（防 LINE 預覽框空白）",
    )

    # 8. 檢查一鍵發佈腳本 publish_decks.bat 紅線守門
    bat_path = ROOT_DIR / "publish_decks.bat"
    assert_true(bat_path.exists(), "一鍵發佈腳本 publish_decks.bat 存在")
    bat_text = bat_path.read_text(encoding="utf-8")
    assert_true("chcp 65001" in bat_text, "publish_decks.bat 保留 chcp 65001 防中文亂碼")
    assert_true("--dry-run" in bat_text, "publish_decks.bat 支援 --dry-run 預覽模式")
    assert_true("git add -A" not in bat_text and "git add ." not in bat_text, "publish_decks.bat 禁止盲目 git add -A（僅精準加入 decks/ 與 decks.json）")
    assert_true(re.search(r"[A-Za-z]:\\", bat_text) is None, "publish_decks.bat 不含硬編碼本機磁碟絕對路徑")

    print("🎉 所有自動化守門測試全部通過！")


if __name__ == "__main__":
    main()
