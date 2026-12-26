import { readFileSync } from 'node:fs';
import { directivesFor, pageFacts, readDirectives } from '../src/index.ts';

interface Response {
  url: string;
  file: string;
  headers: Record<string, string>;
}

const read = (file: string) => readFileSync(new URL(`./pages/${file}`, import.meta.url), 'utf8');
const responses = JSON.parse(read('responses.json')) as Response[];

for (const { url, file, headers } of responses) {
  const facts = pageFacts({ contentType: headers['content-type'] ?? '', headers, body: read(file) });
  console.log(url);
  console.log(`  title        ${facts.head.title}`);
  console.log(`  text         ${facts.chars} characters, ${facts.words} words`);
  console.log(
    `  scripts      ${facts.shell.scripts}${facts.shell.emptyRoot ? `, empty #${facts.shell.emptyRoot}` : ''}`,
  );
  console.log(`  JSON-LD      ${facts.head.jsonLdBlocks}`);
  for (const crawler of ['googlebot', 'bingbot']) {
    const values = directivesFor(crawler, facts.head.robotsMetas, facts.xRobotsTag);
    const { noindex, nosnippet, noarchive, maxSnippet, undocumented } = readDirectives(values);
    const set = [noindex && 'noindex', nosnippet && 'nosnippet', noarchive && 'noarchive'].filter(Boolean);
    if (maxSnippet !== undefined) set.push(`max-snippet ${maxSnippet}`);
    if (undocumented.length > 0) set.push(`undocumented: ${undocumented.join(', ')}`);
    console.log(`  ${crawler.padEnd(12)} ${set.join(', ') || 'no directive'}`);
  }
  console.log();
}

console.log(pageFacts({ contentType: 'text/html', headers: {}, body: read('article.html') }).text);
