# loan-flow

The core logic of a digital lending process: working out what a loan costs, deciding whether an application qualifies, and moving it through review with a record of who did what.

## Parts

`monthlyPayment` and `schedule` produce the standard fixed-rate amortization figures, including a month-by-month split of interest and principal that ends at exactly zero.

`evaluate` applies the lending policy to an application and returns the interest rate it would get, its debt-to-income ratio, and a plain-language reason for every rule it fails. The default policy needs a credit score of at least 580, a debt-to-income ratio of 43% or less, an amount up to 50,000 and a term up to 84 months. Rates step down as credit scores rise. All of it sits in the `POLICY` object, so changing a threshold is a one-line edit.

`Application` is a status machine: submitted, under review, then approved or declined, then funded, with withdrawal possible along the way. It refuses illegal jumps, refuses to approve an application that fails the rules, and doesn't let applicants decide their own application. Every move is written to a history with the time, the person and an optional note.

The numbers and thresholds are examples, not lending advice. Real lending is regulated and the rules vary by country.

## Tests

```
npm test
```

Node 20 or later, no dependencies.

## License

MIT
