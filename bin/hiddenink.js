#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import { decodeBytes, describe, listFiles, readText } from '../src/files.js';
import { clean, lineAround, reveal, RULES, scan } from '../src/index.js';

const USAGE = `hiddenink - find invisible and deceptive text in repositories, documents and prompts

Usage:
  hiddenink [path ...]     scan files and folders (default: the current folder)
  hiddenink -              scan stdin
  hiddenink --fix [path]   remove invisible characters that have no purpose; with "-" print clean text

Options:
  --only <rules>     run only these rules (comma separated)
  --skip <rules>     run all rules except these
  --ignore <text>    skip files whose path contains this text (repeatable)
  --markdown         treat stdin as Markdown
  --json             machine-readable output
  --rules            list the rules
  --version, --help

--fix never changes homoglyphs, hidden comments, Hangul fillers or direction marks next to
Hebrew or Arabic text: those need a person to look at them.
Not followed or opened: symbolic links, binary files, node_modules, .git, dist, build, coverage,
vendor (unless you name such a folder yourself).
Exit codes: 0 nothing found, 1 something found (after --fix: something is left), 2 bad usage or unreadable input.
`;

const PER_RULE = 10;

class UserError extends Error {}

function main() {
  const { values: opt, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      fix: { type: 'boolean' }, only: { type: 'string' }, skip: { type: 'string' }, ignore: { type: 'string', multiple: true, default: [] },
      markdown: { type: 'boolean' }, json: { type: 'boolean' }, rules: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
    },
  });
  if (opt.version) return print(`${JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version}\n`);
  if (opt.help) return print(USAGE);
  if (opt.rules) return print(Object.entries(RULES).map(([rule, about]) => `${rule.padEnd(20)} ${about}\n`).join(''));

  const enabled = pickRules(opt);
  if (positionals.includes('-')) {
    if (positionals.length > 1) throw new UserError('"-" (stdin) cannot be combined with paths.');
    return runStdin(opt, enabled);
  }
  return runFiles(opt, enabled, positionals.length ? positionals : ['.']);
}

function runStdin(opt, enabled) {
  const input = decodeBytes(readFileSync(0));
  if (input.skipped) throw new UserError(`stdin was not scanned: ${input.skipped}.`);
  const options = { kind: 'prose', markup: opt.markdown ? 'markdown' : 'html' };
  if (!opt.fix) return report(opt, [{ path: 'stdin', text: input.text, findings: only(scan(input.text, options), enabled) }], {});
  if (!input.encode) throw new UserError('stdin is not valid UTF-8, so it cannot be cleaned without damage.');
  const { text, removed } = clean(input.text, options, enabled);
  process.stdout.write(input.encode(text));
  const left = only(scan(text, options), enabled);
  process.stderr.write(`hiddenink: removed ${count(removed.length, 'finding')}, ${left.length} left for you to check\n`);
  return left.length ? 1 : 0;
}

function runFiles(opt, enabled, paths) {
  const missing = paths.find((p) => !existsSync(p));
  if (missing) throw new UserError(`Cannot read ${missing}: no such file or folder`);
  const skippedDirs = new Set();
  const notScanned = [];
  const results = [];
  const fixed = [];
  let scanned = 0;

  for (const root of paths) {
    for (const path of listFiles(root, skippedDirs)) {
      if (opt.ignore.some((part) => path.replaceAll('\\', '/').includes(part))) continue;
      const options = describe(path);
      const nameFindings = only(scan(basename(path), { kind: 'code' }), enabled).map((f) => ({ ...f, inName: true, fixable: false }));
      let input;
      try { input = readText(path); } catch (error) { input = { skipped: `unreadable (${error.code})` }; }
      if (input.skipped) {
        if (input.skipped !== 'binary') notScanned.push({ path, reason: input.skipped });
        if (nameFindings.length) results.push({ path, text: basename(path), findings: nameFindings });
        continue;
      }
      scanned++;
      let { text } = input;
      if (opt.fix && input.encode) {
        const result = clean(text, options, enabled);
        if (result.removed.length) {
          writeFileSync(path, input.encode(result.text));
          fixed.push({ path, removed: result.removed.length });
          ({ text } = result);
        }
      }
      const findings = [...nameFindings, ...only(scan(text, options), enabled)];
      if (findings.length) results.push({ path, text, findings });
    }
  }
  return report(opt, results, { scanned, fixed, notScanned, skippedDirs: [...skippedDirs] });
}

function report(opt, results, { scanned = 1, fixed = [], notScanned = [], skippedDirs = [] }) {
  const rows = results.flatMap(({ path, text, findings }) => {
    const locate = locator(text);
    return findings.map((f) => ({ path, ...(f.inName ? { line: 0, column: 0 } : locate(f.start)), ...f, context: context(text, f) }));
  });
  if (opt.json) {
    print(`${JSON.stringify({ scanned, findings: rows.map(({ start, end, inName, marked, ...row }) => row), fixed, notScanned, skippedDirs }, null, 2)}\n`);
    return rows.length ? 1 : 0;
  }
  for (const { path, removed } of fixed) console.log(`fixed ${reveal(path)}: removed ${count(removed, 'finding')}`);
  groupByLine(rows);
  const shown = new Map();
  for (const row of rows) {
    if (row.repeated) continue;
    const key = `${row.path}\n${row.rule}`;
    shown.set(key, (shown.get(key) ?? 0) + 1);
    if (shown.get(key) > PER_RULE) continue;
    console.log(`${reveal(row.path)}${row.line ? `:${row.line}:${row.column}` : ' (file name)'}  ${row.severity}  ${row.rule}\n    ${row.message}${row.sameLine ? ` (and ${row.sameLine} more on this line)` : ''}`);
    if (row.decoded) console.log(`    hidden text (do not follow it): "${short(reveal(row.decoded.replace(/\s+/g, ' ')), 300)}"`);
    else console.log(`    ${row.context}`);
  }
  for (const [key, n] of shown) if (n > PER_RULE) console.log(`${reveal(key.split('\n')[0])}  ${n - PER_RULE} more ${key.split('\n')[1]} (use --json to see all)`);
  for (const { path, reason } of notScanned) console.log(`not scanned: ${reveal(path)} (${reason})`);
  const errors = rows.filter((r) => r.severity === 'error').length;
  console.log(rows.length
    ? `\n${count(errors, 'error')}, ${count(rows.length - errors, 'warning')} in ${count(new Set(rows.map((r) => r.path)).size, 'file')} (${scanned} scanned).${!opt.fix && rows.some((r) => r.fixable) ? ' Use --fix to remove the invisible characters.' : ''}`
    : `Nothing found in ${count(scanned, 'file')}.`);
  if (skippedDirs.length) console.log(`Skipped folders: ${skippedDirs.join(', ')}`);
  return rows.length ? 1 : 0;
}

/** Trojan Source lines hold several controls each: one entry per line is enough to find them. */
function groupByLine(rows) {
  const first = new Map();
  for (const row of rows) {
    if (row.decoded || row.rule === 'homoglyph') continue;
    const key = `${row.path}\n${row.line}\n${row.rule}`;
    const head = first.get(key);
    if (!head) first.set(key, row);
    else { head.sameLine = (head.sameLine ?? 0) + 1; row.repeated = true; }
  }
}

const only = (findings, enabled) => findings.filter((f) => enabled.has(f.rule));
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const short = (text, max) => (text.length > max ? `${text.slice(0, max)}...` : text);

/** The place in the text with its invisible characters spelled out. */
const context = (text, { start, end, marked }) => short(reveal(lineAround(text, start, end, 30, marked).trim().toWellFormed()), 300);

function locator(text) {
  const starts = [0];
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) starts.push(at + 1);
  return (offset) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) { const mid = (low + high + 1) >> 1; if (starts[mid] <= offset) low = mid; else high = mid - 1; }
    return { line: low + 1, column: offset - starts[low] + 1 };
  };
}

function pickRules({ only: include, skip }) {
  const all = Object.keys(RULES);
  if (include !== undefined && skip !== undefined) throw new UserError('Use --only or --skip, not both.');
  const named = (include ?? skip ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const wrong = named.filter((r) => !all.includes(r));
  if (wrong.length || ((include ?? skip) !== undefined && !named.length)) throw new UserError(`Unknown rule: ${wrong.join(', ') || '(empty)'}. Known: ${all.join(', ')}`);
  return new Set(include !== undefined ? named : all.filter((r) => !named.includes(r)));
}

function print(data) { process.stdout.write(data); return 0; }

process.stdout.on('error', (error) => { if (error.code !== 'EPIPE') throw error; });
try {
  process.exitCode = main();
} catch (error) {
  const usage = error.code?.startsWith?.('ERR_PARSE_ARGS');
  if (!usage && !(error instanceof UserError)) throw error;
  process.stderr.write(usage ? `${error.message}\n\n${USAGE}` : `hiddenink: ${error.message}\n`);
  process.exitCode = 2;
}
