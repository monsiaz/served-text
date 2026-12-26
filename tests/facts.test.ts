import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { directivesFor, readDirectives } from '../src/directives.ts';
import { pageFacts } from '../src/facts.ts';

const page = (name: string) => readFileSync(new URL(`../examples/pages/${name}.html`, import.meta.url), 'utf8');
const html = (name: string, headers: Record<string, string> = {}) =>
  pageFacts({ contentType: 'text/html; charset=utf-8', headers, body: page(name) });

test('an article served as HTML: head fields, main text without navigation, one external script', () => {
  const facts = html('article');
  assert.deepEqual(facts.head, {
    title: 'How to descale a kettle | Example Kitchen',
    lang: 'en',
    description: 'Descale a kettle with citric acid in four steps.',
    canonical: 'https://www.example.com/guides/descale-a-kettle',
    h1: 'How to descale a kettle',
    robotsMetas: {},
    jsonLdBlocks: 1,
  });
  assert.deepEqual([facts.isHtml, facts.chars, facts.words, facts.truncated], [true, 503, 98, false]);
  assert.match(facts.text, /^# How to descale a kettle\n\nLimescale/);
  assert.match(facts.text, /citric acid \(https:\/\/www\.example\.com\/shop\/citric-acid\)/);
  assert.doesNotMatch(facts.text, /Popular this week|Example Street|Shop/);
  assert.doesNotMatch(facts.text, /\(#steps\)/, 'a link inside the page is not a target worth showing');
  assert.deepEqual(facts.shell, { emptyRoot: undefined, scripts: 1 });
});

test('an application shell: no text, an empty root, two bundles, and the noscript line is not content', () => {
  const facts = html('app-shell');
  assert.deepEqual([facts.chars, facts.words, facts.text], [0, 0, '']);
  assert.deepEqual(facts.shell, { emptyRoot: 'root', scripts: 2 });
  assert.equal(facts.head.h1, undefined);
});

test('directives come from the metas and from the X-Robots-Tag header, each crawler gets its own', () => {
  const facts = html('members', { 'x-robots-tag': 'googlebot: noindex, otherbot: nosnippet' });
  const directives = (crawler: string) =>
    readDirectives(directivesFor(crawler, facts.head.robotsMetas, facts.xRobotsTag));
  assert.deepEqual(directives('googlebot'), {
    noindex: true,
    nosnippet: false,
    noarchive: true,
    maxSnippet: 50,
    undocumented: [],
  });
  assert.deepEqual(directives('bingbot'), {
    noindex: false,
    nosnippet: true,
    noarchive: true,
    maxSnippet: undefined,
    undocumented: ['noai'],
  });
});

test('a body that is not HTML is said so, a long text is cut and flagged', () => {
  assert.equal(pageFacts({ contentType: 'application/pdf', headers: {}, body: '' }).isHtml, false);
  assert.equal(pageFacts({ contentType: 'application/xhtml+xml', headers: {}, body: '<main>x</main>' }).isHtml, true);
  const long = pageFacts({
    contentType: 'text/html',
    headers: {},
    body: `<main><p>${'word '.repeat(5000)}</p></main>`,
  });
  assert.deepEqual([long.text.length, long.truncated, long.words], [20_000, true, 5000]);
  assert.equal(
    pageFacts({ contentType: 'text/html', headers: {}, body: '<main>x</main>', truncated: true }).truncated,
    true,
  );
});

test('the Link header is kept as served', () => {
  const facts = html('article', {
    link: '<https://www.example.com/guides/descale-a-kettle.md>; rel="alternate"; type="text/markdown"',
  });
  assert.equal(
    facts.linkHeader,
    '<https://www.example.com/guides/descale-a-kettle.md>; rel="alternate"; type="text/markdown"',
  );
});
