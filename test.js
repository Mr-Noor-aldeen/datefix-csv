/* Run with: node test.js */
const assert = require('assert');
const D = require('./core.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (err) {
    console.error('FAIL ' + name);
    console.error('     ' + err.message);
    process.exitCode = 1;
  }
}

test('reads an ISO date as it stands', () => {
  assert.strictEqual(D.parseValue('2026-02-28', 'dmy').iso, '2026-02-28');
});

test('keeps the date part of an ISO timestamp', () => {
  assert.strictEqual(D.parseValue('2026-02-28T14:05:00Z', 'dmy').iso, '2026-02-28');
});

test('reads 12/03/2026 day first', () => {
  const out = D.parseValue('12/03/2026', 'dmy');
  assert.strictEqual(out.iso, '2026-03-12');
  assert.strictEqual(out.status, 'ambiguous');
});

test('reads 12/03/2026 month first', () => {
  assert.strictEqual(D.parseValue('12/03/2026', 'mdy').iso, '2026-12-03');
});

test('31/01/2026 can only be day first', () => {
  const out = D.parseValue('31/01/2026', 'dmy');
  assert.strictEqual(out.iso, '2026-01-31');
  assert.strictEqual(out.status, 'ok');
});

test('31/01/2026 still lands on 31 January when month first is chosen', () => {
  const out = D.parseValue('31/01/2026', 'mdy');
  assert.strictEqual(out.iso, '2026-01-31');
  assert.strictEqual(out.status, 'ok');
});

test('reads dots as separators', () => {
  assert.strictEqual(D.parseValue('12.03.2026', 'dmy').iso, '2026-03-12');
});

test('reads a dash separated date', () => {
  assert.strictEqual(D.parseValue('05-01-2026', 'dmy').iso, '2026-01-05');
});

test('reads a two digit year', () => {
  assert.strictEqual(D.parseValue('05/01/26', 'dmy').iso, '2026-01-05');
});

test('reads a month written out after the day', () => {
  assert.strictEqual(D.parseValue('3 Mar 2026', 'dmy').iso, '2026-03-03');
});

test('reads a month written out before the day', () => {
  assert.strictEqual(D.parseValue('Mar 3, 2026', 'dmy').iso, '2026-03-03');
});

test('reads September however it is shortened', () => {
  assert.strictEqual(D.parseValue('1 Sept 2026', 'dmy').iso, '2026-09-01');
});

test('turns a spreadsheet serial number into a date', () => {
  assert.strictEqual(D.parseValue('45363', 'dmy').iso, '2024-03-12');
});

test('turns the first of January 2024 out of its serial number', () => {
  assert.strictEqual(D.serialToISO(45292), '2024-01-01');
});

test('reads unix seconds', () => {
  assert.strictEqual(D.parseValue('1767225600', 'dmy').iso, '2026-01-01');
});

test('accepts 29 February in a leap year', () => {
  assert.strictEqual(D.parseValue('29/02/2024', 'dmy').iso, '2024-02-29');
});

test('rejects 29 February in a normal year', () => {
  assert.strictEqual(D.parseValue('29/02/2025', 'dmy').status, 'failed');
});

test('rejects a month of 13', () => {
  assert.strictEqual(D.parseValue('13/13/2026', 'dmy').status, 'failed');
});

test('rejects words', () => {
  assert.strictEqual(D.parseValue('not sure', 'dmy').status, 'failed');
});

test('reports an empty cell as empty, not as a failure', () => {
  assert.strictEqual(D.parseValue('   ', 'dmy').status, 'empty');
});

test('counts each outcome across a column', () => {
  const values = ['12/03/2026', '2026-02-28', 'not sure', ''];
  const out = D.analyseColumn(values, 'dmy');
  assert.strictEqual(out.counts.ambiguous, 1);
  assert.strictEqual(out.counts.ok, 1);
  assert.strictEqual(out.counts.failed, 1);
  assert.strictEqual(out.counts.empty, 1);
});

test('picks the date column out of a table', () => {
  const rows = [
    ['id', 'contact', 'signed_on', 'amount'],
    ['1', 'Ana Ruiz', '12/03/2026', '1200'],
    ['2', 'Ben Carter', '03/12/2026', '980']
  ];
  assert.strictEqual(D.guessColumn(rows), 2);
});

test('builds a table with the date column replaced and the original kept', () => {
  const rows = [
    ['id', 'signed_on'],
    ['1', '12/03/2026'],
    ['2', 'not sure']
  ];
  const out = D.buildOutput(rows, 1, 'dmy');
  assert.deepStrictEqual(out[0], ['id', 'signed_on (ISO)', 'datefix status', 'datefix original']);
  assert.deepStrictEqual(out[1], ['1', '2026-03-12', 'assumed day first', '12/03/2026']);
  assert.deepStrictEqual(out[2], ['2', '', 'failed', 'not sure']);
});

test('leaves the other columns untouched', () => {
  const rows = [['amount', 'when'], ['1240.50', '3 Mar 2026']];
  const out = D.buildOutput(rows, 1, 'dmy');
  assert.strictEqual(out[1][0], '1240.50');
  assert.strictEqual(out[1][1], '2026-03-03');
});

test('counts the days in February correctly', () => {
  assert.strictEqual(D.daysInMonth(2024, 2), 29);
  assert.strictEqual(D.daysInMonth(2025, 2), 28);
  assert.strictEqual(D.daysInMonth(2026, 1), 31);
});

test('parses a quoted field with a comma inside', () => {
  const out = D.parseCSV('a,b\n"one, two",3');
  assert.deepStrictEqual(out.rows[1], ['one, two', '3']);
});

test('writes a byte order mark so Excel keeps the accents', () => {
  const text = D.buildCSV([['name'], ['Zoë']]);
  assert.ok(text.startsWith('\uFEFF'));
});

test('quotes a value that contains the delimiter when writing', () => {
  const text = D.buildCSV([['a'], ['one, two']]);
  assert.ok(text.includes('"one, two"'));
});

test('round trips a table through the writer and the reader', () => {
  const rows = [['id', 'when'], ['1', '2026-03-12'], ['2', '']];
  const back = D.parseCSV(D.buildCSV(rows)).rows;
  assert.deepStrictEqual(back, rows);
});

test('reads a Levantine month name with a day first', () => {
  assert.strictEqual(D.parseValue('\u0662\u0665 \u0643\u0627\u0646\u0648\u0646 \u0627\u0644\u0623\u0648\u0644 \u0662\u0660\u0662\u0666').iso, '2026-12-25');
});

test('reads the transliterated Arabic months', () => {
  assert.strictEqual(D.parseValue('25 \u064A\u0646\u0627\u064A\u0631 2026').iso, '2026-01-25');
  assert.strictEqual(D.parseValue('25 \u0623\u064A\u0644\u0648\u0644 2026').iso, '2026-09-25');
});

test('reads a month name written first in Arabic', () => {
  assert.strictEqual(D.parseValue('\u062A\u0634\u0631\u064A\u0646 \u0627\u0644\u062B\u0627\u0646\u064A 25 2026').iso, '2026-11-25');
});

test('still reads a month name in English', () => {
  assert.strictEqual(D.parseValue('25 December 2026').iso, '2026-12-25');
});

test('reads a date written in Arabic-Indic digits', () => {
  assert.strictEqual(D.parseValue('\u0662\u0660\u0662\u0666-\u0661\u0662-\u0662\u0664', 'dmy').iso, '2026-12-24');
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = D.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = D.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

console.log('\n' + passed + ' checks passed');
