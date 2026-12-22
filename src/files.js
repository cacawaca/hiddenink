import { lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join } from 'node:path';

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', 'vendor']);
const PROSE = new Set('.md .mdx .markdown .txt .rst .adoc .html .htm .xhtml .tex .po .pot .srt .vtt .csv .tsv .json .jsonl .arb .yaml .yml .xml .resx .strings .properties .ftl .xliff .xlf .svg'.split(' '));
const MARKDOWN = new Set(['.md', '.mdx', '.markdown', '.mdc']);
const HTML = new Set(['.html', '.htm', '.xhtml', '.vue', '.svelte']);
export const MAX_SIZE = 20 * 1024 * 1024;

/** How strict to be: in data and prose, direction marks and soft hyphens can be ordinary typography. */
export function describe(path) {
  const ext = extname(path).toLowerCase();
  return {
    kind: PROSE.has(ext) || MARKDOWN.has(ext) ? 'prose' : 'code',
    markup: MARKDOWN.has(ext) ? 'markdown' : HTML.has(ext) ? 'html' : null,
  };
}

/** Lists files under a path. Symbolic links are not followed. A folder you name yourself is always entered. */
export function* listFiles(path, skippedDirs) {
  if (!statSync(path).isDirectory()) { yield path; return; }
  for (const name of readdirSync(path).sort()) {
    const full = path === '.' ? name : join(path, name);
    let info;
    try { info = lstatSync(full); } catch { continue; }
    if (info.isDirectory()) {
      if (SKIP_DIRS.has(basename(full))) skippedDirs.add(basename(full));
      else yield* listFiles(full, skippedDirs);
    } else if (info.isFile()) yield full;
  }
}

/** @returns {{ text: string, encode: ((s: string) => Buffer) | null } | { skipped: string }} */
export function decodeBytes(bytes) {
  if (bytes.length > MAX_SIZE) return { skipped: 'larger than 20 MB' };
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le', { ignoreBOM: true }).decode(bytes), encode: (s) => Buffer.from(s, 'utf16le') };
  }
  if (bytes.subarray(0, 8000).includes(0)) return { skipped: 'binary' };
  try {
    return { text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes), encode: (s) => Buffer.from(s, 'utf8') };
  } catch {
    // Broken UTF-8 can still hide something, but it cannot be written back without damage.
    return { text: new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes), encode: null };
  }
}

export const readText = (path) => decodeBytes(readFileSync(path));
