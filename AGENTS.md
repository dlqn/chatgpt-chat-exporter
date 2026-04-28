# AGENTS.md

## Purpose

This repository is a lightweight browser-side tool for exporting ChatGPT conversations to local files, primarily Markdown.

The main practical use case is personal/internal archiving:
- save useful ChatGPT conversations into a git repo as Markdown
- make those conversations easy to read later
- make them accessible to coding/research agents working in the same repo

This is not currently maintained like a polished production product. Favor practical fixes over framework-heavy abstractions.

## Active Files

The active ChatGPT Markdown exporter paths are:
- `exporter-markdown.js`
- `chatgpt-markdown-exporter.user.js`

These two files should stay behaviorally aligned:
- `exporter-markdown.js` is the console/paste-and-run version
- `chatgpt-markdown-exporter.user.js` is the installed userscript version

If you change extraction, message detection, serialization, filename rules, or download behavior in one, update the other unless there is a specific reason not to.

Other files in the repo may be older experiments, alternate formats, archived versions, or documentation drift. Do not assume they reflect current behavior.

## Constraints

- No build step is required.
- The exporters are plain JavaScript intended to run directly in the browser.
- ChatGPT DOM structure changes regularly. Robustness matters more than elegance.
- Prefer stable selectors and semantic structure over CSS class dependence when possible.
- Avoid introducing dependencies unless absolutely necessary.

## Testing

Primary test methods:

1. Console script:
   - open a real ChatGPT conversation
   - open DevTools Console
   - paste `exporter-markdown.js`
   - run it and inspect the downloaded markdown

2. Userscript:
   - install or update `chatgpt-markdown-exporter.user.js`
   - open a real ChatGPT conversation
   - click the export button
   - inspect the downloaded markdown

When testing, check at minimum:
- correct conversation title
- correct turn boundaries
- correct sender labels
- code block contents
- list formatting
- table formatting
- absence of obvious ChatGPT UI chrome in output

If a user has already saved:
- exported markdown
- page HTML
- screenshots
- console logs

use those artifacts directly before guessing.

## Current Design Priorities

1. Export useful markdown, not perfect visual fidelity.
2. Keep message extraction resilient enough for normal prose + code-heavy chats.
3. Preserve code blocks, lists, tables, blockquotes, and links.
4. Keep filenames predictable and repo-friendly.
5. Prefer direct, debuggable logic over elaborate abstraction.

## When ChatGPT Changes And The Export Breaks

This is an expected maintenance scenario. Handle it methodically.

### First Response

1. Determine the failure mode:
   - no messages found
   - wrong title
   - duplicated/split turns
   - missing code blocks
   - leaked UI chrome
   - broken lists/tables

2. Collect evidence before editing:
   - saved exported markdown
   - saved page HTML
   - screenshot of the conversation
   - console output from the userscript or console exporter

3. Inspect the live or saved DOM:
   - top-level turn container
   - sender markers
   - content root
   - code block structure
   - table/list structure

### Selector Update Strategy

When updating selectors, prefer this order:

1. Stable `data-*` attributes like `data-testid`, `data-turn`, `data-message-author-role`
2. Semantic elements like `section`, `main`, `pre`, `table`, `blockquote`
3. ARIA labels/roles when they appear stable
4. Class selectors only as fallback

Do not assume class names are durable.

### Debugging Workflow

If the failure is unclear:

1. Add temporary debug logging to the userscript first.
2. Log only what is needed:
   - selector match counts
   - content root choice
   - sender attributes
   - code block subtree details
3. Have the user rerun the export and copy the console output.
4. Remove debug logging once the issue is resolved.

Do not leave noisy debug instrumentation behind after fixing the issue.

### Common Failure Patterns

- `No messages found`
  Usually means the top-level turn selector changed.

- Empty code blocks
  Usually means the code content lives in nested viewer/editor markup and is being lost by cloning or by reading the wrong node.

- Wrong title
  Usually means the exporter grabbed an in-thread heading instead of page title metadata.

- `You said:` / `ChatGPT said:` in output
  Usually means accessibility-only elements or action chrome are leaking into serialization.

- Flattened tables/lists
  Usually means the serializer fell back to text extraction instead of handling semantic nodes.

### Preferred Fix Style

- make the smallest change that resolves the observed break
- preserve working behavior for already-supported content types
- do not rewrite the whole exporter unless the current structure is clearly blocking progress

## Documentation Expectations

If behavior changes in a user-visible way, update the relevant docs.

Especially keep aligned:
- filename behavior
- installation/use instructions
- known limitations

Avoid overclaiming resilience or completeness. This repo should describe what works now, not an idealized architecture.
