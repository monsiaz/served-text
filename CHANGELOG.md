# Changelog

## 0.1.0 (2026-12-26)

First release.

- `readHead`: title, lang, description, canonical, first h1, robots metas and the count of JSON-LD blocks.
- `mainText`: the text of `main`, else `article`, else `body` without navigation, header, footer and asides, with its count of characters and words.
- `shellSigns`: an empty application root and the number of external scripts.
- `directivesFor` and `readDirectives`: what the robots metas and the `X-Robots-Tag` header say to one crawler.
- `pageFacts`: all of the above for one response.
