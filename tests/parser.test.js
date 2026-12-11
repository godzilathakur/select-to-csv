import test from 'node:test';
import assert from 'node:assert/strict';
import { inferVisualRows, parseSelection, rowsToCsv } from '../extension/parser.js';

test('parses a visually aligned two-column usage list', () => {
  const result = parseSelection(`Repository                         Gross amount\nMagritte Technologies - Products/bolday-site  $106.50\nMagritte Technologies - Products/bolday-monorepo  $86.15\nWishingTunes/app                   $0.13\nAll other usage                    $15.56`);
  assert.deepEqual(result.rows, [
    ['Repository', 'Gross amount'],
    ['Magritte Technologies - Products/bolday-site', '$106.50'],
    ['Magritte Technologies - Products/bolday-monorepo', '$86.15'],
    ['WishingTunes/app', '$0.13'],
    ['All other usage', '$15.56']
  ]);
  assert.equal(result.confidence, 'high');
});

test('splits repeated trailing currency values from dashboard row labels', () => {
  const result = parseSelection('Repository\nMagritte Technologies - Products/bolday-site $106.50\nWishingTunes/app $0.13\nAll other usage $15.56');
  assert.deepEqual(result.rows, [
    ['Repository', 'Amount'],
    ['Magritte Technologies - Products/bolday-site', '$106.50'],
    ['WishingTunes/app', '$0.13'],
    ['All other usage', '$15.56']
  ]);
  assert.equal(result.confidence, 'medium');
});

test('drops dashboard card labels before an explicit repository and amount header', () => {
  const result = parseSelection(`Usage by repository\nTop five repositories this month\nRepository Gross amount\nMagritte Technologies - Products/bolday-site $106.50\nMagritte Technologies - Products/bolday-monorepo $86.15\nWishingTunes/app $0.13\nMagritte Technologies - Products/get-uttam $0.11\nMagritte Technologies - Products/bolday-tools $0.09\nAll other usage $15.56`);
  assert.deepEqual(result.rows, [
    ['Repository', 'Gross amount'],
    ['Magritte Technologies - Products/bolday-site', '$106.50'],
    ['Magritte Technologies - Products/bolday-monorepo', '$86.15'],
    ['WishingTunes/app', '$0.13'],
    ['Magritte Technologies - Products/get-uttam', '$0.11'],
    ['Magritte Technologies - Products/bolday-tools', '$0.09'],
    ['All other usage', '$15.56']
  ]);
});

test('prefers a recognized dashboard header over alignment spacing in the whole card', () => {
  const result = parseSelection(`Usage by repository\nTop five repositories this month\nRepository                         Gross amount\nMagritte Technologies - Products/bolday-site  $106.50\nWishingTunes/app                   $0.13\nAll other usage                    $15.56`);
  assert.deepEqual(result.rows, [
    ['Repository', 'Gross amount'],
    ['Magritte Technologies - Products/bolday-site', '$106.50'],
    ['WishingTunes/app', '$0.13'],
    ['All other usage', '$15.56']
  ]);
});

test('parses tabs and normalizes uneven rows to the widest row', () => {
  const result = parseSelection('Name\tAmount\nAlpha\t2\nBeta\t3\textra');
  assert.deepEqual(result.rows, [['Name', 'Amount', ''], ['Alpha', '2', ''], ['Beta', '3', 'extra']]);
});

test('keeps ambiguous one-column text in one column and explains it', () => {
  const result = parseSelection('First line\nSecond line');
  assert.deepEqual(result.rows, [['First line'], ['Second line']]);
  assert.equal(result.confidence, 'low');
  assert.match(result.message, /one column/i);
});

test('returns an empty result for whitespace-only selections', () => {
  assert.deepEqual(parseSelection(' \n\t '), { rows: [], confidence: 'low', message: 'Select some text first.' });
});

test('quotes CSV fields containing commas, quotes, or newlines', () => {
  assert.equal(rowsToCsv([['Repository', 'Amount'], ['A, "B"', '$1.00'], ['two\nlines', '0']]),
    'Repository,Amount\r\n"A, ""B""",$1.00\r\n"two\nlines",0');
});

test('infers columns from repeated visual x positions even when text has no separators', () => {
  const rows = inferVisualRows([
    { text: 'Repository', left: 32, right: 110, top: 100, bottom: 118 },
    { text: 'Gross', left: 520, right: 560, top: 100, bottom: 118 },
    { text: 'amount', left: 563, right: 610, top: 100, bottom: 118 },
    { text: 'Magritte Technologies - Products/bolday-site', left: 58, right: 444, top: 145, bottom: 163 },
    { text: '$106.50', left: 576, right: 648, top: 145, bottom: 163 },
    { text: 'WishingTunes/app', left: 58, right: 205, top: 190, bottom: 208 },
    { text: '$0.13', left: 600, right: 648, top: 190, bottom: 208 }
  ]);
  assert.deepEqual(rows, [
    ['Repository', 'Gross amount'],
    ['Magritte Technologies - Products/bolday-site', '$106.50'],
    ['WishingTunes/app', '$0.13']
  ]);
});
