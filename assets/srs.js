/**
 * SRS 四段排程核心模組（零 DOM 依賴純邏輯）
 * 掛載於 window.LearnSRS
 */
(function (global) {
    'use strict';

    function applyRating(deck, stats, rating) {
        if (!Array.isArray(deck) || deck.length === 0) {
            return { deck: deck || [], stats: stats || {}, confettiCount: 0 };
        }
        const nextDeck = deck.slice();
        const nextStats = Object.assign({ again: 0, hard: 0, good: 0, easy: 0 }, stats || {});
        const card = nextDeck.shift();
        let confettiCount = 0;

        if (rating === 'again') {
            nextStats.again++;
            nextDeck.splice(Math.min(1, nextDeck.length), 0, card);
        } else if (rating === 'hard') {
            nextStats.hard++;
            nextDeck.splice(Math.floor(nextDeck.length / 2), 0, card);
        } else if (rating === 'good') {
            nextStats.good++;
            nextDeck.push(card);
        } else if (rating === 'easy') {
            nextStats.easy++;
            confettiCount = nextDeck.length === 0 ? 22 : 8;
        } else {
            nextDeck.unshift(card);
        }

        return { deck: nextDeck, stats: nextStats, confettiCount };
    }

    global.LearnSRS = {
        applyRating
    };
})(window);
