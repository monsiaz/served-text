import assert from 'node:assert/strict';
import { test } from 'node:test';
import { directivesFor, readDirectives } from '../src/directives.ts';
import { decodeEntities, mainText, readHead, shellSigns } from '../src/html-text.ts';

const PAGE = `<!doctype html><html lang="fr"><head><title> Caf&eacute; &amp; th&#233; </title>
<meta name="description" content="Une page.">
<meta content="noindex, nofollow" name="robots"><meta name="googlebot" content="nosnippet">
<link rel="canonical" href="https://example.com/page/"><script type="application/ld+json">{"@type":"WebPage"}</script>
<style>p{color:red}</style></head>
<body><header><a href="/">Logo</a></header><nav>Menu</nav>
<main><h1>Titre <em>principal</em></h1><p>Premier paragraphe avec un <a href="https://example.com/x">lien</a>.</p>
<script>var hidden = "not text";</script><noscript>Activez JavaScript</noscript><svg><text>dessin</text></svg>
<h2>Section</h2><ul><li>Un</li><li>Deux</li></ul><!-- commentaire --></main>
<footer>Pied</footer></body></html>`;

test('head fields are read whatever the order of attributes', () => {
  const head = readHead(PAGE);
  assert.deepEqual(head, {
    title: 'Café & thé',
    lang: 'fr',
    description: 'Une page.',
    canonical: 'https://example.com/page/',
    h1: 'Titre principal',
    robotsMetas: { robots: 'noindex, nofollow', googlebot: 'nosnippet' },
    jsonLdBlocks: 1,
  });
});

test('main text: the main element, headings and link targets kept, scripts, styles, svg and noscript dropped', () => {
  const main = mainText(PAGE);
  assert.equal(
    main.text,
    '# Titre principal\n\nPremier paragraphe avec un lien (https://example.com/x).\n\n## Section\n\nUn\n\nDeux',
  );
  assert.equal(main.opening, 'Titre principal Premier paragraphe avec un lien. Section Un Deux');
  assert.deepEqual([main.chars, main.words], [64, 10]);
});

test('without main or article, the body is read without navigation, header, footer and asides', () => {
  const main = mainText(
    '<body><header>Top</header><nav>Menu</nav><div><p>Content here.</p></div><aside>Side</aside><footer>Bottom</footer></body>',
  );
  assert.equal(main.text, 'Content here.');
  assert.equal(mainText('<body><nav>Menu</nav><article><p>Story.</p></article></body>').text, 'Story.');
});

test('an application shell has almost no text, an empty root and script bundles', () => {
  const shell =
    '<!doctype html><html><head><title>Example App</title></head><body><noscript>You need to enable JavaScript to run this app.</noscript><div id="root"></div><script type="module" src="/assets/index.js"></script><script src="/a.js"></script></body></html>';
  assert.deepEqual(shellSigns(shell), { emptyRoot: 'root', scripts: 2 });
  assert.equal(mainText(shell).chars, 0);
  assert.deepEqual(shellSigns(PAGE), { emptyRoot: undefined, scripts: 0 });
  assert.equal(shellSigns('<div id="__next"><p>Rendered</p></div>').emptyRoot, undefined);
});

test('markup in text stays text: entities are decoded once and tags never survive', () => {
  assert.equal(
    mainText('<main><p>1 &lt; 2 &amp;&amp; &lt;script&gt;x&lt;/script&gt;</p></main>').text,
    '1 < 2 && <script>x</script>',
  );
  assert.equal(decodeEntities('&#x1F600; &#0; &bogus; &#99999999;'), '😀 &#0; &bogus; &#99999999;');
  assert.equal(mainText('<main><p>unclosed <script>alert(1)').text, 'unclosed');
});

test('directives: noindex, none, nosnippet, noarchive, max-snippet and undocumented values', () => {
  assert.deepEqual(readDirectives(['NOINDEX, nofollow', 'max-snippet:50, noai']), {
    noindex: true,
    nosnippet: false,
    noarchive: false,
    maxSnippet: 50,
    undocumented: ['noai'],
  });
  assert.deepEqual(readDirectives(['none']), {
    noindex: true,
    nosnippet: true,
    noarchive: true,
    maxSnippet: undefined,
    undocumented: [],
  });
  assert.deepEqual(readDirectives(['index, follow, max-snippet:-1']), {
    noindex: false,
    nosnippet: false,
    noarchive: false,
    maxSnippet: -1,
    undocumented: [],
  });
});

test('directives reach a crawler from the robots meta, its own meta, and the header addressed to it or to all', () => {
  const metas = { robots: 'noarchive', googlebot: 'nosnippet', bingbot: 'noindex' };
  assert.deepEqual(directivesFor('googlebot', metas), ['noarchive', 'nosnippet']);
  assert.deepEqual(directivesFor('bingbot', metas, 'noindex'), ['noarchive', 'noindex', 'noindex']);
  assert.deepEqual(directivesFor('googlebot', {}, 'googlebot: noindex, nofollow, bingbot: noarchive'), [
    'noindex',
    'nofollow',
  ]);
  assert.deepEqual(directivesFor('bingbot', {}, 'googlebot: noindex, nofollow, bingbot: noarchive'), ['noarchive']);
  assert.deepEqual(directivesFor('googlebot', {}, 'max-snippet:20, noarchive'), ['max-snippet:20', 'noarchive']);
});
