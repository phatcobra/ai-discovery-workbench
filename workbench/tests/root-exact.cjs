"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {inspect} = require("../root-exact.js");

test("exact checks expose cancellation and independently verify the other answer", () => {
  const a = "-1663750000 10 10 -1663750001 26 -1663750001 -1 -1663750001 -1 26";
  const result = inspect(a, "7999.418311588737");
  const {solution, claim} = result;
  assert.equal(claim.fraction, "4397726724518037/549755813888");
  assert.equal(claim.residual, "-6.5408859e+20");
  assert.equal(claim.pass, false);
  assert.equal(solution.fraction, "-57019370230339733/72057594037927936");
  assert.equal(solution.residual, "+5.4280477e-9");
  assert.equal(solution.pass, true);
  assert.deepEqual(inspect(a, solution.fraction).claim, solution);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
});

test("ordinary square root and independent claim", () => {
  const {solution, claim} = inspect("−2, 0, 1", "1.4");
  assert.equal(claim.fraction, "3152519739159347/2251799813685248");
  assert.equal(claim.pass, false);
  assert.ok(solution.pass && Math.abs(solution.approx ** 2 - 2) < 1e-8);
  assert.equal(inspect("-2 0 1", "1.41421356237").claim.pass, true);
  assert.equal(inspect("-2 0 1", "-1.41421356237").claim.pass, true);
  assert.equal(inspect("-2 0 1").claim, null);
});

test("the absolute boundary is inclusive for exact fractions and checked before display rounding", () => {
  for (const sign of ["", "-"]) {
    const f = inspect("0 1", sign + "1/10000").claim;
    const x = inspect("0 1", sign + "0.0001").claim;
    assert.equal(f.pass, true);
    assert.equal(x.pass, false);
    assert.equal(x.residual, f.residual);
  }
  assert.equal(inspect("0 1", "1/−10000").claim.fraction, "-1/10000");
});

test("missing bracket is inconclusive even when a supplied point passes", () => {
  const repeated = inspect("9 -6 1", "3");
  assert.equal(repeated.solution, null);
  assert.equal(repeated.claim.pass, true);
  assert.equal(inspect("1 0 1").solution, null);
  assert.equal(inspect("12 0").solution, null);
  assert.equal(inspect("0 0").solution.fraction, "0/1");
  assert.equal(inspect("2 1 0").solution.fraction, "-2/1");
  assert.equal(inspect("-1 4096").solution.fraction, "1/4096");
});

test("decimal extremes retain their binary values without display infinities", () => {
  const tiny = inspect("0 1", "5e-324").claim;
  assert.equal(tiny.fraction, "1/" + (1n << 1074n));
  assert.equal(tiny.approx, Number.MIN_VALUE);
  assert.equal(tiny.residual, "+4.9406565e-324");
  const large = inspect("0 0 1", String(Number.MAX_VALUE)).claim;
  assert.equal(large.pass, false);
  assert.equal(large.approx, Number.MAX_VALUE);
  assert.match(large.residual, /e\+616$/);
});

test("input bounds, malformed data and code strings fail closed", () => {
  for (const c of ["", "1,,2", "3,", "0, 1.4", "1,  ,2", "3^2", "1 ".repeat(33),
    "1".repeat(19), " ".repeat(1025), null, ["3"]]) assert.throws(() => inspect(c));
  for (const p of ["Infinity", "1e999", "1e-999", "1/0", "0x1", "alert(2)",
    "9".repeat(201) + "/1", " ".repeat(513), 1, null]) assert.throws(() => inspect("1 1", p));
  assert.equal(inspect("0 ".repeat(31) + "1", "0").claim.pass, true);
});
