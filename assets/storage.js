/**
 * 各課獨立存檔與偏好設定管理模組（向下相容 v1/v2 存檔）
 * 掛載於 window.LearnStorage
 */
(function (global) {
    'use strict';

    const FONT_SIZE_KEY = 'ai_flashcard_font_size_v3';
    const PROGRESS_STORE_KEY = 'ai_flashcard_progress_map_v3';

    function isCustomDeckId(deckId) {
        return String(deckId || '').startsWith('custom_');
    }

    function getCardUid(card, fallbackIdx) {
        if (card && card.uid) return card.uid;
        return String(fallbackIdx || 0) + ':' + ((card && card.word) || '');
    }

    function getSavedRemainingCount(saved) {
        if (!saved) return 0;
        if (Array.isArray(saved.remainingKeys)) return saved.remainingKeys.length;
        if (Array.isArray(saved.deck)) return saved.deck.length;
        return 0;
    }

    function hasActiveProgress(saved, knownTotal) {
        if (!saved || saved.completed) return false;
        const remainCount = getSavedRemainingCount(saved);
        if (remainCount <= 0) return false;
        const total = knownTotal || saved.totalCards || 0;
        if (total > 0 && remainCount < total) return true;
        const st = saved.stats || {};
        return ((st.again || 0) + (st.hard || 0) + (st.good || 0) + (st.easy || 0)) > 0;
    }

    function reconstructDeckFromSaved(latestCards, saved) {
        if (!saved || !Array.isArray(latestCards) || latestCards.length === 0) return [];
        const byUid = new Map();
        const byWord = new Map();
        latestCards.forEach((card, idx) => {
            const uid = getCardUid(card, idx);
            byUid.set(uid, card);
            if (!byWord.has(card.word)) byWord.set(card.word, card);
        });
        const restored = [];
        if (Array.isArray(saved.remainingKeys)) {
            saved.remainingKeys.forEach(key => {
                let hit = byUid.get(key);
                if (!hit && typeof key === 'string') {
                    const sep = key.indexOf(':');
                    const word = sep >= 0 ? key.slice(sep + 1) : key;
                    hit = byWord.get(word);
                }
                if (hit) restored.push(hit);
            });
        } else if (Array.isArray(saved.deck)) {
            saved.deck.forEach(oldCard => {
                if (!oldCard) return;
                const hit = (oldCard.uid && byUid.get(oldCard.uid)) || byWord.get(oldCard.word) || oldCard;
                restored.push(hit);
            });
        }
        return restored;
    }

    function loadProgressMap() {
        try {
            const raw = localStorage.getItem(PROGRESS_STORE_KEY);
            return raw ? JSON.parse(raw) : {};
        } catch (e) {
            return {};
        }
    }

    function saveProgressMap(map, protectedDeckId, onQuotaError) {
        try {
            localStorage.setItem(PROGRESS_STORE_KEY, JSON.stringify(map));
            return true;
        } catch (e) {
            const isQuota = e && (e.name === 'QuotaExceededError' || e.code === 22);
            if (isQuota) {
                const pruned = Object.assign({}, map);
                const completedIds = Object.keys(pruned)
                    .filter(id => id !== protectedDeckId && pruned[id] && pruned[id].completed)
                    .sort((a, b) => (pruned[a].updatedAt || 0) - (pruned[b].updatedAt || 0));
                for (let i = 0; i < completedIds.length; i++) {
                    delete pruned[completedIds[i]];
                    try {
                        localStorage.setItem(PROGRESS_STORE_KEY, JSON.stringify(pruned));
                        return true;
                    } catch (retryErr) {}
                }
                if (typeof onQuotaError === 'function') onQuotaError();
            }
            return false;
        }
    }

    function saveDeckProgress(payload, onQuotaError) {
        if (!payload || !payload.deckId) return false;
        const map = loadProgressMap();
        const isCompleted = payload.deck.length === 0 && payload.totalCards > 0;
        if (isCustomDeckId(payload.deckId)) {
            map[payload.deckId] = {
                v: 2,
                deckId: payload.deckId,
                deckTitle: payload.deckTitle,
                deck: payload.deck,
                fullDeck: payload.fullDeck,
                totalCards: payload.totalCards,
                stats: payload.stats,
                completed: isCompleted,
                updatedAt: Date.now()
            };
        } else {
            map[payload.deckId] = {
                v: 2,
                deckId: payload.deckId,
                deckTitle: payload.deckTitle,
                remainingKeys: payload.deck.map((c, idx) => getCardUid(c, idx)),
                totalCards: payload.totalCards,
                stats: payload.stats,
                completed: isCompleted,
                updatedAt: Date.now()
            };
        }
        return saveProgressMap(map, payload.deckId, onQuotaError);
    }

    function clearDeckProgress(deckId) {
        const map = loadProgressMap();
        if (map[deckId]) {
            delete map[deckId];
            saveProgressMap(map, '');
        }
    }

    function loadFontSize() {
        try {
            return localStorage.getItem(FONT_SIZE_KEY);
        } catch (e) {
            return null;
        }
    }

    function saveFontSize(key) {
        try {
            localStorage.setItem(FONT_SIZE_KEY, key);
        } catch (e) {}
    }

    function clearAllAppData() {
        try {
            const keysToRemove = [PROGRESS_STORE_KEY, FONT_SIZE_KEY];
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && k.indexOf('ai_flashcard_') === 0 && !keysToRemove.includes(k)) {
                    keysToRemove.push(k);
                }
            }
            keysToRemove.forEach(k => localStorage.removeItem(k));
            return true;
        } catch (e) {
            return false;
        }
    }

    global.LearnStorage = {
        FONT_SIZE_KEY,
        PROGRESS_STORE_KEY,
        isCustomDeckId,
        getCardUid,
        getSavedRemainingCount,
        hasActiveProgress,
        reconstructDeckFromSaved,
        loadProgressMap,
        saveProgressMap,
        saveDeckProgress,
        clearDeckProgress,
        clearAllAppData,
        loadFontSize,
        saveFontSize
    };
})(window);
