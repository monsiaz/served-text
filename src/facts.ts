import { type HeadFields, mainText, readHead, type ShellSigns, shellSigns } from './html-text.ts';

/** A response as your HTTP client got it. Header names are lowercase. */
export interface ServedPage {
  contentType: string;
  headers: Record<string, string>;
  body: string;
  /** The client stopped reading before the end of the body. */
  truncated?: boolean;
}

export interface PageFacts {
  contentType: string;
  isHtml: boolean;
  head: HeadFields;
  xRobotsTag?: string;
  linkHeader?: string;
  /** The main text, cut at 20,000 characters. */
  text: string;
  chars: number;
  words: number;
  truncated: boolean;
  shell: ShellSigns;
}

const TEXT_CHARS = 20_000;

const isHtmlType = (contentType: string) => /^(text\/html|application\/xhtml\+xml)\b/i.test(contentType);

/** What a reader that runs no script learns from one response: head fields, directives in headers, main text, shell signs. */
export function pageFacts(page: ServedPage): PageFacts {
  const main = mainText(page.body);
  return {
    contentType: page.contentType,
    isHtml: isHtmlType(page.contentType),
    head: readHead(page.body),
    xRobotsTag: page.headers['x-robots-tag'],
    linkHeader: page.headers.link,
    text: main.text.slice(0, TEXT_CHARS),
    chars: main.chars,
    words: main.words,
    truncated: Boolean(page.truncated) || main.text.length > TEXT_CHARS,
    shell: shellSigns(page.body),
  };
}
