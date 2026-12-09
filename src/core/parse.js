// Thin wrapper over marked's lexer. Only tokens are used; marked's HTML
// renderer is never called.
//
// marked runs synchronously in the page, and parts of it are superlinear on
// hostile input (list items, block quotes, emphasis), so parsing is bounded
// by time rather than by trying to predict marked's cost:
// - Blocks: the lexer checks a deadline each time it starts a block or a
//   nested block run. Past BLOCK_BUDGET_MS it stops, and the file is left as
//   plain text, like a file over MAX_BYTES.
// - Inline: runs longer than MAX_INLINE stay plain text, and once
//   INLINE_BUDGET_MS is spent the rest of the inline text stays plain too.
import { Lexer, Tokenizer } from 'marked';

export const MAX_BYTES = 2_000_000;
export const MAX_INLINE = 20_000;
export const BLOCK_BUDGET_MS = 750;
export const INLINE_BUDGET_MS = 750;

const OUT_OF_TIME = Symbol('out of time');

// marked's list() walks an item's lines in one loop that never calls back
// into the lexer, so the deadline is also checked in the per-line tests it
// builds from these factories.
const LIST_LINE_TESTS = [
  'nextBulletRegex',
  'hrRegex',
  'fencesBeginRegex',
  'headingBeginRegex',
  'htmlBeginRegex',
  'blockquoteBeginRegex',
];

// Checking the clock costs more than the regex test, so do it every 256th.
function timedRegExp(regex, deadline) {
  const timed = new RegExp(regex.source, regex.flags);
  let calls = 0;
  timed.test = (s) => {
    if ((++calls & 255) === 0 && performance.now() > deadline.block) throw OUT_OF_TIME;
    return regex.test(s);
  };
  return timed;
}

// A GFM table pads every row to the header's width in one call, so 28 KB of
// "|a|a|...|" plus "|x|" rows becomes millions of cells. Tables are capped by
// header columns x lines up to the next empty line, which over-counts rows.
export const MAX_TABLE_CELLS = 500_000;
const DELIMITER_ROW = /^[ \t]*\|?[ \t]*:?-[-:| \t]*$/;

function tableCells(src) {
  const firstEnd = src.indexOf('\n');
  if (firstEnd < 0) return 0;
  const secondEnd = src.indexOf('\n', firstEnd + 1);
  const second = src.slice(firstEnd + 1, secondEnd < 0 ? src.length : secondEnd);
  if (!DELIMITER_ROW.test(second)) return 0;
  // Pipes + 1, less the outer pipes, is never below marked's column count.
  // Only spaces and tabs are padding to marked; other blanks make cells.
  const header = src.slice(0, firstEnd).replace(/^[ \t]+|[ \t]+$/g, '');
  let columns = 1 - header.startsWith('|') - (header.length > 1 && header.endsWith('|'));
  for (let i = header.indexOf('|'); i >= 0; i = header.indexOf('|', i + 1)) columns++;
  columns = Math.max(columns, 1);
  let lines = 0;
  const maxLines = Math.ceil(MAX_TABLE_CELLS / columns);
  for (let at = 0; at < src.length && lines <= maxLines; lines++) {
    const end = src.indexOf('\n', at);
    // marked ends a table only at a line of spaces; a tab or form feed does not.
    if (/^ *$/.test(src.slice(at, end < 0 ? src.length : end))) break;
    at = end < 0 ? src.length : end + 1;
  }
  return columns * lines;
}

class BoundedTokenizer extends Tokenizer {
  constructor(deadline) {
    super();
    this.deadline = deadline;
    this.tableCells = 0;
    this.timedRules = null; // this.rules with list line tests that check the clock
  }

  table(src) {
    const cells = tableCells(src);
    if (cells > 0) {
      this.tableCells += cells;
      if (this.tableCells > MAX_TABLE_CELLS) throw OUT_OF_TIME;
    }
    return super.table(src);
  }

  list(src) {
    if (this.rules === this.timedRules) return super.list(src); // a nested list
    const rules = this.rules;
    if (this.timedRules?.base !== rules) this.timedRules = this.timeRules(rules);
    this.rules = this.timedRules;
    try {
      return super.list(src);
    } finally {
      this.rules = rules;
    }
  }

  timeRules(rules) {
    const other = { ...rules.other };
    for (const name of LIST_LINE_TESTS) {
      const make = rules.other[name];
      if (typeof make !== 'function') throw new Error(`marked changed: no rules.other.${name}`);
      const cache = new Map();
      other[name] = (indent) => {
        if (!cache.has(indent)) cache.set(indent, timedRegExp(make(indent), this.deadline));
        return cache.get(indent);
      };
    }
    return { ...rules, other, base: rules };
  }

  // marked tries space() first on every block, so this runs once per block.
  space(src) {
    if (performance.now() > this.deadline.block) throw OUT_OF_TIME;
    return super.space(src);
  }
}

// emStrong and del scan ahead for a closing delimiter at every opening one,
// in a loop that never calls back, so one paragraph under MAX_INLINE can be
// quadratic. Past the inline deadline these scans find no closer, so the
// delimiters stay text. (Overriding emStrong or del themselves would switch
// marked to a different masking path, so the regexes are wrapped instead.)
const DELIMITERS = [
  'emStrongLDelim',
  'emStrongRDelimAst',
  'emStrongRDelimUnd',
  'delLDelim',
  'delRDelim',
];

function inlineTimedRegExp(regex, deadline) {
  const timed = new RegExp(regex.source, regex.flags);
  let calls = 0;
  timed.exec = (s) => {
    if (deadline.inlineSpent) return null;
    if ((++calls & 255) === 0 && deadline.inline !== null && performance.now() > deadline.inline) {
      deadline.inlineSpent = true; // sticky: every later scan finds nothing
      return null;
    }
    return RegExp.prototype.exec.call(timed, s);
  };
  return timed;
}

class BoundedLexer extends Lexer {
  constructor(deadline) {
    super({ gfm: true, breaks: false, tokenizer: new BoundedTokenizer(deadline) });
    this.deadline = deadline;
    const rules = this.tokenizer.rules;
    const inline = { ...rules.inline };
    for (const name of DELIMITERS) {
      if (!(inline[name] instanceof RegExp))
        throw new Error(`marked changed: no rules.inline.${name}`);
      inline[name] = inlineTimedRegExp(inline[name], deadline);
    }
    this.tokenizer.rules = { ...rules, inline };
  }

  blockTokens(src, tokens, lastParagraphClipped) {
    if (performance.now() > this.deadline.block) throw OUT_OF_TIME;
    return super.blockTokens(src, tokens, lastParagraphClipped);
  }

  inlineTokens(src, tokens = []) {
    this.deadline.inline ??= performance.now() + this.deadline.inlineBudget;
    if (src.length > MAX_INLINE || performance.now() > this.deadline.inline) {
      tokens.push({ type: 'text', raw: src, text: src });
      return tokens;
    }
    return super.inlineTokens(src, tokens);
  }
}

/**
 * @param {string} text
 * @param {{ maxBytes?: number, blockBudgetMs?: number, inlineBudgetMs?: number }} [options]
 * @returns {{ tokens: object[] } | { tooLarge: true }} tooLarge: too big or too slow to render safely
 */
export function parse(
  text,
  { maxBytes = MAX_BYTES, blockBudgetMs = BLOCK_BUDGET_MS, inlineBudgetMs = INLINE_BUDGET_MS } = {},
) {
  // UTF-16 length is a cheap upper-bound proxy for bytes of ASCII-heavy text.
  if (text.length > maxBytes) return { tooLarge: true };
  // The inline clock starts when marked first lexes inline text, which it
  // does only after all blocks are done.
  const deadline = {
    block: performance.now() + blockBudgetMs,
    inline: null,
    inlineSpent: false,
    inlineBudget: inlineBudgetMs,
  };
  try {
    return { tokens: new BoundedLexer(deadline).lex(text) };
  } catch (error) {
    if (error === OUT_OF_TIME) return { tooLarge: true };
    // Very deep nesting overflows marked's recursion (RangeError) or a regex's
    // stack (SyntaxError "Stack overflow"). Treat it like any other limit.
    if (error instanceof RangeError && /call stack/i.test(error.message)) return { tooLarge: true };
    if (error instanceof SyntaxError && /stack/i.test(error.message)) return { tooLarge: true };
    throw error;
  }
}
