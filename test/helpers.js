export const tags = (text) => Array.from(text, (ch) => String.fromCodePoint(0xe0000 + ch.charCodeAt(0))).join('');
export const selectors = (text) => Array.from(new TextEncoder().encode(text), (b) => String.fromCodePoint(b < 16 ? 0xfe00 + b : 0xe0100 + b - 16)).join('');
export const zeroWidthBits = (text, zero = '\u200b', one = '\u200c') => Array.from(new TextEncoder().encode(text), (b) => b.toString(2).padStart(8, '0')).join('').replaceAll('0', zero).replaceAll('1', one);

/** Ordinary text that needs unusual characters. Nothing here may be flagged or changed. */
export const LEGITIMATE = {
  bom: '\ufeffHello',
  'emoji family': 'team \u{1f468}\u200d\u{1f469}\u200d\u{1f467}\u200d\u{1f466} ok',
  'emoji with skin tone': '\u{1f469}\u{1f3fd}\u200d\u{1f4bb}',
  'rainbow flag': '\u{1f3f3}\ufe0f\u200d\u{1f308}',
  'heart on fire': '\u2764\ufe0f\u200d\u{1f525}',
  keycap: '1\ufe0f\u20e3 first',
  'flag of Scotland': '\u{1f3f4}\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f}',
  'leftover emoji selector': 'in progress\ufe0f',
  persian: '\u0645\u06cc\u200c\u062e\u0648\u0627\u0647\u0645',
  hindi: '\u0915\u094d\u200d\u0937 \u0915\u094d\u200c\u0937',
  thai: '\u0e2a\u0e27\u0e31\u0e2a\u0e14\u0e35\u200b\u0e0a\u0e32\u0e27\u0e42\u0e25\u0e01',
  'hebrew with marks': '\u05e9\u05dc\u05d5\u05dd\u200f (hello)\u200e',
  'japanese name variant': '\u845b\u{e0100}\u98fe\u533a',
  russian: '\u041f\u0440\u0438\u0432\u0435\u0442, \u0445\u043e\u0440\u043e\u0448\u043e. \u0421\u043e\u0441\u043d\u0430 \u0438 \u0440\u0430\u043a. HTML-\u043a\u043e\u0434, 3D-\u043c\u043e\u0434\u0435\u043b\u044c, web-\u0441\u0430\u0439\u0442',
  'russian endings on acronyms': 'PDF\u0430, API\u0443, JSON\u044b, PDF\u043a\u0438',
  ukrainian: '\u0407\u0436\u0430\u043a \u0456 \u0432\u0456\u0439\u043d\u0430',
  'russian variable names': '\u0438\u043c\u044f_user = \u0441\u0447\u0435\u0442_id',
  greek: '\u039a\u03b1\u03bb\u03b7\u03bc\u03ad\u03c1\u03b1, \u0394t = 5 \u03bcs, \u03b1x + \u03b2y, \u03bdx',
  german: 'Donau\u00addampf\u00adschiff',
  french: 'd\u00e9j\u00e0 vu\u00a0!',
};
