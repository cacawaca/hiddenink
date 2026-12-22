const printable = (text) => /[\p{L}\p{N}]/u.test(text) && !/[\p{Cc}\ufffd]/u.test(text.replace(/[\r\n\t]/g, ''));

/** Tag characters are a hidden copy of ASCII: U+E0041 is "A". */
export const decodeTags = (text) => Array.from(text, (ch) => ch.codePointAt(0) - 0xe0000)
  .map((c) => (c >= 0x20 && c < 0x7f ? String.fromCharCode(c) : c === 0x0a ? '\n' : '')).join('');

/** The usual scheme: the 256 variation selectors stand for the 256 byte values. */
export function decodeSelectors(text) {
  const bytes = Array.from(text, (ch) => {
    const cp = ch.codePointAt(0);
    return cp >= 0xe0100 ? cp - 0xe0100 + 16 : cp - 0xfe00;
  });
  return decodeUtf8(bytes);
}

/** Tries the common schemes with two different zero-width characters as 0 and 1. */
export function decodeZeroWidth(text) {
  const chars = Array.from(text);
  const kinds = [...new Set(chars)];
  const attempts = [];
  for (const zero of kinds) {
    for (const one of kinds) {
      if (zero === one) continue;
      const bits = chars.filter((ch) => ch === zero || ch === one).map((ch) => (ch === one ? '1' : '0')).join('');
      for (const size of [8, 7]) {
        if (bits.length < size * 3 || bits.length % size) continue;
        attempts.push(decodeUtf8(bits.match(new RegExp(`.{${size}}`, 'g')).map((b) => parseInt(b, 2))));
      }
    }
  }
  return attempts.find(Boolean) ?? null;
}

function decodeUtf8(bytes) {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes));
    return printable(text) ? text : null;
  } catch { return null; }
}
