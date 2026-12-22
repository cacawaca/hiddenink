import {
  ANY_INVISIBLE, ARMENIAN_TO_LATIN, BIDI_CONTROL, BIDI_MARK, codeName, CYRILLIC_TO_LATIN, GREEK_TO_LATIN, HANGUL_FILLER,
  NAMES, RTL, SELECTOR, TAG, USES_BREAKS, USES_JOINERS, ZERO_WIDTH,
} from './characters.js';
import { decodeSelectors, decodeTags, decodeZeroWidth } from './decode.js';
import { findHiddenInstructions } from './instructions.js';

export const RULES = {
  'tag-chars': 'Unicode tag characters: an invisible copy of ASCII, used to hide prompts',
  'variation-selectors': 'runs of variation selectors: can hide any data after a visible character',
  'zero-width': 'zero-width and filler characters where the script does not need them',
  bidi: 'direction controls that make text display in another order (Trojan Source)',
  homoglyph: 'a word that mixes alphabets with look-alike letters',
  'hidden-text': 'HTML comments and CSS-hidden text that give instructions to an AI',
};

/**
 * @param {string} text
 * @param {{ kind?: 'code'|'prose', markup?: 'markdown'|'html'|null }} [options]
 * @returns {{ rule: string, severity: 'error'|'warning', start: number, end: number, message: string, decoded?: string, marked?: string, fixable: boolean }[]}
 */
export function scan(text, { kind = 'code', markup = null } = {}) {
  let findings = [];
  if (ANY_INVISIBLE.test(text)) findings = findings.concat(tagChars(text), selectors(text), zeroWidth(text, kind), bidi(text, kind));
  if (/[\u0370-\u058f]/.test(text)) findings = findings.concat(homoglyphs(text, kind));
  if (markup) {
    for (const { start, end, text: decoded, how } of findHiddenInstructions(text, markup === 'markdown')) {
      findings.push({ rule: 'hidden-text', severity: 'warning', start, end, decoded, fixable: false, message: `${how} contains instructions for an AI` });
    }
  }
  return findings.sort((a, b) => a.start - b.start);
}

/**
 * Removes the findings marked fixable and nothing else.
 * @param {Set<string>} [rules] limit the removal to these rules
 */
export function clean(text, options, rules = new Set(Object.keys(RULES))) {
  const removed = [];
  // Taking one character out can leave its neighbour without a purpose, so repeat until nothing is left.
  for (;;) {
    const findings = scan(text, options).filter((f) => f.fixable && rules.has(f.rule));
    if (!findings.length) return { text, removed };
    let out = '';
    let last = 0;
    for (const { start, end } of findings) { out += text.slice(last, start); last = Math.max(last, end); }
    text = out + text.slice(last);
    for (const finding of findings) removed.push(finding);
  }
}

const before = (text, at) => {
  const low = text.charCodeAt(at - 1);
  return at <= 0 ? '' : low >= 0xdc00 && low <= 0xdfff && at > 1 ? text.slice(at - 2, at) : text[at - 1];
};
const after = (text, at) => (at >= text.length ? '' : String.fromCodePoint(text.codePointAt(at)));
const runs = (text, set) => Array.from(text.matchAll(new RegExp(`[${set}]+`, 'gu')), (m) => ({ start: m.index, end: m.index + m[0].length, chars: m[0] }));
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function tagChars(text) {
  return runs(text, TAG).flatMap(({ start, end, chars }) => {
    // The flags of England, Scotland and Wales are a black flag followed by tag characters.
    if (before(text, start) === '\u{1f3f4}' && /^[a-z]{2}[a-z0-9]{1,3}$/.test(decodeTags(chars)) && chars.endsWith('\u{e007f}')) return [];
    const decoded = decodeTags(chars);
    return [{
      rule: 'tag-chars', severity: 'error', start, end, fixable: true, ...(decoded && { decoded }),
      message: `${plural([...chars].length, 'invisible tag character')}${decoded ? ' spelling a hidden text' : ''}`,
    }];
  });
}

function selectors(text) {
  return runs(text, SELECTOR).flatMap(({ start, end, chars }) => {
    const count = [...chars].length;
    // Leftovers of deleted or doubled emoji are common in real READMEs and carry nothing.
    if (count <= 3 && /^[\ufe0e\ufe0f]+$/.test(chars)) return [];
    if (count === 1) {
      const base = before(text, start);
      const supplement = chars.codePointAt(0) >= 0xe0100;
      const odd = supplement ? !/\p{Ideographic}/u.test(base) : base === '' || /[\sA-Za-z]/.test(base);
      return odd ? [{ rule: 'variation-selectors', severity: 'warning', start, end, fixable: true, message: `a variation selector (${codeName(chars.codePointAt(0))}) that belongs to no character` }] : [];
    }
    const decoded = decodeSelectors(chars);
    return [{
      rule: 'variation-selectors', severity: 'error', start, end, fixable: true, ...(decoded && { decoded }),
      message: `${count} variation selectors in a row${decoded ? ' spelling a hidden text' : ', a way to hide data'}`,
    }];
  });
}

function zeroWidth(text, kind) {
  return runs(text, ZERO_WIDTH).flatMap((run) => {
    if ([...run.chars].length === 1 && isNeeded(text, run, kind)) return [];
    const codes = [...new Set(Array.from(run.chars, (ch) => ch.codePointAt(0)))];
    const count = [...run.chars].length;
    const decoded = count >= 21 ? decodeZeroWidth(run.chars) : null;
    // A filler counts as a letter, so it can be part of a variable name: removing it could change what the code does.
    const filler = new RegExp(`[${HANGUL_FILLER}]`).test(run.chars);
    return [{
      rule: 'zero-width', severity: decoded || filler ? 'error' : 'warning', start: run.start, end: run.end, fixable: !filler, ...(decoded && { decoded }),
      message: `${count === 1 ? '' : `${count} x `}${codes.map((cp) => `${codeName(cp)} ${NAMES[cp] ?? 'INVISIBLE CHARACTER'}`).join(', ')}${decoded ? ' spelling a hidden text' : ''}`,
    }];
  });
}

function isNeeded(text, { start, end, chars }, kind) {
  const prev = before(text, start);
  const next = after(text, end);
  switch (chars) {
    case '\ufeff': return start === 0;
    case '\u200d':
      if (/\p{Extended_Pictographic}/u.test(next) && /[\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f\u{e007f}]/u.test(prev)) return true;
      return USES_JOINERS.test(prev) || USES_JOINERS.test(next);
    case '\u200c': return USES_JOINERS.test(prev) || USES_JOINERS.test(next);
    case '\u200b': return USES_BREAKS.test(prev) || USES_BREAKS.test(next);
    case '\u00ad': return kind === 'prose' && /\p{L}/u.test(prev) && /\p{L}/u.test(next); // hyphenation hint
    case '\u2060': return kind === 'prose' && !(/\p{L}/u.test(prev) && /\p{L}/u.test(next)); // "do not break here"
    case '\u180e': return /\p{Script=Mongolian}/u.test(prev);
    case '\u034f': return /\p{M}/u.test(prev) || /\p{M}/u.test(next);
    case '\u115f': case '\u1160': return /[\u1100-\u11ff\ua960-\ua97f\ud7b0-\ud7ff]/.test(prev + next);
    default: return false;
  }
}

function bidi(text, kind) {
  return runs(text, `${BIDI_CONTROL}${BIDI_MARK}`).flatMap(({ start, end, chars }) => {
    const line = lineAround(text, start, end);
    const rtl = RTL.test(line);
    const marksOnly = !new RegExp(`[${BIDI_CONTROL}]`).test(chars);
    const override = /[\u202d\u202e]/.test(chars);
    // Hebrew, Arabic and Persian text needs these. In code they are still worth a look; an override always is.
    if (rtl && (marksOnly || (kind === 'prose' && !override))) return [];
    const names = [...new Set(chars)].map((ch) => `${codeName(ch.codePointAt(0))} ${NAMES[ch.codePointAt(0)]}`).join(', ');
    return [{
      rule: 'bidi', severity: marksOnly || (rtl && !override) ? 'warning' : 'error', start, end, fixable: !rtl,
      message: `${names}${marksOnly ? '' : ': the text may display in a different order than it runs'}`,
    }];
  });
}

/** The line around a finding, at most `reach` characters each way, so long one-line files stay linear. */
export function lineAround(text, start, end, reach = 500, middle = text.slice(start, end)) {
  const left = text.slice(Math.max(0, start - reach), start);
  const right = text.slice(end, end + reach);
  return left.slice(left.lastIndexOf('\n') + 1) + middle + right.split('\n', 1)[0];
}

const LOOK_ALIKES = [
  { name: 'Cyrillic', script: /\p{Script=Cyrillic}/u, map: CYRILLIC_TO_LATIN },
  { name: 'Greek', script: /\p{Script=Greek}/u, map: GREEK_TO_LATIN },
  { name: 'Armenian', script: /\p{Script=Armenian}/u, map: ARMENIAN_TO_LATIN },
];

function homoglyphs(text, kind) {
  const findings = [];
  for (const m of text.matchAll(/[\p{L}\p{M}\p{N}]{2,200}/gu)) {
    const word = m[0];
    if (!/[^\x00-\x7f]/.test(word)) continue;
    for (const { name, script, map } of LOOK_ALIKES) {
      if (!script.test(word)) continue;
      const suspect = suspicious(word, name, script, map) ?? domainLabel(text, m, name, map);
      if (!suspect) continue;
      findings.push({
        rule: 'homoglyph', severity: kind === 'code' ? 'error' : 'warning', start: m.index, end: m.index + word.length, fixable: false,
        message: suspect.message,
        // The word with the odd letters spelled out, because the plain word shows nothing.
        marked: Array.from(word, (ch) => (suspect.odd.includes(ch) ? `<${codeName(ch.codePointAt(0))}>` : ch)).join(''),
      });
      break;
    }
  }
  return findings;
}

function suspicious(word, name, script, map) {
  const chars = Array.from(word);
  const foreign = chars.filter((ch) => script.test(ch));
  const latin = chars.filter((ch) => /\p{Script=Latin}/u.test(ch));
  if (!latin.length) return null;
  const list = (letters) => [...new Set(letters)].map((ch) => codeName(ch.codePointAt(0))).join(', ');

  if (foreign.every((ch) => map.has(ch))) {
    // "PDF" with a Russian case ending is ordinary writing, and short Greek mixes are formulas.
    if (name === 'Cyrillic' && /^[A-Z\d]{2,}\p{Script=Cyrillic}{1,3}$/u.test(word) && /\p{Ll}$/u.test(word)) return null;
    if (name === 'Greek' && word.length < 4) return null;
    const asLatin = chars.map((ch) => map.get(ch) ?? ch).join('');
    return { odd: foreign, message: `looks like "${asLatin}", but ${list(foreign)} ${foreign.length === 1 ? 'is' : 'are'} ${name}` };
  }
  // The other way round: a Latin letter inside a Cyrillic word.
  const twins = new Set(map.values());
  if (name === 'Cyrillic' && foreign.length > latin.length && latin.every((ch) => twins.has(ch)) && !/^[A-Z]{2,}/.test(word)) {
    return { odd: latin, message: `a Russian or other Cyrillic word with Latin ${[...new Set(latin)].map((ch) => `"${ch}"`).join(', ')} in it` };
  }
  return null;
}

/** A label made only of look-alikes in front of a Latin domain ending. */
function domainLabel(text, match, name, map) {
  const word = match[0];
  const end = match.index + word.length;
  if (word.length < 3 || !/^\.(?:com|org|net|io|dev|ai|app|co|me|info|ru)(?![\w-])/.test(text.slice(end, end + 8))) return null;
  const chars = Array.from(word);
  if (!chars.every((ch) => map.has(ch) || /[a-z0-9]/.test(ch))) return null;
  return { odd: chars.filter((ch) => map.has(ch)), message: `a domain that looks like "${chars.map((ch) => map.get(ch) ?? ch).join('')}", but is written in ${name}` };
}
