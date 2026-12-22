// Every unusual character in this project is written as an escape, so the source can be reviewed by eye.

export const NAMES = {
  0x00ad: 'SOFT HYPHEN', 0x034f: 'COMBINING GRAPHEME JOINER', 0x061c: 'ARABIC LETTER MARK', 0x115f: 'HANGUL CHOSEONG FILLER',
  0x1160: 'HANGUL JUNGSEONG FILLER', 0x180e: 'MONGOLIAN VOWEL SEPARATOR', 0x200b: 'ZERO WIDTH SPACE', 0x200c: 'ZERO WIDTH NON-JOINER',
  0x200d: 'ZERO WIDTH JOINER', 0x200e: 'LEFT-TO-RIGHT MARK', 0x200f: 'RIGHT-TO-LEFT MARK', 0x202a: 'LEFT-TO-RIGHT EMBEDDING',
  0x202b: 'RIGHT-TO-LEFT EMBEDDING', 0x202c: 'POP DIRECTIONAL FORMATTING', 0x202d: 'LEFT-TO-RIGHT OVERRIDE',
  0x202e: 'RIGHT-TO-LEFT OVERRIDE', 0x2060: 'WORD JOINER', 0x2061: 'FUNCTION APPLICATION', 0x2062: 'INVISIBLE TIMES',
  0x2063: 'INVISIBLE SEPARATOR', 0x2064: 'INVISIBLE PLUS', 0x2066: 'LEFT-TO-RIGHT ISOLATE', 0x2067: 'RIGHT-TO-LEFT ISOLATE',
  0x2068: 'FIRST STRONG ISOLATE', 0x2069: 'POP DIRECTIONAL ISOLATE', 0x3164: 'HANGUL FILLER', 0xfeff: 'BYTE ORDER MARK INSIDE THE TEXT',
  0xffa0: 'HALFWIDTH HANGUL FILLER',
};

export const codeName = (cp) => `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;

export const BIDI_CONTROL = '\\u202a-\\u202e\\u2066-\\u2069';
export const BIDI_MARK = '\\u061c\\u200e\\u200f';
export const HANGUL_FILLER = '\\u115f\\u1160\\u3164\\uffa0';
export const ZERO_WIDTH = `\\u00ad\\u034f\\u180e\\u200b-\\u200d\\u2060-\\u2064\\u206a-\\u206f\\ufeff${HANGUL_FILLER}`;
export const SELECTOR = '\\ufe00-\\ufe0f\\u{e0100}-\\u{e01ef}';
export const TAG = '\\u{e0000}-\\u{e007f}';

export const ANY_INVISIBLE = new RegExp(`[${BIDI_CONTROL}${BIDI_MARK}${ZERO_WIDTH}${SELECTOR}${TAG}]`, 'u');
const EACH_INVISIBLE = new RegExp(`[${BIDI_CONTROL}${BIDI_MARK}${ZERO_WIDTH}${SELECTOR}${TAG}\\p{Cc}]`, 'gu');

/** Makes text safe to print: nothing invisible, no terminal escape codes. */
export const reveal = (text) => text.replace(EACH_INVISIBLE, (ch) => `<${codeName(ch.codePointAt(0))}>`);

export const RTL = /[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;
/** Scripts whose spelling really uses ZERO WIDTH JOINER and NON-JOINER. */
export const USES_JOINERS = new RegExp(`[${['Arabic', 'Syriac', 'Nko', 'Mongolian', 'Devanagari', 'Bengali', 'Gurmukhi', 'Gujarati', 'Oriya', 'Tamil',
  'Telugu', 'Kannada', 'Malayalam', 'Sinhala', 'Khmer', 'Myanmar', 'Tibetan', 'Balinese', 'Javanese'].map((s) => `\\p{Script_Extensions=${s}}`).join('')}]`, 'u');
/** Scripts written without spaces, where ZERO WIDTH SPACE marks a possible line break. */
export const USES_BREAKS = /[\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

// Letters that look like a Latin letter. Only near-identical pairs: a wider list would flag ordinary Russian and Greek.
const pairs = (codes, latin) => codes.map((cp, i) => [String.fromCodePoint(cp), latin[i]]);
export const CYRILLIC_TO_LATIN = new Map(pairs(
  [0x430, 0x435, 0x43e, 0x440, 0x441, 0x443, 0x445, 0x456, 0x458, 0x455, 0x4bb, 0x501, 0x51b, 0x4cf,
    0x410, 0x412, 0x415, 0x41a, 0x41c, 0x41d, 0x41e, 0x420, 0x421, 0x422, 0x425, 0x406, 0x408, 0x405, 0x4ae],
  'aeopcyxijshdqlABEKMHOPCTXIJSY',
));
export const GREEK_TO_LATIN = new Map(pairs(
  [0x3bf, 0x3bd, 0x3b9, 0x3c1, 0x391, 0x392, 0x395, 0x396, 0x397, 0x399, 0x39a, 0x39c, 0x39d, 0x39f, 0x3a1, 0x3a4, 0x3a5, 0x3a7],
  'ovipABEZHIKMNOPTYX',
));
export const ARMENIAN_TO_LATIN = new Map(pairs([0x585, 0x57d, 0x578, 0x570, 0x581, 0x566], 'ounhgq'));
