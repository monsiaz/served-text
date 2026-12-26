// What a reader that runs no script gets from an HTML document: head fields and the main content as plain text.
// String work only, so the same code runs in a Worker, in Node and in a page.

const attribute = (tag: string, name: string): string | undefined => {
  const found = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return found ? decodeEntities(found[1] ?? found[2] ?? found[3] ?? '') : undefined;
};

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  hellip: '…',
  eacute: 'é',
  egrave: 'è',
  agrave: 'à',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
    if (code[0] !== '#') return NAMED[code.toLowerCase()] ?? entity;
    const point = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
  });
}

/** Removes every element of the given names with what it holds; an element left open runs to the end. */
function without(html: string, names: string[]): string {
  return names.reduce(
    (rest, name) => rest.replace(new RegExp(`<${name}\\b[^>]*>[\\s\\S]*?(?:</${name}\\s*>|$)`, 'gi'), ' '),
    html,
  );
}

function inner(html: string, name: string): string | undefined {
  const open = new RegExp(`<${name}\\b[^>]*>`, 'i').exec(html);
  if (!open) return undefined;
  const start = open.index + open[0].length;
  const end = html.toLowerCase().lastIndexOf(`</${name}`);
  return html.slice(start, end > start ? end : undefined);
}

const NOT_TEXT = ['script', 'style', 'template', 'svg', 'noscript'];
const AROUND = ['nav', 'header', 'footer', 'aside'];
const BLOCKS = 'p|div|li|ul|ol|tr|table|section|article|blockquote|pre|figure|figcaption|dt|dd|dl|form|main|h[1-6]';

export interface HeadFields {
  title?: string;
  lang?: string;
  description?: string;
  canonical?: string;
  h1?: string;
  /** `robots`, `googlebot`, `bingbot`… to the content of the meta of that name. */
  robotsMetas: Record<string, string>;
  jsonLdBlocks: number;
}

const flat = (text: string) =>
  decodeEntities(text.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

export function readHead(html: string): HeadFields {
  const document = html.replace(/<!--[\s\S]*?-->/g, ' ');
  const metas = [...document.matchAll(/<meta\b[^>]*>/gi)].map(([tag]) => ({
    name: attribute(tag, 'name')?.toLowerCase(),
    content: attribute(tag, 'content') ?? '',
  }));
  const robotsNames = /^(robots|googlebot|googlebot-news|bingbot|google-extended|applebot)$/;
  const canonical = [...document.matchAll(/<link\b[^>]*>/gi)]
    .map(([tag]) => tag)
    .find((tag) => /\brel\s*=\s*["']?canonical/i.test(tag));
  const title = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(document)?.[1];
  const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(without(document, NOT_TEXT))?.[1];
  return {
    title: title === undefined ? undefined : flat(title),
    lang: attribute(/<html\b[^>]*>/i.exec(document)?.[0] ?? '', 'lang'),
    description: metas.find((meta) => meta.name === 'description')?.content,
    canonical: canonical && attribute(canonical, 'href'),
    h1: h1 === undefined ? undefined : flat(h1),
    robotsMetas: Object.fromEntries(
      metas.filter((meta) => meta.name && robotsNames.test(meta.name)).map((meta) => [meta.name!, meta.content]),
    ),
    jsonLdBlocks: (document.match(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json/gi) ?? []).length,
  };
}

/** The content root: `main`, else `article`, else `body` without its navigation, header, footer and asides. */
function contentRoot(html: string): string {
  const document = without(html.replace(/<!--[\s\S]*?-->/g, ' '), NOT_TEXT);
  return inner(document, 'main') ?? inner(document, 'article') ?? without(inner(document, 'body') ?? document, AROUND);
}

function toText(html: string, annotated: boolean): string {
  const marked = html
    .replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_link, attributes: string, label: string) => {
      const href = attribute(` ${attributes}`, 'href');
      return annotated && href && !href.startsWith('#') ? `${label} (${href})` : label;
    })
    .replace(/<h([1-6])\b[^>]*>/gi, (_tag, level: string) => `\n\n${annotated ? `${'#'.repeat(Number(level))} ` : ''}`)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(new RegExp(`</?(?:${BLOCKS})\\b[^>]*>`, 'gi'), '\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(marked)
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line, index, lines) => line !== '' || lines[index - 1] !== '')
    .join('\n')
    .trim();
}

export interface MainText {
  /** Headings marked with `#`, link targets in parentheses. */
  text: string;
  /** Characters and words a person would read, without those marks. */
  chars: number;
  words: number;
  /** The first 2,000 visible characters, to tell two responses apart. */
  opening: string;
}

export function mainText(html: string): MainText {
  const root = contentRoot(html);
  const visible = toText(root, false).replace(/\s+/g, ' ').trim();
  return {
    text: toText(root, true),
    chars: visible.length,
    words: visible === '' ? 0 : visible.split(' ').length,
    opening: visible.slice(0, 2000),
  };
}

export interface ShellSigns {
  /** The id of an application root that is empty in the served HTML. */
  emptyRoot?: string;
  scripts: number;
}

/** Signs of a page whose content is built by a script: an empty mount point and script bundles. */
export function shellSigns(html: string): ShellSigns {
  const root = /<div\b[^>]*\bid\s*=\s*["']?(root|app|__next|__nuxt|svelte|main)["']?[^>]*>\s*<\/div>/i.exec(
    html.replace(/<!--[\s\S]*?-->/g, ''),
  );
  return { emptyRoot: root?.[1], scripts: (html.match(/<script\b[^>]*\bsrc\s*=/gi) ?? []).length };
}
