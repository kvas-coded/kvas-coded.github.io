(function () {
    const SOURCE_LANG = 'en';
    const TARGET_LANG = 'uk'; // Change to 'pl', 'de', 'es', etc. as needed
    const STORAGE_KEY = 'magicbrew_lang';
    const CACHE_KEY = 'magicbrew_tr_cache_v1';

    let currentLang = localStorage.getItem(STORAGE_KEY) || SOURCE_LANG;
    let cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    const originalTexts = new WeakMap();

    // 1. Inject the retro toggle button into the sidebar automatically
    function mountToggleButton() {
        const sidebar = document.querySelector('.sidebar');
        if (!sidebar) return;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lang-toggle';
        btn.textContent = currentLang === SOURCE_LANG ? 'UA / Українська' : 'EN / English';

        btn.addEventListener('click', async () => {
            currentLang = currentLang === SOURCE_LANG ? TARGET_LANG : SOURCE_LANG;
            localStorage.setItem(STORAGE_KEY, currentLang);
            btn.textContent = '...';
            btn.disabled = true;

            await applyLanguage(currentLang);

            btn.textContent = currentLang === SOURCE_LANG ? 'UA / Українська' : 'EN / English';
            btn.disabled = false;
        });

        sidebar.appendChild(btn);
    }

    // 2. Collect visible text nodes (skipping scripts, styles, and live social feeds)
    function getTranslatableNodes() {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                const parent = node.parentElement;
                if (!parent) return NodeFilter.FILTER_REJECT;
                if (['SCRIPT', 'STYLE', 'CODE', 'NOSCRIPT'].includes(parent.tagName)) {
                    return NodeFilter.FILTER_REJECT;
                }
                if (parent.closest('.lang-toggle, #pixelfed-post, #mastodon-post')) {
                    return NodeFilter.FILTER_REJECT;
                }
                if (!node.nodeValue || !node.nodeValue.trim()) {
                    return NodeFilter.FILTER_REJECT;
                }
                return NodeFilter.FILTER_ACCEPT;
            }
        });

        const nodes = [];
        let current;
        while ((current = walker.nextNode())) {
            if (!originalTexts.has(current)) {
                originalTexts.set(current, current.nodeValue);
            }
            nodes.push(current);
        }
        return nodes;
    }

    // 3. Translate a single string with localStorage caching
    async function translateString(text) {
        const trimmed = text.trim();
        const cacheId = `${TARGET_LANG}:${trimmed}`;
        if (cache[cacheId]) return text.replace(trimmed, cache[cacheId]);

        try {
            const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(trimmed)}&langpair=${SOURCE_LANG}|${TARGET_LANG}`;
            const res = await fetch(url);
            const data = await res.json();
            const translated = data?.responseData?.translatedText;

            if (translated) {
                cache[cacheId] = translated;
                localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
                return text.replace(trimmed, translated);
            }
        } catch (e) {
            // Fall back silently to original text on network error
        }
        return text;
    }

    // 4. Apply selected language to the current page
    async function applyLanguage(lang) {
        const nodes = getTranslatableNodes();
        document.documentElement.lang = lang;

        if (lang === SOURCE_LANG) {
            nodes.forEach(node => {
                if (originalTexts.has(node)) node.nodeValue = originalTexts.get(node);
            });
            return;
        }

        await Promise.all(
            nodes.map(async node => {
                const orig = originalTexts.get(node);
                node.nodeValue = await translateString(orig);
            })
        );
    }

    document.addEventListener('DOMContentLoaded', () => {
        mountToggleButton();
        if (currentLang !== SOURCE_LANG) {
            applyLanguage(currentLang);
        }
    });
})();