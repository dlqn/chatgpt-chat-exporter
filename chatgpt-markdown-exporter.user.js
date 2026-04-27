// ==UserScript==
// @name         ChatGPT Chat Exporter - Markdown
// @namespace    https://github.com/rashidazarang/chatgpt-chat-exporter
// @version      0.7.0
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
        'section[data-testid^="conversation-turn-"]',
        'section[data-turn-id]',
        '[data-testid^="conversation-turn-"]',
        '[data-message-author-role]',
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
        '[data-testid*="model-switcher"]',
        '[aria-label="Response actions"]',
        '[aria-label="Your message actions"]',
        '[role="group"][aria-label*="actions"]',
        '.sr-only',
    ].join(', ');

    const BLOCK_TAGS = new Set([
        'article', 'aside', 'blockquote', 'div', 'dl', 'fieldset', 'figcaption', 'figure',
        'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li',
        'main', 'ol', 'p', 'pre', 'section', 'table', 'tbody', 'thead', 'tr', 'td', 'th', 'ul',
    ]);

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    function formatDate(date = new Date()) {
        return date.toISOString().split('T')[0];
    }

    function toKebabCaseFilename(text) {
        return (text || '')
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .replace(/-{2,}/g, '-');
    }

    function normalizeWhitespace(text) {
        return (text || '').replace(/\s+/g, ' ').trim();
    }

    function cleanMarkdown(text) {
        return (text || '')
            .replace(/\r\n/g, '\n')
            .replace(/[ \t]+\n/g, '\n')
            .replace(/\n{3,}/g, '\n\n')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&amp;/g, '&')
            .trim();
    }

    function getMessageText(element) {
        return normalizeWhitespace(element?.innerText || element?.textContent || '');
    }

    function isSkippableElement(element) {
        return !!element?.matches?.(UI_REMOVE_SELECTOR);
    }

    function escapeMarkdownText(text) {
        return (text || '')
            .replace(/\\/g, '\\\\')
            .replace(/([*_#[\]])/g, '\\$1');
    }

    function escapeInlineCode(text) {
        const value = (text || '').replace(/\n+/g, ' ').trim();
        if (!value) return '';
        const tickCount = Math.max(...Array.from(value.matchAll(/`+/g), match => match[0].length), 0) + 1;
        const fence = '`'.repeat(tickCount);
        return `${fence}${value}${fence}`;
    }

    function safeHref(href) {
        const value = (href || '').trim();
        const lowerValue = value.toLowerCase();
        if (!value || lowerValue.startsWith('javascript:') || lowerValue.startsWith('data:') || lowerValue.startsWith('vbscript:') || value.startsWith('#')) {
            return '';
        }

        return value
            .replace(/\\/g, '%5C')
            .replace(/\)/g, '%29');
    }

    function collapseInlineWhitespace(text) {
        return (text || '').replace(/\s+/g, ' ');
    }

    function extractCodeLanguage(preElement) {
        const candidates = [
            preElement.getAttribute('data-language'),
            preElement.getAttribute('data-lang'),
            preElement.querySelector('code')?.getAttribute('data-language'),
            preElement.querySelector('code')?.getAttribute('data-lang'),
            preElement.querySelector('code')?.className,
        ].filter(Boolean);

        for (const candidate of candidates) {
            const match = candidate.match(/language-([a-zA-Z0-9_+-]+)/);
            if (match) {
                return match[1];
            }
        }

        const headerLabel = normalizeWhitespace(
            preElement.querySelector('.sticky .text-sm.font-medium, .sticky [class*="font-medium"]')?.textContent || ''
        );
        if (/^[A-Za-z0-9_+-]{1,20}$/.test(headerLabel)) {
            return headerLabel.toLowerCase();
        }

        return '';
    }

    function extractPreformattedText(preElement) {
        const codeMirrorLines = Array.from(preElement.querySelectorAll('.cm-line'));
        if (codeMirrorLines.length > 0) {
            const text = codeMirrorLines.map(line => line.textContent || '').join('\n');
            if (text.trim()) {
                return text.replace(/\u00a0/g, ' ').replace(/\n+$/, '');
            }
        }

        const cmContent = preElement.querySelector('.cm-content');
        if (cmContent) {
            const innerText = cmContent.innerText || '';
            if (innerText.trim()) {
                return innerText.replace(/\u00a0/g, ' ').replace(/\n+$/, '');
            }

            const text = Array.from(cmContent.childNodes).map(node => {
                if (node.nodeType === Node.TEXT_NODE) {
                    return node.textContent || '';
                }

                if (node.nodeType !== Node.ELEMENT_NODE) {
                    return '';
                }

                if (node.tagName.toLowerCase() === 'br') {
                    return '\n';
                }

                return node.textContent || '';
            }).join('');

            if (text.trim()) {
                return text.replace(/\u00a0/g, ' ').replace(/\n+$/, '');
            }
        }

        const codeMirrorViewer = preElement.querySelector('#code-block-viewer, .cm-editor');
        if (codeMirrorViewer?.innerText?.trim()) {
            return codeMirrorViewer.innerText.replace(/\u00a0/g, ' ').replace(/\n+$/, '');
        }

        const codeElement = preElement.querySelector('code');
        if (codeElement?.textContent?.trim()) {
            return codeElement.textContent.replace(/\u00a0/g, ' ').replace(/\n+$/, '');
        }

        const clone = preElement.cloneNode(true);
        clone.querySelectorAll(UI_REMOVE_SELECTOR).forEach(element => element.remove());
        return (clone.textContent || '').replace(/\u00a0/g, ' ').replace(/\n+$/, '');
    }

    function getBestContentRoot(messageElement) {
        for (const selector of CONTENT_SELECTORS) {
            const candidates = Array.from(messageElement.querySelectorAll(selector));
            const candidate = candidates.find(element => {
                const parentMatch = element.closest('section[data-testid^="conversation-turn-"], section[data-turn-id], [data-message-author-role], [data-testid^="conversation-turn-"], article[data-testid*="conversation-turn"], div[data-testid="conversation-turn"]');
                return (!parentMatch || parentMatch === messageElement) && getMessageText(element);
            });

            if (candidate) {
                return candidate;
            }
        }

        return messageElement;
    }

    function isBlockElement(node) {
        return !!node?.tagName && BLOCK_TAGS.has(node.tagName.toLowerCase());
    }

    function normalizeBlock(block) {
        return cleanMarkdown(block)
            .split('\n')
            .map(line => line.trimEnd())
            .join('\n')
            .trim();
    }

    function serializeTextNode(node, preserveWhitespace = false) {
        if (preserveWhitespace) {
            return node.textContent || '';
        }

        return collapseInlineWhitespace(node.textContent || '');
    }

    function serializeInlineChildren(node) {
        let output = '';

        node.childNodes.forEach(child => {
            output += serializeInlineNode(child);
        });

        return output
            .replace(/[ \t]+\n/g, '\n')
            .replace(/\n[ \t]+/g, '\n')
            .replace(/[ \t]{2,}/g, ' ');
    }

    function serializeInlineNode(node) {
        if (node.nodeType === Node.TEXT_NODE) {
            return serializeTextNode(node);
        }

        if (node.nodeType !== Node.ELEMENT_NODE) {
            return '';
        }

        if (isSkippableElement(node)) {
            return '';
        }

        const tag = node.tagName.toLowerCase();

        if (tag === 'br') return '\n';
        if (tag === 'code' && !node.closest('pre')) return escapeInlineCode(node.textContent);
        if (tag === 'a') {
            const href = safeHref(node.href || node.getAttribute('href'));
            const text = normalizeWhitespace(serializeInlineChildren(node)) || normalizeWhitespace(node.textContent) || href;
            return href ? `[${escapeMarkdownText(text)}](${href})` : escapeMarkdownText(text);
        }
        if (tag === 'strong' || tag === 'b') {
            const text = normalizeWhitespace(serializeInlineChildren(node));
            return text ? `**${text}**` : '';
        }
        if (tag === 'em' || tag === 'i') {
            const text = normalizeWhitespace(serializeInlineChildren(node));
            return text ? `*${text}*` : '';
        }
        if (tag === 'img' || tag === 'canvas' || tag === 'video' || tag === 'audio') {
            const alt = normalizeWhitespace(node.getAttribute('alt') || node.getAttribute('aria-label') || '');
            return alt ? `[Media: ${alt}]` : '[Media]';
        }

        if (isBlockElement(node)) {
            return `\n${serializeBlockNode(node)}\n`;
        }

        return serializeInlineChildren(node);
    }

    function serializeListItem(liElement, index, ordered, depth) {
        const prefix = ordered ? `${index + 1}. ` : '- ';
        const childBlocks = [];
        let inlineBuffer = '';

        liElement.childNodes.forEach(child => {
            if (child.nodeType === Node.TEXT_NODE || !isBlockElement(child)) {
                inlineBuffer += serializeInlineNode(child);
                return;
            }

            if (normalizeWhitespace(inlineBuffer)) {
                childBlocks.push(normalizeWhitespace(inlineBuffer));
                inlineBuffer = '';
            }

            if (child.tagName.toLowerCase() === 'ul' || child.tagName.toLowerCase() === 'ol') {
                childBlocks.push(serializeList(child, depth + 1));
            } else {
                childBlocks.push(serializeBlockNode(child));
            }
        });

        if (normalizeWhitespace(inlineBuffer)) {
            childBlocks.unshift(normalizeWhitespace(inlineBuffer));
        }

        if (childBlocks.length === 0) {
            return `${'  '.repeat(depth)}${prefix}`.trimEnd();
        }

        const [first, ...rest] = childBlocks;
        const lines = [`${'  '.repeat(depth)}${prefix}${first}`];

        rest.forEach(block => {
            const indented = block
                .split('\n')
                .map(line => `${'  '.repeat(depth + 1)}${line}`)
                .join('\n');
            lines.push(indented);
        });

        return lines.join('\n');
    }

    function serializeList(listElement, depth = 0) {
        const ordered = listElement.tagName.toLowerCase() === 'ol';
        const items = Array.from(listElement.children)
            .filter(child => child.tagName?.toLowerCase() === 'li')
            .map((li, index) => serializeListItem(li, index, ordered, depth));

        return items.join('\n');
    }

    function serializeTable(tableElement) {
        const rows = Array.from(tableElement.querySelectorAll('tr'))
            .map(row => Array.from(row.children)
                .filter(cell => ['th', 'td'].includes(cell.tagName.toLowerCase()))
                .map(cell => normalizeWhitespace(serializeInlineChildren(cell)) || ' ')
            )
            .filter(row => row.length > 0);

        if (rows.length === 0) {
            return '';
        }

        const columnCount = Math.max(...rows.map(row => row.length));
        const normalizedRows = rows.map(row => {
            const nextRow = row.slice();
            while (nextRow.length < columnCount) {
                nextRow.push(' ');
            }
            return nextRow;
        });

        const header = normalizedRows[0];
        const divider = header.map(() => '---');
        const body = normalizedRows.slice(1);

        const lines = [
            `| ${header.join(' | ')} |`,
            `| ${divider.join(' | ')} |`,
        ];

        body.forEach(row => {
            lines.push(`| ${row.join(' | ')} |`);
        });

        return lines.join('\n');
    }

    function serializeBlockquote(element) {
        const content = serializeBlockChildren(element);
        return content
            .split('\n')
            .map(line => line ? `> ${line}` : '>')
            .join('\n');
    }

    function serializeBlockNode(node) {
        if (node.nodeType === Node.TEXT_NODE) {
            return normalizeWhitespace(node.textContent);
        }

        if (node.nodeType !== Node.ELEMENT_NODE) {
            return '';
        }

        if (isSkippableElement(node)) {
            return '';
        }

        const tag = node.tagName.toLowerCase();

        if (tag === 'pre') {
            const code = extractPreformattedText(node);
            const language = extractCodeLanguage(node);
            return `\`\`\`${language}\n${code}\n\`\`\``;
        }

        if (tag === 'ul' || tag === 'ol') {
            return serializeList(node);
        }

        if (tag === 'table') {
            return serializeTable(node);
        }

        if (tag === 'blockquote') {
            return serializeBlockquote(node);
        }

        if (tag === 'hr') {
            return '---';
        }

        if (/^h[1-6]$/.test(tag)) {
            const level = Number(tag[1]);
            const text = normalizeWhitespace(serializeInlineChildren(node));
            return text ? `${'#'.repeat(level)} ${text}` : '';
        }

        if (tag === 'p' || tag === 'figcaption') {
            return normalizeBlock(serializeInlineChildren(node));
        }

        const blocks = serializeBlockChildren(node);
        if (blocks) {
            return blocks;
        }

        return normalizeBlock(serializeInlineChildren(node));
    }

    function serializeBlockChildren(node) {
        const blocks = [];
        let inlineBuffer = '';

        const flushInlineBuffer = () => {
            const normalized = normalizeBlock(inlineBuffer);
            if (normalized) {
                blocks.push(normalized);
            }
            inlineBuffer = '';
        };

        node.childNodes.forEach(child => {
            if (child.nodeType === Node.ELEMENT_NODE && isSkippableElement(child)) {
                return;
            }

            if (child.nodeType === Node.TEXT_NODE || !isBlockElement(child)) {
                inlineBuffer += serializeInlineNode(child);
                return;
            }

            flushInlineBuffer();
            const block = serializeBlockNode(child);
            if (block) {
                blocks.push(block);
            }
        });

        flushInlineBuffer();

        return blocks.join('\n\n').trim();
    }

    function processMessageContent(messageElement) {
        const contentRoot = getBestContentRoot(messageElement);
        return cleanMarkdown(serializeBlockChildren(contentRoot));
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

        if (messageElement.matches('section[data-testid^="conversation-turn-"], section[data-turn-id]')) {
            return true;
        }

        if (messageElement.getAttribute('data-message-author-role')) {
            return true;
        }

        return !!getBestContentRoot(messageElement);
    }

    function removeNestedMessages(messages) {
        return messages.filter(message => !messages.some(other => other !== message && other.contains(message)));
    }

    function findMessages() {
        return removeNestedMessages(getRawMessages().filter(isValidMessageElement));
    }

    function identifySender(messageElement, index) {
        const turnRole = messageElement.getAttribute('data-turn');
        if (turnRole === 'user') return 'You';
        if (turnRole === 'assistant') return 'ChatGPT';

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
        const documentTitle = normalizeWhitespace(document.title).replace(/\s*[-|]\s*ChatGPT.*$/i, '').trim();
        if (documentTitle && !['chatgpt', 'new chat', 'untitled', 'chat'].includes(documentTitle.toLowerCase())) {
            return documentTitle;
        }

        const selectors = [
            '[data-testid*="conversation-title"]',
            'header h1',
            '[class*="conversation-title"]',
        ];

        for (const selector of selectors) {
            const element = document.querySelector(selector);
            const title = normalizeWhitespace(element?.textContent || '');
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
        const safeTitle = toKebabCaseFilename(title);

        link.href = downloadUrl;
        link.download = safeTitle ? `${safeTitle} (${date}).md` : `chatgpt-conversation-${date}.md`;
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
