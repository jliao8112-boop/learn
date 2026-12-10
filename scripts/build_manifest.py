#!/usr/bin/env python3
"""
自動掃描 decks/ 資料夾內所有 CSV 題庫並產生 decks.json。
零第三方套件依賴，僅使用 Python 3 內建標準庫。

命名規則：
  decks/<年級或學期資料夾>/<兩位編號>_<課名>_<副標題>.csv
  範例：decks/四上英語/01_第一課_天氣與教室用語.csv
  - 檔名前綴編號（如 01_）決定排序，顯示時自動隱藏
  - 檔名含「總複習」或「複習」自動套用金色跨欄橫幅與 🏆 圖示
"""

import csv
import hashlib
import json
import os
import re
import sys
from pathlib import Path

for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8", errors="replace")

ROOT_DIR = Path(__file__).resolve().parent.parent
DECKS_DIR = ROOT_DIR / "decks"
MANIFEST_PATH = ROOT_DIR / "decks.json"

THEMES = ["theme-l1", "theme-l2", "theme-l3", "theme-l4"]
EMOJIS = ["☀️", "⏰", "✏️", "🧭", "📘", "🚀", "🎈", "🧩"]
EXPECTED_HEADERS = [
    "word", "audio_url", "image_url", "pos", "zh",
    "forms", "example_en", "example_zh", "phonics", "fake_pron", "mnemonic",
]
ZH_GRADE_MAP = {
    "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6,
    "七": 7, "八": 8, "九": 9, "十": 10,
}


def group_sort_key(group: str):
    """自然排序年級／學期分組（支援編號前綴與中文年級如 三上 < 三下 < 四上 < 五上 < 六上）"""
    m_num = re.match(r"^(\d+)[_\-\s]+(.+)$", group)
    if m_num:
        return (0, int(m_num.group(1)), 0, m_num.group(2))
    m_zh = re.match(r"^([一二三四五六七八九十])(年級)?([上下])?", group)
    if m_zh:
        grade_num = ZH_GRADE_MAP.get(m_zh.group(1), 99)
        term_num = 0 if m_zh.group(3) == "上" else (1 if m_zh.group(3) == "下" else 2)
        return (1, grade_num, term_num, group)
    return (2, 999, 9, group)


def parse_filename(stem: str):
    """解析 '01_第一課_天氣與教室用語' -> (sort_key, title, subtitle)"""
    order = 999
    rest = stem
    m = re.match(r"^(\d+)[_\-\s]+(.+)$", stem)
    if m:
        order = int(m.group(1))
        rest = m.group(2).strip()
    parts = rest.split("_", 1)
    title = parts[0].strip()
    subtitle = parts[1].strip() if len(parts) > 1 else ""
    return order, title, subtitle


def count_valid_csv_cards(csv_path: Path) -> int:
    """驗證 CSV 為 UTF-8、11 欄結構並回傳有效題數"""
    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.reader(f)
        rows = list(reader)
    if len(rows) < 2:
        raise ValueError(f"{csv_path}: 至少須包含標題列與 1 筆單字資料")
    header = [cell.strip() for cell in rows[0]]
    if header[:11] != EXPECTED_HEADERS:
        raise ValueError(f"{csv_path}: 標題列不符 11 欄規範（預期 {EXPECTED_HEADERS}，實際 {header[:11]}）")
    valid = 0
    for idx, row in enumerate(rows[1:], start=2):
        if not any(cell.strip() for cell in row):
            continue
        if len(row) < 11:
            raise ValueError(f"{csv_path} 第 {idx} 列欄位不足（需至少 11 欄，實際 {len(row)} 欄）")
        if row[0].strip():
            valid += 1
    if valid == 0:
        raise ValueError(f"{csv_path}: 未偵測到有效單字列")
    return valid


def make_stable_id(rel_posix_path: str) -> str:
    """依相對路徑產生固定 ASCII ID，供 localStorage 獨立存檔與 ?deck= 網址參數使用"""
    digest = hashlib.sha1(rel_posix_path.encode("utf-8")).hexdigest()[:8]
    return f"d_{digest}"


def build_manifest_data() -> dict:
    if not DECKS_DIR.exists():
        raise FileNotFoundError(f"找不到題庫目錄：{DECKS_DIR}")

    discovered = []
    for csv_path in sorted(DECKS_DIR.rglob("*.csv")):
        rel = csv_path.relative_to(ROOT_DIR).as_posix()
        rel_in_decks = csv_path.relative_to(DECKS_DIR)
        group = rel_in_decks.parts[0] if len(rel_in_decks.parts) > 1 else "預設題庫"
        order, short_title, subtitle = parse_filename(csv_path.stem)
        count = count_valid_csv_cards(csv_path)

        # 若資料夾名包含「四上」等簡稱且課名未重複前綴，可自動補上簡潔前綴
        prefix_match = re.match(r"^([一二三四五六][上下])", group)
        if prefix_match and not short_title.startswith(prefix_match.group(1)):
            display_title = f"{prefix_match.group(1)} {short_title}"
        else:
            display_title = short_title

        discovered.append({
            "group": group,
            "order": order,
            "stem": csv_path.stem,
            "id": make_stable_id(rel),
            "title": display_title,
            "subtitle": subtitle,
            "file": rel,
            "count": count,
        })

    # 依中文年級／學期自然順序、編號、檔名穩定排序
    discovered.sort(key=lambda x: (group_sort_key(x["group"]), x["order"], x["stem"]))

    decks = []
    group_counter = {}
    for item in discovered:
        g = item["group"]
        idx = group_counter.get(g, 0)
        group_counter[g] = idx + 1

        is_review = ("總複習" in item["title"]) or ("複習" in item["title"])
        theme = "theme-all" if is_review else THEMES[idx % len(THEMES)]
        emoji = "🏆" if is_review else EMOJIS[idx % len(EMOJIS)]
        span = 2 if is_review else 1

        decks.append({
            "id": item["id"],
            "group": g,
            "title": item["title"],
            "subtitle": item["subtitle"],
            "file": item["file"],
            "count": item["count"],
            "emoji": emoji,
            "theme": theme,
            "span": span,
        })

    return {
        "version": "2.0",
        "generated_by": "scripts/build_manifest.py",
        "decks": decks,
    }


def lint_csv_quality(csv_path: Path) -> list:
    """稽核單一 CSV 題庫內容品質，回傳警示訊息清單（不阻斷有效題庫建置）"""
    warnings = []
    seen_words = {}
    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        rows = list(csv.reader(f))
    rel = csv_path.relative_to(ROOT_DIR).as_posix()
    for idx, row in enumerate(rows[1:], start=2):
        if not any(cell.strip() for cell in row) or len(row) < 11:
            continue
        word = row[0].strip()
        forms = row[5].strip()
        example_en = row[6].strip()
        fake_pron = row[9].strip()
        if not word:
            continue
        w_key = word.lower()
        if w_key in seen_words:
            warnings.append(f"{rel} 第 {idx} 列重複單字「{word}」（首次出現於第 {seen_words[w_key]} 列）")
        else:
            seen_words[w_key] = idx
        if not example_en:
            warnings.append(f"{rel} 第 {idx} 列「{word}」缺少英文例句")
        if "|中文" in forms:
            warnings.append(f"{rel} 第 {idx} 列「{word}」關聯詞含有佔位字樣「{forms}」")
        if fake_pron and fake_pron != "無" and re.search(r"[A-Za-z]", fake_pron):
            warnings.append(f"{rel} 第 {idx} 列「{word}」輔助發音含英文字母「{fake_pron}」")
    return warnings


def lint_all_decks() -> list:
    """掃描 decks/ 下所有 CSV 並彙整品質警示"""
    all_warnings = []
    if not DECKS_DIR.exists():
        return all_warnings
    for csv_path in sorted(DECKS_DIR.rglob("*.csv")):
        all_warnings.extend(lint_csv_quality(csv_path))
    return all_warnings


def main():
    check_only = "--check" in sys.argv
    lint_only = "--lint" in sys.argv
    manifest = build_manifest_data()
    serialized = json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"

    if lint_only:
        warnings = lint_all_decks()
        if warnings:
            print(f"⚠️ 題庫內容稽核完成，共偵測到 {len(warnings)} 筆可選修正建議：")
            for w in warnings:
                print(f"  - {w}")
        else:
            print("✅ 題庫內容品質稽核全數乾淨無警示！")
        return

    if check_only:
        if not MANIFEST_PATH.exists():
            print("❌ 找不到 decks.json，請執行 python3 scripts/build_manifest.py 產生", file=sys.stderr)
            sys.exit(1)
        current = MANIFEST_PATH.read_text(encoding="utf-8")
        if current != serialized:
            print("❌ decks.json 與 decks/ 目錄不同步，請執行 python3 scripts/build_manifest.py 更新", file=sys.stderr)
            sys.exit(1)
        print(f"✅ decks.json 同步無誤（共 {len(manifest['decks'])} 份題庫，{sum(d['count'] for d in manifest['decks'])} 題）")
        return

    MANIFEST_PATH.write_text(serialized, encoding="utf-8", newline="\n")
    total_cards = sum(d["count"] for d in manifest["decks"])
    print(f"✅ 已產生 decks.json：共 {len(manifest['decks'])} 份題庫，合計 {total_cards} 題")


if __name__ == "__main__":
    main()
