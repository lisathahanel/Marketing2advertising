import test from 'node:test';
import assert from 'node:assert/strict';
import { getMarketSessionsState, formatDurationHms } from './marketSessions';
import {
  calculateForexPosition,
  calculateLoan,
  calculateCompoundInterest,
  calculateBusinessMargin,
  calculateTransferFee,
  convertCurrencyValue,
} from './financeMath';
import {
  analyzeText,
  transformCase,
  evaluatePasswordStrength,
  calculateExactAge,
  calculateDateDuration,
  minifyCode,
} from './textAndCode';
import { encodeCode128B } from './code128';

test('formatDurationHms pads hours, minutes, seconds cleanly', () => {
  assert.equal(formatDurationHms(3661), '01:01:01');
  assert.equal(formatDurationHms(0), '00:00:00');
});

test('London-New York overlap is active at 14:30 UTC on a Wednesday', () => {
  // 2026-12-02 is a Wednesday
  const wednesday1430Utc = new Date(Date.UTC(2026, 11, 2, 14, 30, 0));
  const state = getMarketSessionsState(wednesday1430Utc, 'UTC');
  assert.equal(state.isWeekendClosed, false);
  assert.equal(state.overlap.isActive, true);
  assert.equal(state.overlap.countdownFormatted, '02:30:00');
  const london = state.sessions.find((s) => s.id === 'london');
  const ny = state.sessions.find((s) => s.id === 'new-york');
  const tokyo = state.sessions.find((s) => s.id === 'tokyo');
  assert.equal(london?.isOpen, true);
  assert.equal(ny?.isOpen, true);
  assert.equal(tokyo?.isOpen, false);
});

test('Weekend market closure pauses all sessions on Saturday', () => {
  // 2026-12-05 is a Saturday
  const sat1200Utc = new Date(Date.UTC(2026, 11, 5, 12, 0, 0));
  const state = getMarketSessionsState(sat1200Utc, 'UTC');
  assert.equal(state.isWeekendClosed, true);
  assert.equal(state.overlap.isActive, false);
  assert.ok(state.sessions.every((s) => !s.isOpen));
});

test('Forex position size calculates exact lots and R:R', () => {
  const res = calculateForexPosition({
    accountBalance: 10000,
    riskPercent: 1,
    stopLossPips: 25,
    takeProfitPips: 75,
    pipValuePerStandardLotUsd: 10,
  });
  assert.equal(res.riskAmount, 100);
  assert.equal(Number(res.standardLots.toFixed(2)), 0.4);
  assert.equal(Number(res.miniLots.toFixed(1)), 4.0);
  assert.equal(Number(res.microLots.toFixed(0)), 40);
  assert.equal(res.units, 40000);
  assert.equal(res.riskRewardRatio, 3);
  assert.equal(res.potentialProfit, 300);
});

test('Loan calculator computes accurate monthly amortization', () => {
  const res = calculateLoan(100000, 6, 360);
  assert.equal(Math.round(res.monthlyPayment), 600);
  assert.ok(res.totalInterest > 115000);
  assert.equal(res.yearlySchedule.length, 30);
  assert.equal(Math.round(res.yearlySchedule[29].endingBalance), 0);
});

test('Compound interest grows contributions accurately', () => {
  const res = calculateCompoundInterest(1000, 100, 10, 10, 12);
  assert.equal(res.totalContributions, 13000);
  assert.ok(res.finalBalance > 23000);
  assert.equal(res.yearlyPoints.length, 10);
});

test('Business margin and transfer fee calculations are exact', () => {
  const margin = calculateBusinessMargin(60, 100, 0, 18);
  assert.equal(margin.grossProfit, 40);
  assert.equal(margin.marginPercent, 40);
  assert.equal(margin.taxAmount, 18);
  assert.equal(margin.finalCustomerPrice, 118);

  const fee = calculateTransferFee(100000, 1.5, 500, 10, true);
  assert.equal(fee.feeAmount, 2000);
  assert.equal(fee.taxOnFee, 200);
  assert.equal(fee.totalCharge, 2200);
  assert.equal(fee.totalDeducted, 102200);
});

test('Two-way currency conversion converts accurately via USD pivot', () => {
  const ugx = convertCurrencyValue(100, 1, 1 / 3700);
  assert.equal(Math.round(ugx), 370000);
});

test('Text analysis & case transforms work accurately', () => {
  const stats = analyzeText('Hello world! How are you today?\n\nTesting second paragraph.');
  assert.equal(stats.words, 9);
  assert.equal(stats.sentences, 3);
  assert.equal(stats.paragraphs, 2);

  assert.equal(transformCase('the quick brown fox', 'title'), 'The Quick Brown Fox');
  assert.equal(transformCase('Hello World Case', 'snake'), 'hello_world_case');
  assert.equal(transformCase('hello world case', 'camel'), 'helloWorldCase');
});

test('Password entropy and strength grading', () => {
  const weak = evaluatePasswordStrength('1234');
  assert.equal(weak.label, 'Weak');
  const strong = evaluatePasswordStrength('G7$kP9!mQ2@xR5#vT8');
  assert.equal(strong.label, 'Very Strong');
  assert.ok(strong.entropyBits >= 90);
});

test('Exact age and business working days calculation', () => {
  const age = calculateExactAge('2000-01-15', new Date(2026, 11, 3));
  assert.ok(age !== null);
  assert.equal(age?.years, 26);
  assert.equal(age?.months, 10);

  // Mon 2026-11-30 to Mon 2026-12-07 = 7 calendar days, 5 working days, 2 weekend days
  const dur = calculateDateDuration('2026-11-30', '2026-12-07', 0);
  assert.equal(dur?.calendarDays, 7);
  assert.equal(dur?.workingDays, 5);
  assert.equal(dur?.weekendDays, 2);
});

test('HTML/CSS/JS minifiers compress without breaking string literals', () => {
  const css = minifyCode('body { color: #000; /* comment */ margin: 0px; }', 'css');
  assert.equal(css.minified, 'body{color:#000;margin:0px}');
  assert.ok(css.savingsPct > 10);

  const js = minifyCode('const msg = "hello  world"; // note\nreturn msg;', 'js');
  assert.ok(js.minified.includes('"hello  world"'));
  assert.ok(!js.minified.includes('note'));
});

test('Code128B encoder starts and stops with valid binary bar patterns', () => {
  const bits = encodeCode128B('SKU-2026');
  assert.ok(/^[01]+$/.test(bits));
  assert.ok(bits.startsWith('11010010000')); // Start B
  assert.ok(bits.endsWith('1100011101011')); // Stop
});
