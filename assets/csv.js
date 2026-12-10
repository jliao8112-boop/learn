/**
 * CSV 與單字欄位解析模組（零依賴純函式）
 * 掛載於 window.LearnCSV
 */
(function (global) {
    'use strict';

    function normalizeOptionalField(val) {
        const text = (val || '').trim();
        return (!text || text === '無') ? '' : text;
    }

    function parseRelatedForms(raw) {
        const cleaned = normalizeOptionalField(raw).replace(/\\\|/g, '|');
        if (!cleaned) return [];
        const usesPipeFormat = cleaned.includes('|') || cleaned.includes(';');
        const segments = usesPipeFormat ? cleaned.split(';') : cleaned.split('/');
        const results = [];
        segments.forEach(item => {
            const text = item.trim();
            if (!text || text === '無') return;
            if (text.includes('|')) {
                const idx = text.indexOf('|');
                const enPart = text.slice(0, idx).trim();
                const zhRaw = text.slice(idx + 1).trim();
                const zhPart = zhRaw
                    ? ((zhRaw.startsWith('(') && zhRaw.endsWith(')')) ? zhRaw : '(' + zhRaw + ')')
                    : '';
                if (enPart || zhPart) {
                    results.push({ enPart: enPart || zhRaw, zhPart: enPart ? zhPart : '' });
                }
            } else {
                const match = text.match(/^([^(]+)(\(.*\))?$/);
                const enPart = match ? match[1].trim() : text;
                const zhPart = (match && match[2]) ? match[2].trim() : '';
                if (enPart) results.push({ enPart, zhPart });
            }
        });
        return results;
    }

    function splitGrammarContrast(word) {
        const text = String(word || '').trim();
        if (!text.includes('➡️')) return null;
        const parts = text.split('➡️');
        if (parts.length < 2) return null;
        const before = parts[0].trim();
        const after = parts.slice(1).join('➡️').trim();
        if (!before || !after) return null;
        return { before, after };
    }

    function cleanTextForTTS(raw) {
        let text = String(raw || '').trim();
        if (!text) return '';
        const contrast = splitGrammarContrast(text);
        if (contrast) {
            // 文法對照題優先朗讀正確句（含 ✅ 的那側，預設為右側）
            const preferred = contrast.before.includes('✅') && !contrast.after.includes('✅')
                ? contrast.before
                : contrast.after;
            text = /[A-Za-z]/.test(preferred) ? preferred : contrast.before;
        }
        // 移除常見表情符號、箭頭與純中文【標籤】避免英文 TTS 唸出怪聲
        text = text
            .replace(/【[^】]*】/g, ' ')
            .replace(/[❌✅➡️⬅️👤👥💡🔥📌🎯✨⭐🌟🏆🔄💪👍]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        return text;
    }

    // 穩健 RFC-4180 CSV 解析器（支援引號內逗號與換行）
    function parseCSVText(text) {
        const cleaned = String(text || '').replace(/^\uFEFF/, '');
        const rows = [];
        let row = [];
        let field = '';
        let inQuotes = false;

        for (let i = 0; i < cleaned.length; i++) {
            const ch = cleaned[i];
            if (inQuotes) {
                if (ch === '"') {
                    if (cleaned[i + 1] === '"') {
                        field += '"';
                        i++;
                    } else {
                        inQuotes = false;
                    }
                } else {
                    field += ch;
                }
            } else {
                if (ch === '"') {
                    inQuotes = true;
                } else if (ch === ',') {
                    row.push(field.trim());
                    field = '';
                } else if (ch === '\r') {
                    if (cleaned[i + 1] === '\n') i++;
                    row.push(field.trim());
                    if (row.some(cell => cell !== '')) rows.push(row);
                    row = [];
                    field = '';
                } else if (ch === '\n') {
                    row.push(field.trim());
                    if (row.some(cell => cell !== '')) rows.push(row);
                    row = [];
                    field = '';
                } else {
                    field += ch;
                }
            }
        }
        if (field !== '' || row.length > 0) {
            row.push(field.trim());
            if (row.some(cell => cell !== '')) rows.push(row);
        }

        const cards = [];
        for (let r = 1; r < rows.length; r++) {
            const cols = rows[r];
            if (cols.length >= 11 && cols[0]) {
                cards.push({
                    uid: cards.length + ':' + cols[0],
                    word: cols[0],
                    audio_url: cols[1],
                    image_url: cols[2],
                    pos: cols[3],
                    zh: cols[4],
                    forms: cols[5],
                    example_en: cols[6],
                    example_zh: cols[7],
                    phonics: cols[8],
                    fake_pron: cols[9],
                    mnemonic: cols[10]
                });
            }
        }
        return cards;
    }

    global.LearnCSV = {
        normalizeOptionalField,
        parseRelatedForms,
        splitGrammarContrast,
        cleanTextForTTS,
        parseCSVText
    };
})(window);
