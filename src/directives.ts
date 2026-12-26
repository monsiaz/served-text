export interface Directives {
  noindex: boolean;
  nosnippet: boolean;
  noarchive: boolean;
  /** `max-snippet:n`, when present. */
  maxSnippet?: number;
  /** Values no engine documents: `noai`, `noimageai`. */
  undocumented: string[];
}

const UNDOCUMENTED = ['noai', 'noimageai'];

export function readDirectives(values: string[]): Directives {
  const tokens = values.flatMap((value) =>
    value
      .toLowerCase()
      .split(',')
      .map((token) => token.trim()),
  );
  const has = (token: string) => tokens.includes(token);
  const maxSnippet = tokens
    .map((token) => /^max-snippet:\s*(-?\d+)$/.exec(token)?.[1])
    .find((found) => found !== undefined);
  return {
    noindex: has('noindex') || has('none'),
    nosnippet: has('nosnippet') || has('none'),
    noarchive: has('noarchive') || has('none'),
    maxSnippet: maxSnippet === undefined ? undefined : Number(maxSnippet),
    undocumented: UNDOCUMENTED.filter(has),
  };
}

/**
 * The values that apply to a crawler from a page's robots metas and its `X-Robots-Tag` header. A header value may be
 * addressed to one crawler (`googlebot: noindex`); an unaddressed one applies to all.
 */
export function directivesFor(crawler: string, metas: Record<string, string>, header = ''): string[] {
  const name = crawler.toLowerCase();
  const fromMetas = Object.entries(metas)
    .filter(([meta]) => meta === 'robots' || meta === name)
    .map(([, content]) => content);
  // Several header fields arrive joined by ", ": a part that opens with "name:" addresses what follows to that crawler.
  const fromHeader: string[] = [];
  let addressee: string | undefined;
  for (const part of header
    .split(',')
    .map((piece) => piece.trim())
    .filter(Boolean)) {
    const addressed = /^([a-z][a-z0-9_-]*):\s*(.*)$/i.exec(part);
    const isDirective =
      addressed && /^(max-snippet|max-image-preview|max-video-preview|unavailable_after)$/i.test(addressed[1]!);
    if (addressed && !isDirective) {
      addressee = addressed[1]!.toLowerCase();
      if (addressee === name) fromHeader.push(addressed[2]!);
    } else if (addressee === undefined || addressee === name) fromHeader.push(part);
  }
  return [...fromMetas, ...fromHeader];
}
