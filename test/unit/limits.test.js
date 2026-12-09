// Hostile input must not hang the tab: big files stay raw, deep nesting is cut
// off, and pathological inline syntax finishes quickly.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_BYTES, parse } from '../../src/core/parse.js';
import { render } from '../../src/core/render.js';
import { createDocument } from '../helpers/fake-dom.js';

function timed(fn) {
  const start = performance.now();
  const result = fn();
  return { result, ms: performance.now() - start };
}

function renderText(md) {
  const parsed = parse(md);
  if (parsed.tooLarge) return parsed;
  return render(parsed.tokens, { document: createDocument(), baseUrl: 'https://e.example/a.md' });
}

test('files over the size limit are not parsed', () => {
  const { result, ms } = timed(() => parse('x'.repeat(MAX_BYTES + 1)));
  assert.deepEqual(result, { tooLarge: true });
  assert.ok(ms < 100);
});

const HOSTILE = {
  'deep blockquotes': `${'>'.repeat(10_000)} x`,
  'deep lists': Array.from({ length: 2_000 }, (_, i) => `${'  '.repeat(i)}- x`).join('\n'),
  'emphasis runs': '*a **'.repeat(20_000),
  'unclosed links': '[a]('.repeat(20_000),
  'many brackets': '['.repeat(50_000) + ']'.repeat(50_000),
  'long table': `| a | b |\n|---|---|\n${'| x | y |\n'.repeat(20_000)}`,
  backticks: `${'`'.repeat(30_000)}x`,
  // marked's inline tokenizer is quadratic on these (found by review): 7 s,
  // 42 s and 18 s unbounded. parse() bounds inline runs and total time.
  'emphasis dots': '*.'.repeat(300_000),
  'strong punctuation': 'a**.**'.repeat(80_000),
  'unbalanced emphasis': `${'*a '.repeat(40_000)}${'b*'.repeat(40_000)}`,
  'many hostile paragraphs': `${'*.'.repeat(9_000)}\n\n`.repeat(100),
  // marked's block tokenizer: quadratic list items and deep nesting (found by
  // re-review: 39 s, 12.6 s, 70 s, 51 s, out of memory, 10.5 s unbounded).
  'long list item': `- a\n${'  b\n'.repeat(80_000)}`,
  'lazy list item': `- a\n${'b\n'.repeat(80_000)}`,
  'nested dashes': `${'- '.repeat(200_000)}x`,
  'nested dashes 1.8 MB': `${'- '.repeat(900_000)}x`,
  'nested bullets': `${'* * '.repeat(400_000)}x`,
  'nested ordered': `${'1. '.repeat(600_000)}x`,
  'nested quotes': `${'> '.repeat(900_000)}x`,
  'indented nesting': Array.from({ length: 1_400 }, (_, i) => `${'  '.repeat(i)}- x`).join('\n'),
  'fence inside list item': `- x\n  \`\`\`\n- a\n${'  b\n'.repeat(80_000)}`,
  'many 3k-line items': `- a\n${'  b\n'.repeat(2_999)}`.repeat(40),
  // Third review: bypasses of a pre-scan that tried to follow fences, plus
  // list items inside block quotes and ">" runs without spaces.
  'fence opened in html': `- a\n<pre>\n\`\`\`\n</pre>\n- b\n${'  c\n'.repeat(80_000)}`,
  'fence in a definition title': `[x]: /u "\n\`\`\`\n"\n- a\n${'  b\n'.repeat(80_000)}`,
  'list item in a quote': `> - a\n${'>   b\n'.repeat(80_000)}`,
  'lazy lines in a quoted item': `> - a\n${'  b\n'.repeat(80_000)}`,
  'unspaced quote markers': `${'>'.repeat(1_900_000)}x`,
  'long lines in one item': `- a\n${`  ${'b'.repeat(190)}\n`.repeat(10_000)}`,
  'deep prefix on every line': `${'- '.repeat(19)}x\n`.repeat(40_000),
  // Fourth review: lines the scan ended an item on but marked keeps in it.
  'lazy html-like lines': `- a\n${'<x\n'.repeat(60_000)}`,
  'lazy bare angle brackets': `- a\n${'<\n'.repeat(60_000)}`,
  'lazy text after <': `- a\n${'<3 b\n'.repeat(60_000)}`,
  'quoted headings in a plain list': `- a\n${'> # h\n'.repeat(60_000)}`,
  'many empty items': '-\n'.repeat(900_000),
  'tab staircase': Array.from({ length: 350 }, (_, i) => `${'\t'.repeat(i)}- x`).join('\n'),
  // Fifth review.
  'duplicate headings': '# b\n'.repeat(40_000),
  'inline code lines in an item': `- a\n${'```b```\n'.repeat(20_000)}`,
  'lone carriage returns': `- a\r${'  b\r'.repeat(60_000)}`,
  'many 1200-line items': `- a\n${'  b\n'.repeat(1_199)}`.repeat(170),
  // Sixth review: marked's block quote tokenizer is quadratic too, which is
  // why parsing is now bounded by a deadline instead of a pre-scan.
  'quoted headings then text': '> # h\na\n'.repeat(20_000),
  'quoted breaks then text': '> ---\na\n'.repeat(20_000),
  'quoted html then text': '> <div>\na\n'.repeat(20_000),
  'quoted fences then text': '> ```\n> ```\na\n'.repeat(20_000),
  'quoted tables then text': '> |a|\n> |-|\na\n'.repeat(20_000),
  'nested quoted headings': '> > # h\n> a\n'.repeat(20_000),
  'tabbed items with fences': '-\ta\n\t~~~\n   `a\n'.repeat(20_000),
  // Seventh review: table rows are padded to the header width in one call.
  'wide table, short rows': `${'|a'.repeat(5_000)}|\n${'|-'.repeat(5_000)}|\n${'|x|\n'.repeat(2_000)}`,
  'many wide tables':
    `${'|a'.repeat(200)}|\n${'|-'.repeat(200)}|\n${'|x|\n'.repeat(2_000)}\n`.repeat(100),
  'wide table past a tab line': `${'|a'.repeat(5_000)}|\n${'|-'.repeat(5_000)}|\n\t\n${'|x|\n'.repeat(2_000)}`,
  // Whole-repo review: one paragraph under MAX_INLINE, quadratic in emStrong
  // (about 4 s each before emStrong and del checked the inline deadline).
  'unclosed emphasis in one paragraph': `${'*a **b '.repeat(2_855)}c** d*`,
  'emphasis openers in one paragraph': `${'*a '.repeat(6_000)}b*`,
  // Review of that fix: one delimiter run with a possible closer.
  'underscore run': `${'_'.repeat(19_900)}!_`,
  'asterisk run': `${'*'.repeat(19_900)}a*`,
  'strong run': `${'**'.repeat(9_950)}a*b `,
  'near-limit plain text': 'word '.repeat(Math.floor((MAX_BYTES - 10) / 5)),
};

for (const [name, md] of Object.entries(HOSTILE)) {
  test(`hostile input finishes in under 2 s: ${name}`, () => {
    const { ms } = timed(() => {
      try {
        renderText(md);
      } catch (error) {
        // A thrown error is acceptable: content.js keeps the raw view.
        assert.ok(error instanceof Error);
      }
    });
    assert.ok(ms < 2000, `${name} took ${Math.round(ms)} ms`);
  });
}

test('nesting deep enough to overflow the stack is a limit, not an error', () => {
  for (const md of [`${'> '.repeat(3_000)}a`, `${'1. '.repeat(3_000)}a`]) {
    assert.deepEqual(parse(md), { tooLarge: true });
  }
});

test('ordinary documents are not mistaken for hostile ones', async () => {
  const { readFile } = await import('node:fs/promises');
  const docs = [
    await readFile(new URL('../fixtures/gfm.md', import.meta.url), 'utf8'),
    Array.from({ length: 18 }, (_, i) => `${'  '.repeat(i)}- level ${i}`).join('\n'),
    '- item\n'.repeat(50_000),
    `- item\n\n  \`\`\`js\n${'          deeply.indented(code);\n'.repeat(500)}  \`\`\`\n`,
    `\`\`\`\n${'- '.repeat(500)}\n\`\`\`\n`,
    `${' '.repeat(80)}indented text\n`.repeat(1_000),
    // False refusals found by review.
    `${'- '.repeat(30)}\n${'* '.repeat(30)}\n`,
    `${' '.repeat(44)}- name: x\n`.repeat(200),
    `- item\n## Changelog\n${'Some line of changelog text here.\n'.repeat(8_000)}`,
    `- a\n${'  b\n'.repeat(5_000)}`,
    `> [!NOTE]\n> - remember this\n\n${'A paragraph of ordinary prose for the reader.\n\n'.repeat(3_000)}`,
    `| a | b | c |\n|---|:-:|--:|\n${'| 1 | 2 | 3 |\n'.repeat(20_000)}`,
    Array.from({ length: 4_000 }, (_, i) => `${'  '.repeat(i % 8)}- item ${i}`).join('\n'),
    `| a | b | c | d |\n|---|---|---|---|\n${'| 1 | 2 | 3 | 4 |\n'.repeat(20)}\n`.repeat(4_000),
    `> - quoted\n\n# Heading\n\n${'More prose follows here.\n\n'.repeat(1_500)}`,
  ];
  for (const doc of docs) assert.ok(!parse(doc).tooLarge, doc.slice(0, 40));
});

// Random block shapes, each repeated to about 15k lines (the method that
// found marked's block quote quadratic). Seeded, so failures reproduce.
test('random repeated block shapes finish in under 2 s', () => {
  let seed = 7;
  const random = () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return seed / 2_147_483_648;
  };
  const pick = (list) => list[Math.floor(random() * list.length)];
  const prefixes = ['', '  ', '    ', '\t', '> ', '>', '>\t', '> > ', '- ', '1. ', '> - ', '-\t'];
  const bodies = [
    'a',
    '- a',
    '1. c',
    '# h',
    '---',
    '```',
    '~~~',
    '```b```',
    '<div>',
    '<x',
    '|a|b|',
    '|-|-|',
    '',
    '*a',
    '[a](',
    '`a',
    '=====',
  ];
  const line = () => pick(prefixes) + pick(bodies);
  for (let i = 0; i < 40; i++) {
    const unit = `${Array.from({ length: 1 + Math.floor(random() * 3) }, line).join('\n')}\n`;
    const md = unit.repeat(Math.floor(15_000 / (unit.split('\n').length - 1)));
    const { ms } = timed(() => renderText(md));
    assert.ok(ms < 2000, `${JSON.stringify(unit)} took ${Math.round(ms)} ms`);
  }
});
