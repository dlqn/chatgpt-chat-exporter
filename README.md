# ChatGPT Chat Exporter

> This repository started from the original work at [rashidazarang/chatgpt-chat-exporter](https://github.com/rashidazarang/chatgpt-chat-exporter). This version is now maintained independently and has diverged in scope and behavior.

Lightweight browser-side tooling for exporting ChatGPT conversations to Markdown.

The main use case is practical archival:
- save useful ChatGPT conversations into a local git repo
- keep them readable as normal Markdown files
- make them accessible to humans and agents working in the same project

This project is intentionally simple. It runs directly in the browser, has no build step, and prioritizes useful output over polished productization.

## Current Scope

The active exporter paths are:
- `exporter-markdown.js`
- `chatgpt-markdown-exporter.user.js`

These two files are intended to stay behaviorally aligned:
- `exporter-markdown.js` is the console / paste-and-run version
- `chatgpt-markdown-exporter.user.js` is the installed userscript version

Current focus:
- ChatGPT conversations
- Markdown export
- clean filenames for repo storage
- preserving useful structure such as code blocks, lists, tables, blockquotes, and links

## What It Does

- exports a ChatGPT conversation as Markdown
- uses the conversation title when available
- saves files with kebab-case names like `data-encryption-strategy-2026-04-28.md`
- preserves sender turns
- preserves code blocks, lists, tables, blockquotes, links, and headings
- includes the source URL and export date in the output

## Installation And Use

### Option 1: Userscript

Recommended for regular use.

1. Install a userscript manager:
   - [Violentmonkey](https://violentmonkey.github.io/)
   - [Tampermonkey](https://www.tampermonkey.net/)
   - Greasemonkey can work, but Firefox users often have a smoother experience with Violentmonkey
2. Open [chatgpt-markdown-exporter.user.js](./chatgpt-markdown-exporter.user.js).
3. Create a new userscript in your manager and paste in the file contents.
4. Open a ChatGPT conversation at `https://chatgpt.com/c/...`.
5. Click the floating `Export as Markdown` button.

### Option 2: DevTools Console

Useful for one-off exports or debugging.

1. Open a ChatGPT conversation.
2. Open browser DevTools.
3. Go to the Console tab.
4. Paste in the contents of [exporter-markdown.js](./exporter-markdown.js).
5. Run it and inspect the downloaded file.

## Output

The exporter writes a Markdown file with:
- conversation title
- export date
- source URL
- user / assistant turns
- serialized message content

Filename format:
- titled conversations: `{conversation-title}-{YYYY-MM-DD}.md`
- fallback: `chatgpt-conversation-{YYYY-MM-DD}.md`

## Limitations

This is a DOM-based exporter for a fast-changing web app. It is useful, but not guaranteed stable.

Known realities:
- ChatGPT’s page structure changes regularly
- selectors that work today may break later
- some formatting may not match ChatGPT’s visual rendering exactly
- this is designed for practical repo storage, not pixel-perfect archival

If ChatGPT changes and export quality drops, inspect:
- turn detection
- title extraction
- code block extraction
- leaked UI chrome
- list / table serialization

## Local Development

No build step is required.

Primary ways to test:

1. Install or update the userscript and run it on a real ChatGPT conversation.
2. Paste the console script into DevTools and compare output.

When reviewing output, check at minimum:
- correct title
- correct turn boundaries
- correct sender labels
- preserved code block contents
- readable list formatting
- readable table formatting
- no obvious ChatGPT UI chrome in the export

If you have saved artifacts such as exported markdown, page HTML, screenshots, or console logs, use those before guessing.

## Repository Notes

- `AGENTS.md` contains maintenance guidance for agents working in this repo
- the current priority is a reliable ChatGPT Markdown exporter, not broad multi-platform support
- practical fixes are preferred over heavy abstractions

## License

[MIT](LICENSE)
