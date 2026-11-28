import test from 'node:test';
import assert from 'node:assert/strict';
import { monthlyPayment, schedule, evaluate, rateFor, Application } from '../src/loan.js';

const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} !~ ${b}`);
const good = { applicant: 'ana', creditScore: 720, amount: 10_000, months: 36, annualIncome: 80_000, monthlyDebt: 500 };

test('payment matches a known amortization figure', () => {
  near(monthlyPayment(10_000, 0.06, 36), 304.22);
  near(monthlyPayment(1200, 0, 12), 100);
});

test('schedule pays the balance down to zero and sums correctly', () => {
  const rows = schedule(10_000, 0.06, 36);
  assert.equal(rows.length, 36);
  near(rows.at(-1).balance, 0, 1e-9);
  near(rows.reduce((s, r) => s + r.principal, 0), 10_000);
  assert.ok(rows[0].interest > rows[35].interest);
});

test('rate bands depend on credit score', () => {
  assert.equal(rateFor(800), 0.065);
  assert.equal(rateFor(700), 0.085);
  assert.equal(rateFor(579), null);
});

test('a solid application is eligible', () => {
  const r = evaluate(good);
  assert.equal(r.eligible, true);
  assert.equal(r.rate, 0.085);
  assert.ok(r.dti < 0.43);
});

test('each rule reports its own reason', () => {
  assert.match(evaluate({ ...good, creditScore: 500 }).reasons[0], /credit score/);
  assert.match(evaluate({ ...good, amount: 60_000 }).reasons.join(), /amount above/);
  assert.match(evaluate({ ...good, months: 120 }).reasons.join(), /term above/);
  assert.match(evaluate({ ...good, annualIncome: 20_000 }).reasons.join(), /debt-to-income/);
});

test('status machine allows the normal path and records history', () => {
  let t = 0;
  const app = new Application(good, () => `t${t++}`);
  app.move('under_review', 'officer1').move('approved', 'officer1', 'verified income').move('funded', 'ops');
  assert.equal(app.status, 'funded');
  assert.deepEqual(app.history.map((h) => h.to), ['submitted', 'under_review', 'approved', 'funded']);
  assert.equal(app.history[2].note, 'verified income');
});

test('illegal transitions are rejected', () => {
  const app = new Application(good);
  assert.throws(() => app.move('funded', 'ops'), /cannot move/);
  app.move('under_review', 'o').move('declined', 'o');
  assert.throws(() => app.move('approved', 'o'), /cannot move/);
});

test('approval is blocked when the rules fail', () => {
  const app = new Application({ ...good, creditScore: 500 });
  app.move('under_review', 'o');
  assert.throws(() => app.move('approved', 'o'), /rules not met/);
});

test('applicants cannot approve themselves but can withdraw', () => {
  const app = new Application(good);
  app.move('under_review', 'ana');
  assert.throws(() => app.move('approved', 'ana'), /own application/);
  app.move('withdrawn', 'ana');
  assert.equal(app.status, 'withdrawn');
});
