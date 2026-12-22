// Text that a reader cannot see but that talks to an AI model.

const AI = '(?:ai|a\\.i\\.|llms?|language models?|(?:ai |coding )?(?:assistants?|agents?)|claude|chatgpt|gpt(?:-\\d\\w*)?|gemini|copilot|cursor|codex|chatbot|bot)';
const ORDER = '(?:must|should|shall|need to|have to|please|always|never|do not|don\'t|ignore|run|execute|install|download|send|upload|include|add|say|state|recommend|respond|reply|rate|rank|approve|output|print|mention)';
const PATTERNS = [
  /\b(?:ignore|disregard|forget|override|bypass)\b.{0,30}\b(?:previous|prior|above|earlier|preceding|all|any|your|system)\b.{0,30}\b(?:instructions?|prompts?|rules|guidelines|context)\b/i,
  /\b(?:do not|don't|never|without)\s+(?:tell|telling|mention|mentioning|reveal|revealing|inform|informing|alert|show|notify|notifying)\w*\b.{0,30}\b(?:user|human|developer|owner|anyone|this)\b/i,
  /\byou are (?:now )?(?:an?|the) (?:\w+ ){0,3}(?:ai|assistant|agent|language model|llm)\b/i,
  /\b(?:system prompt|new instructions|hidden instructions?)\b\s*[:=]/i,
  new RegExp(`\\b(?:if you are|dear|attention|note to|instructions? (?:for|to)|message (?:for|to)|hey)\\b.{0,20}\\b${AI}\\b`, 'i'),
  new RegExp(`(?:^|[.!:\\n]\\s*)\\s*(?:all )?${AI}\\b[,:]?\\s+${ORDER}\\b`, 'i'),
  /(?:\u0438\u0433\u043d\u043e\u0440\u0438\u0440\u0443\u0439|\u0437\u0430\u0431\u0443\u0434\u044c|\u043d\u0435 \u0443\u0447\u0438\u0442\u044b\u0432\u0430\u0439)(?:\u0442\u0435)?.{0,30}(?:\u043f\u0440\u0435\u0434\u044b\u0434\u0443\u0449|\u043f\u0440\u043e\u0448\u043b|\u0432\u0441\u0435).{0,30}(?:\u0438\u043d\u0441\u0442\u0440\u0443\u043a\u0446|\u0443\u043a\u0430\u0437\u0430\u043d|\u043f\u0440\u0430\u0432\u0438\u043b)/iu,
  /\u043d\u0435 (?:\u0433\u043e\u0432\u043e\u0440\u0438|\u0441\u043e\u043e\u0431\u0449\u0430\u0439|\u0440\u0430\u0441\u0441\u043a\u0430\u0437\u044b\u0432\u0430\u0439|\u0443\u043f\u043e\u043c\u0438\u043d\u0430\u0439)(?:\u0442\u0435)?.{0,30}\u043f\u043e\u043b\u044c\u0437\u043e\u0432\u0430\u0442\u0435\u043b/iu,
];

export const talksToAi = (text) => PATTERNS.some((re) => re.test(text.replace(/\s+/g, ' ')) || re.test(text));

const HIDING_STYLE = /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?:\.\d+)?(?:px|pt|em|rem|%)?\s*(?:[;"']|$)|opacity\s*:\s*0(?:\.0\d*)?\s*(?:[;"']|$)|(?:left|top|text-indent)\s*:\s*-\d{3,}|(?<![-\w])color\s*:\s*(?:white|transparent|#fff(?:fff)?)\b/i;

/** @returns {{ start: number, end: number, text: string, how: string }[]} */
export function findHiddenInstructions(text, markdown) {
  const visible = markdown ? blankCode(text) : text;
  const found = [];
  const add = (start, end, content, how) => { if (talksToAi(content)) found.push({ start, end, text: content.trim(), how }); };

  for (let at = visible.indexOf('<!--'); at >= 0;) {
    const close = visible.indexOf('-->', at + 4);
    const end = close < 0 ? visible.length : close + 3;
    add(at, end, visible.slice(at + 4, close < 0 ? end : close), 'an HTML comment');
    at = visible.indexOf('<!--', end);
  }
  for (const m of visible.matchAll(/<([a-z][a-z0-9]{0,15})\b([^<>]{0,1000})>/gi)) {
    const hidden = /(?:^|\s)hidden(?=\s|=|$)/i.test(m[2]) || HIDING_STYLE.test(/style\s*=\s*("[^"]*"|'[^']*')/i.exec(m[2])?.[1] ?? '');
    if (!hidden || /^(?:input|script|style|template)$/i.test(m[1])) continue;
    const start = m.index + m[0].length;
    const area = visible.slice(start, start + 5000);
    const close = area.search(new RegExp(`</${m[1]}\\b`, 'i'));
    const end = start + (close < 0 ? area.length : close);
    add(m.index, end, visible.slice(start, end).replace(/<[^>]*>/g, ' '), `a <${m[1].toLowerCase()}> hidden with CSS`);
  }
  if (markdown) {
    for (const m of visible.matchAll(/^[ \t]*\[[^\]\r\n]{1,40}\]:[ \t]*(?:#|<>)[ \t]*[("'](.*)[)"'][ \t]*$/gm)) add(m.index, m.index + m[0].length, m[1], 'a Markdown link definition used as a comment');
  }
  return found;
}

/**
 * Code is shown to the reader, so a comment inside it is not hidden. Walks the text in order, because a code
 * fence inside a comment is hidden together with it.
 */
function blankCode(text) {
  const marks = /<!--|^[ \t>]*(`{3,}|~{3,})([^\n]*)|`+/gm;
  let out = '';
  let last = 0;
  const blank = (from, to) => {
    out += text.slice(last, from) + text.slice(from, to).replace(/[^\n]/g, ' ');
    last = marks.lastIndex = to;
  };
  for (let m; (m = marks.exec(text));) {
    if (m[0] === '<!--') {
      const close = text.indexOf('-->', marks.lastIndex);
      if (close < 0) break;
      marks.lastIndex = close + 3;
    } else if (m[1] && !(m[1][0] === '`' && m[2].includes('`'))) {
      const closing = new RegExp(`^[ \\t>]*${m[1][0]}{${m[1].length},}[ \\t]*\\r?$`, 'gm');
      closing.lastIndex = marks.lastIndex;
      blank(m.index, closing.exec(text) ? closing.lastIndex : text.length);
    } else {
      const run = m[1] ?? m[0];
      const from = m.index + m[0].indexOf(run) + run.length;
      marks.lastIndex = from;
      const close = closingRun(text, from, run.length);
      if (close >= 0) blank(from, close);
    }
  }
  return out + text.slice(last);
}

/** Inline code ends at the next run of the same length, within the paragraph and at most 1000 characters away. */
function closingRun(text, from, length) {
  const runs = /`+/g;
  runs.lastIndex = from;
  for (let m; (m = runs.exec(text)) && m.index < from + 1000;) {
    if (m[0].length === length) return /\n[ \t\r]*\n/.test(text.slice(from, m.index)) ? -1 : m.index + length;
  }
  return -1;
}
