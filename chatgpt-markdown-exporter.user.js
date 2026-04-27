// ==UserScript==
// @name         ChatGPT Chat Exporter - Markdown
// @namespace    https://github.com/rashidazarang/chatgpt-chat-exporter
// @version      0.6.0
// @description  Export ChatGPT conversations to Markdown format
// @author       rashidazarang
// @match        https://chat.openai.com/*
// @match        https://chatgpt.com/*
// @match        https://chatgpt.com/c/*
// @match        https://chatgpt.com/g/*
// @grant        none
// @run-at       document-idle
// @license      MIT
// ==/UserScript==

(() => {
    'use strict';

    const MESSAGE_SELECTORS = [
        '[data-message-author-role]',
        '[data-testid^="conversation-turn-"]',
        'article[data-testid*="conversation-turn"]',
        'div[data-testid="conversation-turn"]',
        '.group\\/conversation-turn',
        'main article',
    ];

    const CONTENT_SELECTORS = [
        '[data-testid*="conversation-turn-content"]',
        '[data-message-content]',
        '.markdown',
        '.prose',
        '[class*="markdown"]',
        '[class*="prose"]',
        '.whitespace-pre-wrap',
    ];

    const TITLE_SELECTORS = [
        'main h1',
        'header h1',
        '[data-testid*="conversation-title"]',
        '[class*="conversation-title"]',
        'title',
    ];

    const UI_REMOVE_SELECTOR = [
        'button',
        'svg',
        'textarea',
        'input',
        'form',
        'nav',
        '[contenteditable="true"]',
        '[class*="copy"]',
        '[class*="edit"]',
        '[class*="regenerate"]',
        '[data-testid*="composer"]',
    ].join(', ');

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    function formatDate(date = new Date()) {
        return date.toISOString().split('T')[0];
    }

    function normalizeWhitespace(text) {
        return (text || '').replace(/\s+/g, ' ').trim();
    }

    function cleanMarkdown(text) {
        return (text || '')
            .replace(/\r\n/g, '\n')
            .replace(/\\(?![\\*_`[\]])/g, '\\\\')
            .replace(/\n{3,}/g, '\n\n')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&amp;/g, '&')
            .trim();
    }

    function getMessageText(element) {
        return normalizeWhitespace(element?.innerText || element?.textContent || '');
    }

    function getBestContentRoot(messageElement) {
        for (const selector of CONTENT_SELECTORS) {
            const candidate = messageElement.querySelector(selector);
            if (candidate && getMessageText(candidate)) {
                return candidate;
            }
        }

        return messageElement;
    }

    function processMessageContent(messageElement) {
        const clone = getBestContentRoot(messageElement).cloneNode(true);

        clone.querySelectorAll(UI_REMOVE_SELECTOR).forEach(el => el.remove());

        clone.querySelectorAll('pre').forEach(pre => {
            const code = (pre.innerText || pre.textContent || '').trim();
            const langMatch = pre.querySelector('code')?.className?.match(/language-([a-zA-Z0-9_-]+)/);
            const lang = langMatch ? langMatch[1] : '';
            const codeBlock = document.createTextNode(`\n\n\`\`\`${lang}\n${code}\n\`\`\`\n`);
            pre.parentNode?.replaceChild(codeBlock, pre);
        });

        clone.querySelectorAll('img, canvas, video, audio').forEach(el => {
            const alt = normalizeWhitespace(el.getAttribute('alt') || el.getAttribute('aria-label') || '');
            const placeholder = alt ? `[Media: ${alt}]` : '[Media]';
            el.parentNode?.replaceChild(document.createTextNode(placeholder), el);
        });

        clone.querySelectorAll('a[href]').forEach(link => {
            if (link.closest('pre, code')) return;

            const href = (link.href || '').trim();
            const lowerHref = href.toLowerCase();
            if (!href || lowerHref.startsWith('javascript:') || lowerHref.startsWith('data:') || lowerHref.startsWith('vbscript:') || href.startsWith('#')) {
                return;
            }

            const text = normalizeWhitespace(link.textContent) || href;
            const escapedText = text
                .replace(/\\/g, '\\\\')
                .replace(/([\[\]])/g, '\\$1');
            const safeHref = href
                .replace(/\\/g, '%5C')
                .replace(/\)/g, '%29');

            link.parentNode?.replaceChild(
                document.createTextNode(`[${escapedText}](${safeHref})`),
                link
            );
        });

        return cleanMarkdown((clone.innerText || clone.textContent || '').trim());
    }

    function getRawMessages() {
        for (const selector of MESSAGE_SELECTORS) {
            const matches = Array.from(document.querySelectorAll(selector));
            if (matches.length > 0) {
                console.log(`Using selector: ${selector}, found ${matches.length} messages`);
                return matches;
            }
        }

        const container = document.querySelector('[role="main"], main, [data-testid*="conversation"], [class*="conversation"]');
        if (!container) {
            return [];
        }

        const fallback = Array.from(container.querySelectorAll(':scope > article, :scope > div'));
        console.log(`Fallback: found ${fallback.length} potential messages`);
        return fallback;
    }

    function isValidMessageElement(messageElement) {
        const text = getMessageText(messageElement);
        if (!text) return false;
        if (text.length > 200000) return false;
        if (messageElement.querySelector('textarea, form [contenteditable="true"]')) return false;
        if (messageElement.classList.contains('typing') || messageElement.classList.contains('loading')) return false;

        if (messageElement.getAttribute('data-message-author-role')) {
            return true;
        }

        return !!messageElement.querySelector(CONTENT_SELECTORS.join(', '));
    }

    function removeNestedMessages(messages) {
        return messages.filter(message => !messages.some(other => other !== message && other.contains(message)));
    }

    function findMessages() {
        return removeNestedMessages(getRawMessages().filter(isValidMessageElement));
    }

    function identifySender(messageElement, index) {
        const authorRole =
            messageElement.getAttribute('data-message-author-role') ||
            messageElement.querySelector('[data-message-author-role]')?.getAttribute('data-message-author-role');

        if (authorRole === 'user') return 'You';
        if (authorRole === 'assistant') return 'ChatGPT';
        if (authorRole === 'system' || authorRole === 'tool') return 'System';

        const ariaLabel = normalizeWhitespace(
            messageElement.getAttribute('aria-label') ||
            messageElement.querySelector('[aria-label]')?.getAttribute('aria-label') ||
            ''
        ).toLowerCase();

        if (ariaLabel.includes('you') || ariaLabel.includes('user')) return 'You';
        if (ariaLabel.includes('assistant') || ariaLabel.includes('chatgpt')) return 'ChatGPT';

        const text = getMessageText(messageElement).toLowerCase();
        if (/^(you|user)[:.]?\s/.test(text)) return 'You';
        if (/^(chatgpt|assistant|system)[:.]?\s/.test(text)) return 'ChatGPT';

        return index % 2 === 0 ? 'You' : 'ChatGPT';
    }

    function extractConversationTitle() {
        for (const selector of TITLE_SELECTORS) {
            const element = document.querySelector(selector);
            const rawTitle = normalizeWhitespace(element?.textContent || '');
            const title = rawTitle.replace(/\s*[-|]\s*ChatGPT\s*$/i, '').trim();

            if (title && !['chatgpt', 'new chat', 'untitled', 'chat'].includes(title.toLowerCase())) {
                return title;
            }
        }

        return 'Conversation with ChatGPT';
    }

    function getScrollContainer() {
        const candidates = [
            document.scrollingElement,
            ...Array.from(document.querySelectorAll('main, [role="main"], section, div')),
        ].filter(Boolean);

        candidates.sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight));

        return candidates.find(element => element.scrollHeight - element.clientHeight > 300) || document.scrollingElement;
    }

    function scrollElementTo(element, top) {
        if (!element) return;

        if (element === document.body || element === document.documentElement || element === document.scrollingElement) {
            window.scrollTo(0, top);
            return;
        }

        element.scrollTop = top;
    }

    async function loadEntireConversation() {
        const scrollContainer = getScrollContainer();
        const originalTop = scrollContainer === document.scrollingElement ? window.scrollY : scrollContainer.scrollTop;
        let previousSignature = '';
        let stablePasses = 0;

        for (let pass = 0; pass < 25 && stablePasses < 3; pass += 1) {
            scrollElementTo(scrollContainer, 0);
            await sleep(450);

            const messages = findMessages();
            const firstText = messages[0] ? getMessageText(messages[0]).slice(0, 120) : '';
            const signature = `${messages.length}:${firstText}:${scrollContainer.scrollHeight}`;

            if (signature === previousSignature) {
                stablePasses += 1;
            } else {
                stablePasses = 0;
                previousSignature = signature;
            }
        }

        await sleep(250);
        scrollElementTo(scrollContainer, originalTop);
    }

    async function exportToMarkdown() {
        await loadEntireConversation();

        const messages = findMessages();
        if (messages.length === 0) {
            alert('No messages found. ChatGPT likely changed its page structure again.');
            return;
        }

        console.log(`Processing ${messages.length} messages...`);

        const lines = [];
        const title = extractConversationTitle();
        const date = formatDate();
        const pageUrl = window.location.href;
        const seenMessages = new Set();

        lines.push(`# ${title}\n`);
        lines.push(`**Date:** ${date}`);
        lines.push(`**Source:** [chatgpt.com](${pageUrl})\n`);
        lines.push(`---\n`);

        messages.forEach((messageElement, index) => {
            const sender = identifySender(messageElement, index);
            const content = processMessageContent(messageElement);
            if (!content) return;

            const fingerprint = `${sender}::${content}`;
            if (seenMessages.has(fingerprint)) return;
            seenMessages.add(fingerprint);

            lines.push(`### **${sender}**\n`);
            lines.push(content);
            lines.push('\n---\n');
        });

        const markdownContent = `${lines.join('\n').trim()}\n`;
        const blob = new Blob([markdownContent], { type: 'text/markdown' });
        const downloadUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const safeTitle = title.replace(/[<>:"/\\|?*]/g, '').replace(/\s+/g, ' ').trim();

        link.href = downloadUrl;
        link.download = safeTitle ? `${safeTitle} (${date}).md` : `ChatGPT_Conversation_${date}.md`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(downloadUrl);

        console.log(`Export completed: ${seenMessages.size} messages exported`);
    }

    function setButtonBusy(button, busy) {
        button.disabled = busy;
        button.textContent = busy ? 'Exporting...' : 'Export as Markdown';
        button.style.opacity = busy ? '0.7' : '1';
        button.style.cursor = busy ? 'wait' : 'pointer';
    }

    function addExportButton() {
        if (document.querySelector('#chatgpt-export-markdown-btn') || !document.body) return;

        const button = document.createElement('button');
        button.id = 'chatgpt-export-markdown-btn';
        button.type = 'button';
        button.textContent = 'Export as Markdown';
        button.style.cssText = [
            'position: fixed',
            'right: 20px',
            'bottom: 20px',
            'padding: 10px 18px',
            'background: #10a37f',
            'color: #fff',
            'border: none',
            'border-radius: 999px',
            'font: 600 14px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
            'cursor: pointer',
            'z-index: 2147483647',
            'box-shadow: 0 8px 24px rgba(0,0,0,0.22)',
        ].join(';');

        button.addEventListener('mouseenter', () => {
            if (!button.disabled) button.style.background = '#0d8f6e';
        });

        button.addEventListener('mouseleave', () => {
            button.style.background = '#10a37f';
        });

        button.addEventListener('click', async () => {
            try {
                setButtonBusy(button, true);
                await exportToMarkdown();
            } catch (error) {
                console.error('Markdown export failed:', error);
                alert(`Export failed: ${error.message}`);
            } finally {
                setButtonBusy(button, false);
            }
        });

        document.body.appendChild(button);
    }

    function bootstrap() {
        addExportButton();

        const observer = new MutationObserver(() => {
            if (!document.querySelector('#chatgpt-export-markdown-btn')) {
                addExportButton();
            }
        });

        observer.observe(document.documentElement, { childList: true, subtree: true });
        setInterval(addExportButton, 2000);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
    } else {
        bootstrap();
    }
})();
