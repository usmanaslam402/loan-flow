// Loan application workflow: amortization, an eligibility rules engine and a status machine with audit trail.

export function monthlyPayment(principal, annualRate, months) {
  if (!(principal > 0) || !(months > 0)) throw new Error('principal and months must be positive');
  const r = annualRate / 12;
  if (r === 0) return principal / months;
  return (principal * r) / (1 - Math.pow(1 + r, -months));
}

export function schedule(principal, annualRate, months) {
  const pay = monthlyPayment(principal, annualRate, months);
  const r = annualRate / 12;
  let balance = principal;
  const rows = [];
  for (let m = 1; m <= months; m++) {
    const interest = balance * r;
    const prin = m === months ? balance : pay - interest;
    balance = m === months ? 0 : balance - prin;
    rows.push({ month: m, payment: prin + interest, interest, principal: prin, balance });
  }
  return rows;
}

// Rate bands by credit score; amounts and terms are capped by simple policy limits.
export const POLICY = {
  minScore: 580,
  maxDti: 0.43,
  maxAmount: 50_000,
  maxMonths: 84,
  bands: [[760, 0.065], [700, 0.085], [640, 0.115], [580, 0.16]],
};

export function rateFor(score) {
  const band = POLICY.bands.find(([min]) => score >= min);
  return band ? band[1] : null;
}

export function evaluate(app, policy = POLICY) {
  const reasons = [];
  if (app.creditScore < policy.minScore) reasons.push(`credit score below ${policy.minScore}`);
  if (app.amount > policy.maxAmount) reasons.push(`amount above ${policy.maxAmount}`);
  if (app.months > policy.maxMonths) reasons.push(`term above ${policy.maxMonths} months`);
  const rate = rateFor(app.creditScore);
  let dti = null;
  if (rate !== null && app.amount > 0 && app.months > 0) {
    const pay = monthlyPayment(app.amount, rate, app.months);
    dti = (app.monthlyDebt + pay) / (app.annualIncome / 12);
    if (dti > policy.maxDti) reasons.push(`debt-to-income ${(dti * 100).toFixed(1)}% exceeds ${policy.maxDti * 100}%`);
  }
  return { eligible: reasons.length === 0, rate, dti, reasons };
}

const TRANSITIONS = {
  submitted: ['under_review', 'withdrawn'],
  under_review: ['approved', 'declined', 'withdrawn'],
  approved: ['funded', 'withdrawn'],
  declined: [],
  funded: [],
  withdrawn: [],
};

export class Application {
  constructor(data, clock = () => new Date().toISOString()) {
    this.data = data;
    this.clock = clock;
    this.status = 'submitted';
    this.history = [{ at: clock(), from: null, to: 'submitted', by: data.applicant, note: '' }];
  }

  move(to, by, note = '') {
    if (!TRANSITIONS[this.status].includes(to)) {
      throw new Error(`cannot move from ${this.status} to ${to}`);
    }
    if (to === 'approved') {
      const ev = evaluate(this.data);
      if (!ev.eligible) throw new Error(`rules not met: ${ev.reasons.join('; ')}`);
    }
    if ((to === 'approved' || to === 'declined') && by === this.data.applicant) {
      throw new Error('applicants cannot decide their own application');
    }
    this.history.push({ at: this.clock(), from: this.status, to, by, note });
    this.status = to;
    return this;
  }
}
