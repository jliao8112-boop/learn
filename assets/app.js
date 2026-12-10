/**
 * AI 科學單字記憶教練 主控模組
 * 依賴：window.LearnCSV、window.LearnSRS、window.LearnStorage
 */
(function (global) {
    'use strict';

    const CSV = global.LearnCSV;
    const SRS = global.LearnSRS;
    const Storage = global.LearnStorage;

    let manifestDecks = [];
    let activeGroup = 'ALL';
    let searchQuery = '';
    let latestDeckId = null;

    let deck = [];
    let fullDeck = [];
    let totalCards = 0;
    let currentDeckId = '';
    let currentDeckTitle = '';
    let isFlipped = false;
    let stats = { again: 0, hard: 0, good: 0, easy: 0 };

    const speedModes = [
        { name: '慢', rate: 0.5 },
        { name: '一般', rate: 0.7 },
        { name: '正常', rate: 1.0 }
    ];
    let currentSpeedIndex = 1;

    const fontSizeModes = [
        { key: 'normal', name: '標準' },
        { key: 'large', name: '大字' },
        { key: 'xlarge', name: '超大' }
    ];
    let currentFontIndex = 1;

    let isAutoPlaying = false;
    let autoPlayTimer = null;
    const AUTO_PLAY_FRONT_TIME = 3000;
    const AUTO_PLAY_BACK_TIME = 12000;

    let toastTimer = null;
    let currentAudioPlayer = null;
    let isTTSUnlocked = false;

    function showToast(msg) {
        const el = document.getElementById('app-toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
    }

    function createIconSvg(symbolId) {
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('class', 'ui-icon');
        svg.setAttribute('aria-hidden', 'true');
        const use = document.createElementNS(svgNS, 'use');
        use.setAttribute('href', '#' + symbolId);
        svg.appendChild(use);
        return svg;
    }

    function applyFontSize(idx) {
        currentFontIndex = idx;
        const mode = fontSizeModes[currentFontIndex];
        document.body.setAttribute('data-font-size', mode.key);
        const lbl = document.getElementById('fontsize-label');
        if (lbl) lbl.textContent = mode.name;
        Storage.saveFontSize(mode.key);
    }

    function toggleFontSize() {
        const nextIdx = (currentFontIndex + 1) % fontSizeModes.length;
        applyFontSize(nextIdx);
        showToast('🔠 字體大小已切換為：' + fontSizeModes[nextIdx].name);
    }

    function toggleSpeed() {
        currentSpeedIndex = (currentSpeedIndex + 1) % speedModes.length;
        const mode = speedModes[currentSpeedIndex];
        const lbl = document.getElementById('speed-label');
        if (lbl) lbl.textContent = mode.name;
        showToast('🔊 語速已切換為「' + mode.name + '」');
    }

    function spawnConfetti(count) {
        const emojis = ['⭐', '✨', '🎉', '🌟', '💫', '🎈'];
        for (let i = 0; i < count; i++) {
            const el = document.createElement('span');
            el.className = 'confetti-piece';
            el.textContent = emojis[Math.floor(Math.random() * emojis.length)];
            el.style.left = (25 + Math.random() * 50) + 'vw';
            el.style.top = (65 + Math.random() * 15) + 'vh';
            el.style.setProperty('--dx', ((Math.random() - 0.5) * 220) + 'px');
            el.style.setProperty('--dy', (-120 - Math.random() * 180) + 'px');
            el.style.setProperty('--rot', ((Math.random() - 0.5) * 320) + 'deg');
            document.body.appendChild(el);
            setTimeout(() => el.remove(), 900);
        }
    }

    function saveCurrentDeckProgress() {
        Storage.saveDeckProgress(
            {
                deckId: currentDeckId,
                deckTitle: currentDeckTitle,
                deck: deck,
                fullDeck: fullDeck,
                totalCards: totalCards,
                stats: stats
            },
            () => showToast('⚠️ 瀏覽器儲存空間不足，請先重置部分舊課進度')
        );
    }

    function unlockTTS() {
        if (!isTTSUnlocked && 'speechSynthesis' in window) {
            try {
                const silent = new SpeechSynthesisUtterance('');
                silent.volume = 0;
                window.speechSynthesis.speak(silent);
                isTTSUnlocked = true;
                document.removeEventListener('click', unlockTTS);
                document.removeEventListener('touchstart', unlockTTS);
            } catch (e) {}
        }
    }

    function stopAllAudio() {
        if (currentAudioPlayer) {
            try {
                currentAudioPlayer.pause();
                currentAudioPlayer.currentTime = 0;
            } catch (e) {}
            currentAudioPlayer = null;
        }
        if ('speechSynthesis' in window) {
            try { window.speechSynthesis.cancel(); } catch (e) {}
        }
    }

    function pickEnglishVoice() {
        if (!('speechSynthesis' in window) || typeof window.speechSynthesis.getVoices !== 'function') return null;
        const voices = window.speechSynthesis.getVoices() || [];
        return voices.find(v => /^en[-_]US$/i.test(v.lang) && v.localService)
            || voices.find(v => /^en[-_]US$/i.test(v.lang))
            || voices.find(v => /^en/i.test(v.lang))
            || null;
    }

    function speakText(text) {
        if (!text || !('speechSynthesis' in window)) return;
        stopAllAudio();
        setTimeout(() => {
            const u = new SpeechSynthesisUtterance(text);
            u.lang = 'en-US';
            const voice = pickEnglishVoice();
            if (voice) u.voice = voice;
            u.rate = speedModes[currentSpeedIndex].rate;
            window.speechSynthesis.speak(u);
        }, 50);
    }

    function playAudio(type) {
        if (deck.length === 0) return;
        const currentCard = deck[0];
        const rawText = (type === 'word') ? currentCard.word : currentCard.example_en;
        const textToSpeak = (type === 'word') ? CSV.cleanTextForTTS(rawText) : rawText;
        if (type === 'word' && currentCard.audio_url) {
            stopAllAudio();
            try {
                const player = new Audio(currentCard.audio_url);
                player.playbackRate = speedModes[currentSpeedIndex].rate;
                currentAudioPlayer = player;
                player.onerror = () => { if (textToSpeak) speakText(textToSpeak); };
                const p = player.play();
                if (p && typeof p.catch === 'function') {
                    p.catch(() => { if (textToSpeak) speakText(textToSpeak); });
                }
                return;
            } catch (e) {}
        }
        if (textToSpeak) speakText(textToSpeak);
    }

    function refreshResumeBanner() {
        const map = Storage.loadProgressMap();
        const unfinished = Object.values(map)
            .filter(item => Storage.hasActiveProgress(item))
            .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

        const panel = document.getElementById('resume-panel');
        const infoEl = document.getElementById('resume-info');
        if (unfinished.length > 0) {
            const top = unfinished[0];
            const remainCount = Storage.getSavedRemainingCount(top);
            latestDeckId = top.deckId;
            panel.style.display = 'block';
            infoEl.textContent = '';
            infoEl.appendChild(document.createTextNode('📌 最近未完成：「' + (top.deckTitle || '上次題庫') + '」，剩餘 '));
            const remainStrong = document.createElement('b');
            remainStrong.style.color = 'var(--btn-again)';
            remainStrong.style.fontSize = '1.15em';
            remainStrong.textContent = String(remainCount);
            infoEl.appendChild(remainStrong);
            infoEl.appendChild(document.createTextNode(' / ' + top.totalCards + ' 題'));
        } else {
            latestDeckId = null;
            panel.style.display = 'none';
        }
    }

    function getGroupTabLabel(g, count) {
        if (g === 'ALL') return '📚 全部 (' + count + ')';
        if (g.includes('國小')) return '🎒 ' + g + ' (' + count + ')';
        if (g.includes('國中')) return '🎓 ' + g + ' (' + count + ')';
        if (g.includes('高中')) return '🏛️ ' + g + ' (' + count + ')';
        return g + ' (' + count + ')';
    }

    function renderGroupTabs() {
        const tabsEl = document.getElementById('group-tabs');
        const searchWrap = document.getElementById('deck-search-wrap');
        if (searchWrap) {
            searchWrap.style.display = manifestDecks.length >= 8 ? 'flex' : 'none';
        }
        const groups = [];
        manifestDecks.forEach(d => {
            if (d.group && !groups.includes(d.group)) groups.push(d.group);
        });
        if (groups.length <= 1) {
            tabsEl.style.display = 'none';
            activeGroup = 'ALL';
            return;
        }
        tabsEl.style.display = 'flex';
        tabsEl.textContent = '';
        const allGroups = ['ALL', ...groups];
        allGroups.forEach(g => {
            const cnt = g === 'ALL'
                ? manifestDecks.length
                : manifestDecks.filter(d => d.group === g).length;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'group-tab' + (activeGroup === g ? ' active' : '');
            btn.textContent = getGroupTabLabel(g, cnt);
            btn.addEventListener('click', () => {
                activeGroup = g;
                renderGroupTabs();
                renderLessonMenu();
            });
            tabsEl.appendChild(btn);
        });
    }

    function buildLessonCardElement(item, progressMap) {
        const wrap = document.createElement('div');
        wrap.className = 'lesson-card-wrap' + (item.span === 2 ? ' span-2' : '');

        const saved = progressMap[item.id];
        const remainCount = Storage.getSavedRemainingCount(saved);
        const total = (item.count && item.count > 0) ? item.count : ((saved && saved.totalCards) ? saved.totalCards : 0);
        const isCompleted = !!(saved && saved.completed);
        const isInProg = Storage.hasActiveProgress(saved, total);
        const masteredCount = isCompleted ? total : (isInProg ? Math.max(0, total - remainCount) : 0);
        const pct = total > 0 ? Math.round((masteredCount / total) * 100) : 0;

        let badgeText = total > 0 ? (total + ' 題') : '開始練習';
        let badgeClass = 'lesson-count';
        if (isCompleted) {
            badgeText = '🏆 已通關';
            badgeClass += ' done';
        } else if (isInProg) {
            badgeText = '剩 ' + remainCount + ' 題';
            badgeClass += ' in-prog';
        }

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lesson-btn ' + (item.theme || 'theme-l1');

        const topRow = document.createElement('div');
        topRow.className = 'lesson-top-row';

        const left = document.createElement('div');
        left.className = 'lesson-left';
        const emojiSpan = document.createElement('span');
        emojiSpan.className = 'lesson-emoji';
        emojiSpan.textContent = item.emoji || '📘';
        const textBox = document.createElement('div');
        textBox.style.minWidth = '0';
        const titleSpan = document.createElement('span');
        titleSpan.className = 'lesson-title';
        titleSpan.textContent = item.title || '';
        const subSpan = document.createElement('span');
        subSpan.className = 'lesson-sub';
        subSpan.textContent = item.subtitle || '';
        textBox.appendChild(titleSpan);
        if (item.subtitle) textBox.appendChild(subSpan);
        left.appendChild(emojiSpan);
        left.appendChild(textBox);

        const right = document.createElement('div');
        right.className = 'lesson-right';
        const countSpan = document.createElement('span');
        countSpan.className = badgeClass;
        countSpan.textContent = badgeText;
        right.appendChild(countSpan);

        topRow.appendChild(left);
        topRow.appendChild(right);
        btn.appendChild(topRow);

        if (isInProg || isCompleted) {
            const progRow = document.createElement('div');
            progRow.className = 'lesson-prog-row';
            const track = document.createElement('div');
            track.className = 'lesson-prog-track';
            const fill = document.createElement('div');
            fill.className = 'lesson-prog-fill';
            fill.style.width = pct + '%';
            track.appendChild(fill);
            const resetSpan = document.createElement('span');
            resetSpan.className = 'lesson-reset-mini';
            resetSpan.dataset.resetId = item.id;
            resetSpan.textContent = '↻ 重練';
            progRow.appendChild(track);
            progRow.appendChild(resetSpan);
            btn.appendChild(progRow);
        }

        btn.addEventListener('click', (e) => {
            const resetEl = e.target.closest('.lesson-reset-mini');
            if (resetEl) {
                e.stopPropagation();
                Storage.clearDeckProgress(item.id);
                refreshResumeBanner();
                renderLessonMenu();
                showToast('↻ 已重置「' + item.title + '」進度');
                return;
            }
            openDeckFromManifest(item, false);
        });

        wrap.appendChild(btn);
        return wrap;
    }

    function renderLessonMenu() {
        const container = document.getElementById('lesson-grid');
        container.textContent = '';
        const progressMap = Storage.loadProgressMap();
        const kw = searchQuery.trim().toLowerCase();

        const list = manifestDecks.filter(d => {
            if (activeGroup !== 'ALL' && d.group !== activeGroup) return false;
            if (!kw) return true;
            const hay = [d.group, d.subgroup, d.title, d.subtitle].join(' ').toLowerCase();
            return hay.includes(kw);
        });

        if (list.length === 0) {
            const emptyBox = document.createElement('div');
            emptyBox.className = 'search-empty-box';
            const msg = document.createElement('div');
            msg.textContent = '找不到符合「' + searchQuery.trim() + '」的題庫，試試看其他關鍵字吧！';
            const resetBtn = document.createElement('button');
            resetBtn.type = 'button';
            resetBtn.className = 'group-tab active';
            resetBtn.textContent = '顯示全部題庫';
            resetBtn.addEventListener('click', () => {
                searchQuery = '';
                const input = document.getElementById('deck-search-input');
                const clr = document.getElementById('btn-clear-search');
                if (input) input.value = '';
                if (clr) clr.style.display = 'none';
                activeGroup = 'ALL';
                renderGroupTabs();
                renderLessonMenu();
            });
            emptyBox.appendChild(msg);
            emptyBox.appendChild(resetBtn);
            container.appendChild(emptyBox);
            return;
        }

        // 依「大分類 / 子分類」建立分區，讓大量題庫條理分明
        const sectionMap = new Map();
        list.forEach(item => {
            const secTitle = activeGroup === 'ALL'
                ? (item.subgroup ? (item.group + ' · ' + item.subgroup) : item.group)
                : (item.subgroup || item.group);
            if (!sectionMap.has(secTitle)) sectionMap.set(secTitle, []);
            sectionMap.get(secTitle).push(item);
        });

        const showHeaders = sectionMap.size > 1 || list.some(d => d.subgroup);
        sectionMap.forEach((items, secTitle) => {
            const block = document.createElement('section');
            block.className = 'subgroup-block';

            if (showHeaders && secTitle) {
                const header = document.createElement('div');
                header.className = 'subgroup-header';
                const titleEl = document.createElement('span');
                titleEl.className = 'subgroup-title';
                titleEl.textContent = secTitle;
                const totalQ = items.reduce((acc, it) => acc + (it.count || 0), 0);
                const metaEl = document.createElement('span');
                metaEl.className = 'subgroup-meta';
                metaEl.textContent = items.length + ' 份 · ' + totalQ + ' 題';
                header.appendChild(titleEl);
                header.appendChild(metaEl);
                block.appendChild(header);
            }

            const grid = document.createElement('div');
            grid.className = 'lesson-grid';
            items.forEach(item => {
                grid.appendChild(buildLessonCardElement(item, progressMap));
            });
            block.appendChild(grid);
            container.appendChild(block);
        });
    }

    function reconcileSavedProgressWithManifest() {
        if (!Array.isArray(manifestDecks) || manifestDecks.length === 0) return;
        const map = Storage.loadProgressMap();
        const validIds = new Set(manifestDecks.map(d => d.id));
        const byTitle = new Map();
        manifestDecks.forEach(d => {
            if (d.title && !byTitle.has(d.title)) byTitle.set(d.title, d);
        });
        let changed = false;
        Object.keys(map).forEach(id => {
            if (validIds.has(id) || Storage.isCustomDeckId(id)) return;
            const entry = map[id];
            const matched = entry && entry.deckTitle ? byTitle.get(entry.deckTitle) : null;
            if (matched && !map[matched.id]) {
                map[matched.id] = Object.assign({}, entry, { deckId: matched.id, deckTitle: matched.title });
                delete map[id];
                changed = true;
            } else if (!entry || !Array.isArray(entry.deck) || entry.deck.length === 0) {
                delete map[id];
                changed = true;
            }
        });
        if (changed) {
            Storage.saveProgressMap(map, '');
        }
    }

    async function fetchManifest() {
        const statusBox = document.getElementById('deck-status-box');
        try {
            const res = await fetch('decks.json?v=' + Date.now(), { cache: 'no-store' });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const data = await res.json();
            manifestDecks = Array.isArray(data) ? data : (data.decks || []);
            if (manifestDecks.length === 0) {
                statusBox.style.display = 'block';
                statusBox.textContent = '目前 decks.json 中還沒有設定任何題庫。';
                return;
            }
            statusBox.style.display = 'none';
            reconcileSavedProgressWithManifest();
            refreshResumeBanner();
            renderGroupTabs();
            renderLessonMenu();
            handleUrlParams();
        } catch (err) {
            statusBox.style.display = 'block';
            statusBox.textContent = '📂 尚未讀取到遠端題庫清單（decks.json）。請將網站檔案部署於 HTTP 伺服器／GitHub Pages，或點下方按鈕直接選取本機 CSV 檔案練習。';
        }
    }

    async function openDeckFromManifest(item, forceRestart) {
        const saved = !forceRestart ? Storage.loadProgressMap()[item.id] : null;
        const hasSavedProgress = Storage.hasActiveProgress(saved, item.count);
        showToast('⏳ 正在載入「' + item.title + '」...');
        try {
            const res = await fetch(encodeURI(item.file) + '?v=' + Date.now(), { cache: 'no-store' });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const text = await res.text();
            const cards = CSV.parseCSVText(text);
            if (cards.length === 0) {
                showToast('⚠️ 此題庫沒有讀取到有效單字資料');
                return;
            }
            if (hasSavedProgress) {
                const restoredDeck = Storage.reconstructDeckFromSaved(cards, saved);
                if (restoredDeck.length > 0) {
                    startPracticeSession(
                        item.id,
                        item.title,
                        restoredDeck,
                        JSON.parse(JSON.stringify(cards)),
                        cards.length,
                        saved.stats
                    );
                    saveCurrentDeckProgress();
                    showToast('▶ 已接續「' + item.title + '」上次進度（剩 ' + restoredDeck.length + ' 題）');
                    return;
                }
            }
            startPracticeSession(
                item.id,
                item.title,
                cards,
                JSON.parse(JSON.stringify(cards)),
                cards.length,
                { again: 0, hard: 0, good: 0, easy: 0 }
            );
            saveCurrentDeckProgress();
            showToast('✅ 已載入「' + item.title + '」（共 ' + cards.length + ' 題）');
        } catch (err) {
            if (hasSavedProgress && Array.isArray(saved.deck) && saved.deck.length > 0) {
                startPracticeSession(item.id, item.title, saved.deck, saved.fullDeck || saved.deck, saved.totalCards, saved.stats);
                showToast('▶ 已離線接續「' + item.title + '」上次進度（剩 ' + saved.deck.length + ' 題）');
                return;
            }
            showToast('❌ 讀取題庫失敗：請確認 ' + item.file + ' 已上傳');
        }
    }

    function handleUrlParams() {
        try {
            const params = new URLSearchParams(window.location.search);
            const targetGroup = params.get('group');
            if (targetGroup) {
                activeGroup = targetGroup;
                renderGroupTabs();
                renderLessonMenu();
            }
            const targetDeck = params.get('deck');
            if (targetDeck) {
                const found = manifestDecks.find(d => d.id === targetDeck);
                if (found) openDeckFromManifest(found, false);
            }
        } catch (e) {}
    }

    function startPracticeSession(deckId, title, activeCards, originalCards, total, savedStats) {
        stopAutoPlay();
        currentDeckId = deckId;
        currentDeckTitle = title;
        deck = JSON.parse(JSON.stringify(activeCards));
        fullDeck = JSON.parse(JSON.stringify(originalCards));
        totalCards = total;
        stats = Object.assign({ again: 0, hard: 0, good: 0, easy: 0 }, savedStats || {});

        document.getElementById('welcome-screen').style.display = 'none';
        document.getElementById('finish-screen').style.display = 'none';
        document.getElementById('card-container').style.display = 'flex';
        document.getElementById('btn-home').style.display = 'flex';
        const badge = document.getElementById('current-deck-badge');
        badge.textContent = currentDeckTitle;
        badge.style.display = 'inline-block';
        showCard();
    }

    function resumeLatestProgress() {
        if (!latestDeckId) return;
        const saved = Storage.loadProgressMap()[latestDeckId];
        const found = manifestDecks.find(d => d.id === latestDeckId)
            || (saved && saved.deckTitle ? manifestDecks.find(d => d.title === saved.deckTitle) : null);
        if (found) {
            if (found.id !== latestDeckId && saved) {
                const map = Storage.loadProgressMap();
                map[found.id] = Object.assign({}, saved, { deckId: found.id, deckTitle: found.title });
                delete map[latestDeckId];
                Storage.saveProgressMap(map, found.id);
                latestDeckId = found.id;
            }
            openDeckFromManifest(found, false);
            return;
        }
        if (saved && Array.isArray(saved.deck) && saved.deck.length > 0) {
            startPracticeSession(saved.deckId, saved.deckTitle, saved.deck, saved.fullDeck || saved.deck, saved.totalCards, saved.stats);
            return;
        }
        Storage.clearDeckProgress(latestDeckId);
        refreshResumeBanner();
        renderLessonMenu();
        showToast('🧹 已自動清除失效的舊課進度，請直接選擇下方題庫');
    }

    function restartLatestProgress() {
        if (!latestDeckId) return;
        const saved = Storage.loadProgressMap()[latestDeckId];
        const found = manifestDecks.find(d => d.id === latestDeckId)
            || (saved && saved.deckTitle ? manifestDecks.find(d => d.title === saved.deckTitle) : null);
        if (found) {
            if (found.id !== latestDeckId) Storage.clearDeckProgress(latestDeckId);
            openDeckFromManifest(found, true);
            return;
        }
        if (saved && saved.fullDeck && saved.fullDeck.length > 0) {
            startPracticeSession(saved.deckId, saved.deckTitle, saved.fullDeck, saved.fullDeck, saved.fullDeck.length, { again: 0, hard: 0, good: 0, easy: 0 });
            saveCurrentDeckProgress();
            return;
        }
        Storage.clearDeckProgress(latestDeckId);
        refreshResumeBanner();
        renderLessonMenu();
        showToast('🧹 已自動清除失效的舊課進度，請直接選擇下方題庫');
    }

    function dismissLatestProgress() {
        if (!latestDeckId) return;
        Storage.clearDeckProgress(latestDeckId);
        refreshResumeBanner();
        renderLessonMenu();
        showToast('🗑️ 已移除該筆未完成紀錄');
    }

    let clearConfirmTimer = null;
    function handleClearAllLocalData(btnEl) {
        if (!btnEl) return;
        if (!btnEl.dataset.confirming) {
            btnEl.dataset.confirming = '1';
            btnEl.dataset.origText = btnEl.textContent;
            btnEl.classList.add('confirming');
            btnEl.textContent = '⚠️ 再點一次確認卸除全部舊資料並重整';
            showToast('⚠️ 請於 4 秒內再點一次按鈕確認清除本機舊資料');
            clearTimeout(clearConfirmTimer);
            clearConfirmTimer = setTimeout(() => {
                delete btnEl.dataset.confirming;
                btnEl.classList.remove('confirming');
                if (btnEl.dataset.origText) btnEl.textContent = btnEl.dataset.origText;
            }, 4000);
            return;
        }
        clearTimeout(clearConfirmTimer);
        if (typeof global.__LEARN_PURGE_ALL__ === 'function') {
            global.__LEARN_PURGE_ALL__();
        } else {
            Storage.clearAllAppData();
        }
        showToast('🧹 已卸除全部本機舊資料，正在重新載入最新版...');
        setTimeout(() => {
            try {
                const base = window.location.href.split('#')[0].split('?')[0];
                window.location.replace(base + '?reset=' + Date.now());
            } catch (e) {
                window.location.reload();
            }
        }, 350);
    }

    function restartCurrentDeck() {
        if (!currentDeckId) { goHome(); return; }
        if (fullDeck && fullDeck.length > 0) {
            startPracticeSession(currentDeckId, currentDeckTitle, fullDeck, fullDeck, fullDeck.length, { again: 0, hard: 0, good: 0, easy: 0 });
            saveCurrentDeckProgress();
            showToast('↻ 已重新開始「' + currentDeckTitle + '」');
        } else {
            goHome();
        }
    }

    function goHome() {
        stopAutoPlay();
        stopAllAudio();
        document.getElementById('card-container').style.display = 'none';
        document.getElementById('srs-controls').style.display = 'none';
        document.getElementById('finish-screen').style.display = 'none';
        document.getElementById('welcome-screen').style.display = 'flex';
        document.getElementById('btn-home').style.display = 'none';
        document.getElementById('current-deck-badge').style.display = 'none';
        const pb = document.getElementById('progress-bar-wrap');
        if (pb) pb.style.display = 'none';
        refreshResumeBanner();
        renderLessonMenu();
    }

    function updateStats() {
        document.getElementById('stat-remain').textContent = deck.length + '/' + totalCards;
        document.getElementById('count-again').textContent = stats.again;
        document.getElementById('count-hard').textContent = stats.hard;
        document.getElementById('count-good').textContent = stats.good;
        document.getElementById('count-easy').textContent = stats.easy;
        const barWrap = document.getElementById('progress-bar-wrap');
        const barFill = document.getElementById('progress-bar-fill');
        if (barWrap && barFill) {
            if (totalCards > 0 && document.getElementById('card-container').style.display !== 'none') {
                barWrap.style.display = 'block';
                const pct = Math.max(0, Math.min(100, Math.round(((totalCards - deck.length) / totalCards) * 100)));
                barFill.style.width = pct + '%';
            } else {
                barWrap.style.display = 'none';
            }
        }
    }

    function showCard() {
        clearTimeout(autoPlayTimer);
        updateStats();
        if (deck.length === 0) {
            stopAutoPlay();
            saveCurrentDeckProgress();
            document.getElementById('card-container').style.display = 'none';
            document.getElementById('srs-controls').style.display = 'none';
            document.getElementById('finish-screen').style.display = 'flex';
            document.getElementById('finish-msg').textContent = '你已經背完「' + currentDeckTitle + '」全部 ' + totalCards + ' 題了，太棒了！';
            return;
        }
        isFlipped = false;
        const cardEl = document.getElementById('flashcard');
        cardEl.classList.remove('flipped');
        document.getElementById('srs-controls').style.display = 'none';

        const current = deck[0];
        const wordStr = String(current.word || '');
        const wordLen = wordStr.length;
        cardEl.dataset.wordLen = wordLen > 55 ? 'xlarge' : (wordLen > 28 ? 'long' : (wordLen > 14 ? 'medium' : 'short'));

        const wordTextEl = document.getElementById('word-text');
        wordTextEl.textContent = '';
        const contrast = CSV.splitGrammarContrast(wordStr);
        if (contrast) {
            const box = document.createElement('div');
            box.className = 'word-contrast';
            const beforeEl = document.createElement('span');
            beforeEl.className = 'word-contrast-before';
            beforeEl.textContent = contrast.before;
            const arrowEl = document.createElement('span');
            arrowEl.className = 'word-contrast-arrow';
            arrowEl.textContent = '⬇️ 正確說法';
            const afterEl = document.createElement('span');
            afterEl.className = 'word-contrast-after';
            afterEl.textContent = contrast.after;
            box.appendChild(beforeEl);
            box.appendChild(arrowEl);
            box.appendChild(afterEl);
            wordTextEl.appendChild(box);
        } else {
            wordTextEl.textContent = wordStr;
        }

        document.getElementById('word-zh').textContent = current.zh;
        document.getElementById('word-pos').textContent = current.pos ? '(' + current.pos + ')' : '';

        const phonicsVal = CSV.normalizeOptionalField(current.phonics);
        const fakePronVal = CSV.normalizeOptionalField(current.fake_pron);
        const mnemonicVal = CSV.normalizeOptionalField(current.mnemonic);
        const mnemonicBox = document.getElementById('mnemonic-container');
        const phonicsEl = document.getElementById('word-phonics');
        const fakePronEl = document.getElementById('word-fake-pron');
        const mnemonicEl = document.getElementById('word-mnemonic');
        if (phonicsVal || fakePronVal || mnemonicVal) {
            mnemonicBox.style.display = 'flex';
            phonicsEl.textContent = phonicsVal ? '🧩 ' + phonicsVal : '';
            phonicsEl.style.display = phonicsVal ? '' : 'none';
            fakePronEl.textContent = fakePronVal ? '🗣️ ' + fakePronVal : '';
            fakePronEl.style.display = fakePronVal ? '' : 'none';
            mnemonicEl.textContent = mnemonicVal ? '📖 ' + mnemonicVal : '';
            mnemonicEl.style.display = mnemonicVal ? '' : 'none';
        } else {
            mnemonicBox.style.display = 'none';
        }

        const synTitleEl = document.getElementById('syn-section-title');
        const formsContainer = document.getElementById('word-forms-container');
        formsContainer.textContent = '';
        const relatedForms = CSV.parseRelatedForms(current.forms);
        if (relatedForms.length > 0) {
            if (synTitleEl) synTitleEl.style.display = 'inline-flex';
            formsContainer.style.display = 'flex';
            relatedForms.forEach(({ enPart, zhPart }) => {
                const div = document.createElement('div');
                div.className = 'synonym-item';

                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'audio-btn small';
                btn.appendChild(createIconSvg('ic-volume-low'));
                btn.addEventListener('click', (e) => { e.stopPropagation(); speakText(enPart); });

                const enSpan = document.createElement('span');
                enSpan.className = 'synonym-en clickable-text';
                enSpan.textContent = enPart;
                enSpan.addEventListener('click', (e) => { e.stopPropagation(); speakText(enPart); });

                div.appendChild(btn);
                div.appendChild(enSpan);
                if (zhPart) {
                    const zhSpan = document.createElement('span');
                    zhSpan.className = 'synonym-zh';
                    zhSpan.textContent = zhPart;
                    div.appendChild(zhSpan);
                }
                formsContainer.appendChild(div);
            });
        } else {
            if (synTitleEl) synTitleEl.style.display = 'none';
            formsContainer.style.display = 'none';
        }

        document.getElementById('word-example-en').textContent = current.example_en;
        document.getElementById('word-example-zh').textContent = current.example_zh;
        playAudio('word');

        if (isAutoPlaying) {
            autoPlayTimer = setTimeout(() => {
                flipCard();
                autoPlayTimer = setTimeout(() => {
                    const card = deck.shift();
                    deck.push(card);
                    showCard();
                }, AUTO_PLAY_BACK_TIME);
            }, AUTO_PLAY_FRONT_TIME);
        }
    }

    function flipCard() {
        if (isFlipped || deck.length === 0) return;
        isFlipped = true;
        document.getElementById('flashcard').classList.add('flipped');
        if (!isAutoPlaying) {
            document.getElementById('srs-controls').style.display = 'flex';
        }
        playAudio('sentence');
    }

    function handleSRS(rating) {
        if (!isFlipped || deck.length === 0) return;
        const result = SRS.applyRating(deck, stats, rating);
        deck = result.deck;
        stats = result.stats;
        if (result.confettiCount > 0) spawnConfetti(result.confettiCount);
        saveCurrentDeckProgress();
        showCard();
    }

    function toggleAutoPlay() {
        if (deck.length === 0) return;
        const btn = document.getElementById('btn-autoplay');
        isAutoPlaying = !isAutoPlaying;
        if (isAutoPlaying) {
            btn.classList.add('active');
            btn.textContent = '';
            btn.appendChild(createIconSvg('ic-circle-pause'));
            document.getElementById('srs-controls').style.display = 'none';
            showCard();
        } else {
            stopAutoPlay();
            if (isFlipped) document.getElementById('srs-controls').style.display = 'flex';
        }
    }

    function stopAutoPlay() {
        isAutoPlaying = false;
        clearTimeout(autoPlayTimer);
        const btn = document.getElementById('btn-autoplay');
        if (btn) {
            btn.classList.remove('active');
            btn.textContent = '';
            btn.appendChild(createIconSvg('ic-circle-play'));
        }
    }

    function bindEvents() {
        document.addEventListener('click', unlockTTS);
        document.addEventListener('touchstart', unlockTTS);

        document.getElementById('btn-home').addEventListener('click', goHome);
        document.getElementById('btn-fontsize').addEventListener('click', toggleFontSize);
        document.getElementById('btn-speed').addEventListener('click', toggleSpeed);
        document.getElementById('btn-autoplay').addEventListener('click', toggleAutoPlay);
        document.getElementById('btn-info').addEventListener('click', () => {
            document.getElementById('info-modal').style.display = 'flex';
        });
        document.getElementById('btn-close-modal').addEventListener('click', () => {
            document.getElementById('info-modal').style.display = 'none';
        });
        document.getElementById('info-modal').addEventListener('click', (e) => {
            if (e.target.id === 'info-modal') e.target.style.display = 'none';
        });

        document.getElementById('btn-resume').addEventListener('click', resumeLatestProgress);
        document.getElementById('btn-restart').addEventListener('click', restartLatestProgress);
        const dismissBtn = document.getElementById('btn-dismiss-resume');
        if (dismissBtn) dismissBtn.addEventListener('click', dismissLatestProgress);
        const clearHomeBtn = document.getElementById('btn-clear-all-home');
        if (clearHomeBtn) clearHomeBtn.addEventListener('click', () => handleClearAllLocalData(clearHomeBtn));
        const clearModalBtn = document.getElementById('btn-clear-all-modal');
        if (clearModalBtn) clearModalBtn.addEventListener('click', () => handleClearAllLocalData(clearModalBtn));
        const copyDnsBtn = document.getElementById('btn-copy-dns-url');
        if (copyDnsBtn) {
            copyDnsBtn.addEventListener('click', () => {
                const dnsUrl = 'chrome://settings/security';
                const onCopied = () => {
                    const orig = copyDnsBtn.dataset.origText || copyDnsBtn.textContent;
                    copyDnsBtn.dataset.origText = orig;
                    copyDnsBtn.textContent = '✅ 已複製！請貼至 Chrome 網址列';
                    showToast('✅ 已複製 chrome://settings/security，請貼到 Chrome 網址列切換 Google (Public DNS)');
                    setTimeout(() => { copyDnsBtn.textContent = orig; }, 3200);
                };
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(dnsUrl).then(onCopied).catch(() => {
                        try {
                            const ta = document.createElement('textarea');
                            ta.value = dnsUrl;
                            ta.setAttribute('readonly', '');
                            ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
                            document.body.appendChild(ta);
                            ta.select();
                            document.execCommand('copy');
                            ta.remove();
                        } catch (e) {}
                        onCopied();
                    });
                } else {
                    try {
                        const ta = document.createElement('textarea');
                        ta.value = dnsUrl;
                        ta.setAttribute('readonly', '');
                        ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
                        document.body.appendChild(ta);
                        ta.select();
                        document.execCommand('copy');
                        ta.remove();
                    } catch (e) {}
                    onCopied();
                }
            });
        }
        document.getElementById('btn-finish-home').addEventListener('click', goHome);
        document.getElementById('btn-finish-restart').addEventListener('click', restartCurrentDeck);

        document.getElementById('flashcard').addEventListener('click', (e) => {
            if (!isAutoPlaying && !e.target.closest('.audio-btn') && !e.target.closest('.clickable-text')) {
                flipCard();
            }
        });
        document.getElementById('btn-word-audio').addEventListener('click', (e) => {
            e.stopPropagation();
            playAudio('word');
        });
        document.getElementById('btn-example-audio').addEventListener('click', (e) => {
            e.stopPropagation();
            playAudio('sentence');
        });
        document.getElementById('word-example-en').addEventListener('click', (e) => {
            e.stopPropagation();
            playAudio('sentence');
        });

        document.querySelectorAll('#srs-controls .srs-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const rating = btn.dataset.rating;
                if (rating) handleSRS(rating);
            });
        });

        document.getElementById('csv-upload-main').addEventListener('change', (event) => {
            const file = event.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (e) => {
                const cards = CSV.parseCSVText(e.target.result);
                if (cards.length === 0) {
                    showToast('⚠️ 檔案格式不符，請確認選取的是單字題庫 CSV 檔案');
                    return;
                }
                const cleanName = file.name.replace(/\.csv$/i, '');
                const customId = 'custom_' + cleanName;
                startPracticeSession(customId, cleanName, cards, cards, cards.length, { again: 0, hard: 0, good: 0, easy: 0 });
                saveCurrentDeckProgress();
                showToast('✅ 已匯入自訂題庫（共 ' + cards.length + ' 題）');
            };
            reader.readAsText(file, 'UTF-8');
            event.target.value = '';
        });

        const searchInput = document.getElementById('deck-search-input');
        const clearSearchBtn = document.getElementById('btn-clear-search');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                searchQuery = e.target.value || '';
                if (clearSearchBtn) clearSearchBtn.style.display = searchQuery ? 'inline-flex' : 'none';
                renderLessonMenu();
            });
        }
        if (clearSearchBtn) {
            clearSearchBtn.addEventListener('click', () => {
                searchQuery = '';
                if (searchInput) searchInput.value = '';
                clearSearchBtn.style.display = 'none';
                renderLessonMenu();
            });
        }

        document.addEventListener('keydown', (event) => {
            if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
            if (deck.length === 0 || isAutoPlaying) return;
            if (event.code === 'Space' || event.code === 'Enter') {
                event.preventDefault();
                if (!isFlipped) {
                    flipCard();
                } else {
                    playAudio('sentence');
                }
            } else if (isFlipped) {
                if (event.key === '1') handleSRS('again');
                else if (event.key === '2') handleSRS('hard');
                else if (event.key === '3') handleSRS('good');
                else if (event.key === '4') handleSRS('easy');
            }
        });
    }

    function init() {
        try {
            bindEvents();
            const savedFont = Storage.loadFontSize();
            const foundIdx = fontSizeModes.findIndex(m => m.key === savedFont);
            applyFontSize(foundIdx >= 0 ? foundIdx : 1);
            refreshResumeBanner();
            fetchManifest();
            global.__LEARN_APP_READY__ = true;
            if (global.__LEARN_AUTO_PURGED__) {
                showToast('🧹 偵測到舊設定異常，已自動卸除並恢復預設');
            }
        } catch (err) {
            if (typeof global.__LEARN_PURGE_ALL__ === 'function') {
                global.__LEARN_PURGE_ALL__();
            } else {
                Storage.clearAllAppData();
            }
            throw err;
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
