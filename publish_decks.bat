@echo off
chcp 65001 >nul
set "PYTHONUTF8=1"
set "PYTHONIOENCODING=utf-8"
setlocal enabledelayedexpansion

cd /d "%~dp0"

set "DRY_RUN=0"
if /i "%~1"=="--dry-run" set "DRY_RUN=1"

echo ========================================================
echo   AI 科學單字記憶教練 — 一鍵掃描、測試與部署題庫
echo ========================================================
if "%DRY_RUN%"=="1" (
    echo [預覽模式 --dry-run] 僅執行檢查與預覽，不會提交或推送。
)
echo.

REM 1. 定位 Python 與 Git（避免硬編碼個人絕對路徑）
where python >nul 2>&1
if errorlevel 1 (
    echo [錯誤] 找不到 python 指令，請確認已安裝 Python 3 並加入 PATH。
    goto :FAIL
)

set "GIT_CMD=git"
where git >nul 2>&1
if errorlevel 1 (
    for /d %%D in ("%LOCALAPPDATA%\Microsoft\WinGet\Packages\Git.MinGit_*") do (
        if exist "%%~D\cmd\git.exe" set "GIT_CMD=%%~D\cmd\git.exe"
    )
)
"%GIT_CMD%" --version >nul 2>&1
if errorlevel 1 (
    echo [錯誤] 找不到 git 指令，請確認已安裝 Git / MinGit。
    goto :FAIL
)

echo [1/5] 同步遠端最新紀錄（避免與網頁上傳衝突）...
if "%DRY_RUN%"=="1" (
    "%GIT_CMD%" fetch origin main
    if errorlevel 1 (
        echo [警告] 無法連線遠端檢查，繼續本機驗證。
    )
) else (
    "%GIT_CMD%" pull --rebase --autostash origin main
    if errorlevel 1 (
        echo [錯誤] 同步遠端 main 失敗，請先檢查網路或合併衝突後再重試。
        goto :FAIL
    )
)

echo.
echo [2/5] 掃描 decks/ 並更新 decks.json...
if "%DRY_RUN%"=="1" (
    python scripts/build_manifest.py --check
    if errorlevel 1 (
        echo [提示] 偵測到 decks/ 有新變動，正式執行時將自動更新 decks.json。
    )
) else (
    python scripts/build_manifest.py
    if errorlevel 1 (
        echo [錯誤] 題庫掃描失敗，請檢查新增或修改的 CSV 格式是否為 UTF-8 與 11 欄結構。
        goto :FAIL
    )
)

echo.
echo [3/5] 執行全專案自動化守門測試...
python tests/verify_learn.py
if errorlevel 1 (
    echo [錯誤] 自動化守門測試未通過，已中止推送以保護線上網站！
    goto :FAIL
)

echo.
echo [4/5] 檢查題庫與清單變更狀態...
set "HAS_CHANGES="
for /f "delims=" %%L in ('"%GIT_CMD%" status --porcelain -- decks/ decks.json') do (
    set "HAS_CHANGES=1"
    echo   %%L
)

if not defined HAS_CHANGES (
    echo [完成] decks/ 與 decks.json 目前無任何新變動，無須推送。
    goto :DONE
)

if "%DRY_RUN%"=="1" (
    echo.
    echo [預覽結束] 以上檔案將於正式執行時精準加入並推送至 origin/main。
    goto :DONE
)

echo.
echo [5/5] 精準提交並推送至 GitHub（僅包含 decks/ 與 decks.json）...
"%GIT_CMD%" add -- decks/ decks.json
if errorlevel 1 goto :FAIL

set "COMMIT_MSG="
set /p "COMMIT_MSG=請輸入本次更新說明（直接按 Enter 使用預設說明）： "
if "!COMMIT_MSG!"=="" set "COMMIT_MSG=feat: 更新英語題庫並自動同步 decks.json"

"%GIT_CMD%" commit -m "!COMMIT_MSG!"
if errorlevel 1 (
    echo [錯誤] git commit 失敗，已中止推送。
    goto :FAIL
)

"%GIT_CMD%" push origin main
if errorlevel 1 (
    echo [錯誤] git push 失敗，請確認網路連線或 GitHub 登入授權。
    goto :FAIL
)

echo.
echo ========================================================
echo   推送成功！GitHub Actions 將於約 30 秒內自動驗證並上線
echo   線上網站：https://jliao8112-boop.github.io/learn/?openExternalBrowser=1
echo   部署進度：https://github.com/jliao8112-boop/learn/actions
echo ========================================================
goto :DONE

:FAIL
echo.
echo [中止] 作業未完成，請依上方訊息修正後重試。
if "%DRY_RUN%"=="0" pause
exit /b 1

:DONE
echo.
if "%DRY_RUN%"=="0" pause
exit /b 0
