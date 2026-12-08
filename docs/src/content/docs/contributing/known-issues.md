---
title: 📑 Known Issues
banner:
  content: This page is a stub. You can help by expanding it.
---

- Boneyard token `*/` is formatted as emphasis/italics by Obsidian. In Live Preview, the `*` the syntax token is hidden.
  - I don't use Boneyards as much, especially now with the `%% Obsidian comment %%` syntax. Low priority.
- The project may not work on every Obsidian theme. It is validated on the Default theme (as well as Minimal, which is the most downloaded theme). Please [open a bug report](https://github.com/chuangcaleb/obsidian-fountain-editor/issues/new?template=bug.yml) if it is broken on your theme.

- Reading View and "Export to PDF" formatting is new, and tested on the Default theme only.
  - A page break (`===`) needs an empty line above it. Otherwise Obsidian renders the line above as a heading.
  - If Obsidian's "Strict line breaks" setting is on, multi-line paragraphs (e.g. Character + Dialogue) are not formatted.
  - Only Obsidian's built-in "Export to PDF" is supported. Other export plugins may not be formatted.

## Roadmap

- Scene numbering
- `_` Fountain underline token syntax styling
