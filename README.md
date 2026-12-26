<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/header-dark.svg">
  <img src="assets/header-light.svg" alt="served-text" width="880">
</picture>

# served-text

`served-text` reads an HTML response the way a crawler that runs no JavaScript does, and gives you what it found: the head fields, the robots directives addressed to each crawler, the main text with its length, and the signs of a page whose content only exists after a script has run.

A browser shows the page after its scripts have run. A crawler that runs none gets the HTML the server sent, and for an application built in the browser that HTML can hold no text at all. This library measures what is in it.

It is the reading step of the [AI check of tools.azcode.tech](https://tools.azcode.tech/en/ai/), without the requests and without the verdict.

## Input and output

Input: the body of a response as a string, its content type and its headers. Output: plain objects, no verdict.

| Function | Gives |
|---|---|
| `pageFacts({ contentType, headers, body })` | All of the below for one response, the text cut at 20,000 characters. |
| `readHead(html)` | `title`, `lang`, `description`, `canonical`, the first `h1`, the robots metas by name (`robots`, `googlebot`, `bingbot`, `googlebot-news`, `google-extended`, `applebot`) and the number of JSON-LD blocks. |
| `mainText(html)` | `text` with headings marked `#` and link targets in parentheses, `chars` and `words` of what a person would read, and `opening`, the first 2,000 characters. |
| `shellSigns(html)` | `emptyRoot`, the id of an application root served empty (`root`, `app`, `__next`, `__nuxt`, `svelte`, `main`), and `scripts`, the number of external scripts. |
| `directivesFor(crawler, metas, header)` | The directive values that reach one crawler, from the `robots` meta, the meta of its own name and the `X-Robots-Tag` header. |
| `readDirectives(values)` | `noindex`, `nosnippet`, `noarchive`, `maxSnippet`, and the values no engine documents (`noai`, `noimageai`). |

## Stack and requirements

- Node 20 or later to run it, Node 22.6 or later for the tests
- TypeScript, no runtime dependency
- String work only, no DOM: the same code runs in Node, in a Worker and in a page
- The package is not on the npm registry, so npm takes it from GitHub and compiles it on install.

## Run

```sh
npm install github:monsiaz/served-text
```

```ts
import { directivesFor, pageFacts, readDirectives } from 'served-text';

const response = await fetch('https://www.example.com/');
const facts = pageFacts({
  contentType: response.headers.get('content-type') ?? '',
  headers: Object.fromEntries(response.headers),
  body: await response.text(),
});

facts.chars;             // characters of main text in the served HTML
facts.shell.emptyRoot;   // 'root' when the page is an empty application shell
readDirectives(directivesFor('googlebot', facts.head.robotsMetas, facts.xRobotsTag)).noindex;
```

### Development

```sh
npm ci
npm test          # node:test, Node 22.6 or later
npm run lint && npm run typecheck
```

## Result

`examples/pages` holds three invented pages of one site: an article served as HTML, the shell of a single-page application, and a members page with robots metas and an `X-Robots-Tag` header.

```sh
git clone https://github.com/monsiaz/served-text && cd served-text
npm ci
```

```console
$ node --experimental-strip-types --disable-warning=ExperimentalWarning examples/facts.ts
https://www.example.com/guides/descale-a-kettle
  title        How to descale a kettle | Example Kitchen
  text         503 characters, 98 words
  scripts      1
  JSON-LD      1
  googlebot    no directive
  bingbot      no directive

https://app.example.com/
  title        Example Kitchen
  text         0 characters, 0 words
  scripts      2, empty #root
  JSON-LD      0
  googlebot    no directive
  bingbot      no directive

https://www.example.com/members/recipes
  title        Members' recipes | Example Kitchen
  text         83 characters, 13 words
  scripts      0
  JSON-LD      0
  googlebot    noindex, noarchive, max-snippet 50
  bingbot      nosnippet, noarchive, undocumented: noai

# How to descale a kettle

Limescale slows a kettle down and ends up in the cup. Citric acid removes it in a quarter of an hour, without the smell of vinegar.

## What you need

Two tablespoons of citric acid (https://www.example.com/shop/citric-acid)

Half a litre of water

## Steps

Fill the kettle halfway and bring it to the boil.

Unplug it, add the citric acid and wait fifteen minutes.

Empty it and rinse twice.

Boil a full kettle of clean water and throw it away.

Hard water asks for this once a month. See the steps again or read about water hardness (/guides/water-hardness).
```

The article gives 503 characters without its navigation, its aside and its footer. The application shell gives none: its only sentence sits in `noscript`, which is not content, and its root is empty. On the members page Googlebot gets `noindex` from the header, `noarchive` from the `robots` meta and `max-snippet` from its own meta; bingbot gets none of the header, which is addressed to others.

### How it reads

**The main text.** Comments, `script`, `style`, `template`, `svg` and `noscript` are removed with what they hold. The content root is `main`, else `article`, else `body` without `nav`, `header`, `footer` and `aside`. Block elements end a line, headings get one `#` per level, a link keeps its target in parentheses unless the target is a fragment of the same page. Entities are decoded once, after the tags are gone, so markup written as text stays text.

**The counts.** `chars` and `words` are counted on the text without the `#` marks and the link targets.

**The shell.** An element `<div id="root"></div>` with nothing inside, under one of six usual ids, is an empty root. The library does not decide that a page is a shell: it gives the empty root, the scripts and the length of the text, and you set the threshold. The check this comes from calls a page unreadable under 200 characters.

**The directives.** A crawler reads the `robots` meta and the meta of its own name. In `X-Robots-Tag`, a value that opens with `name:` is addressed to that crawler until the next name; a value before any name is for all. `none` means `noindex`, `nosnippet` and `noarchive`.

## Limits

The parser is a set of regular expressions on a string, not an HTML parser. It reads documents as servers send them and does not repair a broken tree: an element left open runs to the end, and nested `main` or `article` elements are taken from the first opening to the last closing tag.

It runs no script, so it says nothing about what a rendering crawler such as Googlebot ends up with. It does not fetch, and it gives no score. Named entities beyond a short list (`amp`, `lt`, `gt`, `quot`, `apos`, `nbsp` and a few accented letters) are left as written.

### What else exists

Read on 26 December 2026.

[mozilla/readability](https://github.com/mozilla/readability) extracts the article of a page for a reader view. It needs a DOM (the browser's or `jsdom`), scores candidates to find the article and returns cleaned HTML. Use it when you want the article. `served-text` is smaller and answers another question: how much text the raw response holds, and what its head and headers tell a crawler.

## Licence

MIT, see `LICENSE`. [Simon Azoulay](https://azcode.tech).
