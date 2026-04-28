# Exporter Guide

This repository currently supports one maintained export target: Markdown.

## Active Exporters

### `exporter-markdown.js`

- console / paste-and-run workflow
- run it in DevTools on an open ChatGPT conversation
- downloads a Markdown file immediately

### `chatgpt-markdown-exporter.user.js`

- userscript workflow
- install it in a userscript manager
- click the floating `Export as Markdown` button on a ChatGPT conversation

## Output

- Markdown file
- conversation title when available
- kebab-case filename like `data-encryption-strategy-2026-04-28.md`
- sender turns preserved
- code blocks, lists, tables, blockquotes, links, and headings preserved as well as practical

## Current Scope

This repo is intentionally narrow:
- ChatGPT conversations
- Markdown export
- browser-side execution with no build step

Older alternate formats may still appear in repo history, but they are not part of the current maintained product.
