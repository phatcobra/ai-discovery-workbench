// Local, bounded, exact polynomial checks. Coefficients are constant first.
;(() => {
  "use strict";
  const abs = n => n < 0n ? -n : n;

  function reduced(p, q) {
    if (q === 0n) throw Error("Use a nonzero denominator.");
    let a = abs(p), b = abs(q);
    while (b) [a, b] = [b, a % b];
    if (q < 0n) a = -a;
    return [p / a, q / a];
  }

  // Decode the stored number, including subnormals, without reprinting it.
  function binary64(x) {
    const bits = new DataView(new ArrayBuffer(8));
    bits.setFloat64(0, x);
    const hi = bits.getUint32(0), exp = hi >>> 20 & 2047;
    const shift = (exp || 1) - 1075;
    const significand = (BigInt((hi & 0xfffff) + (exp ? 0x100000 : 0)) << 32n)
      + BigInt(bits.getUint32(4));
    const signed = x < 0 ? -significand : significand;
    return reduced(signed << BigInt(Math.max(0, shift)), 1n << BigInt(Math.max(0, -shift)));
  }

  function parsePoint(text) {
    const f = /^([+-]?\d{1,200})\s*\/\s*([+-]?\d{1,200})$/.exec(text);
    if (f) return reduced(BigInt(f[1]), BigInt(f[2]));
    const x = Number(text);
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(text) ||
        !Number.isFinite(x) || (x === 0 && /[1-9]/.test(text.split(/[eE]/)[0]))) {
      throw Error("Use a finite decimal or a fraction with up to 200 digits per integer.");
    }
    return [...binary64(x), x];
  }

  function parseCoefficients(text) {
    if (typeof text !== "string" || text.length > 1024) throw Error("Use up to 1,024 characters for coefficients.");
    const tokens = text.trim().replace(/−/g, "-").split(/\s*,\s*|\s+/);
    if (tokens.length > 32 || tokens.some(s => !/^[+-]?\d{1,18}$/.test(s))) {
      throw Error("Enter 1 to 32 integers of up to 18 digits each. Separate them with spaces or commas.");
    }
    const a = tokens.map(s => BigInt(s));
    while (a.length > 1 && !a[a.length - 1]) a.pop();
    return a;
  }

  // Exact signed Horner numerator, with positive denominator q^degree.
  function evaluate(a, p, q) {
    let top = a[a.length - 1], bottom = 1n;
    for (let i = a.length - 2; i >= 0; i--) {
      bottom *= q;
      top = top * p + a[i] * bottom;
    }
    return [top, bottom];
  }

  function find(a) {
    if (!a[0]) return [0n, 1n];
    if (a.length === 1) return null;
    const max = a.slice(0, -1).reduce((m, c) => abs(c) > m ? abs(c) : m, 0n);
    const bound = (1n + max / abs(a[a.length - 1])).toString(2).length;
    for (let k = -12; k <= bound; k++) {
      const step = 1n << BigInt(Math.max(0, k));
      const unit = 1n << BigInt(Math.max(0, -k));
      for (const end of [step, -step]) {
        const [atEnd] = evaluate(a, end, unit);
        if (!atEnd) return [end, unit];
        if ((atEnd < 0n) === (a[0] < 0n)) continue;
        // Both endpoints share a denominator. Left is the side containing zero.
        let left = 0n, right = end, q = unit;
        for (let j = 0; j < 512; j++) {
          const p = left + right;
          q *= 2n;
          const [n, d] = evaluate(a, p, q);
          if (abs(n) * 100000000n <= d) return reduced(p, q);
          if ((n < 0n) === (a[0] < 0n)) {
            left = p;
            right *= 2n;
          } else {
            left *= 2n;
            right = p;
          }
        }
        return null;
      }
    }
    // An even-multiplicity root can evade every probe.
    return null;
  }

  function scientific(n, d) {
    if (!n) return "0e+0";
    const ratio = s => s.toString().length;
    let exp = ratio(abs(n)) - ratio(d);
    let a = abs(n) * 10n ** BigInt(Math.max(0, -exp));
    const b = d * 10n ** BigInt(Math.max(0, exp));
    if (a < b) { a *= 10n; exp--; }
    let digits = (a * 10000000n + b / 2n) / b;
    if (digits === 100000000n) { digits /= 10n; exp++; }
    const s = String(digits);
    return (n < 0n ? "-" : "+") + s[0] + "." + s.slice(1) + "e" + (exp >= 0 ? "+" : "") + exp;
  }

  function report(a, at) {
    if (!at) return null;
    const [p, q, stored] = at;
    // Independent power sum for certification. Do not certify the rounded display.
    const degree = a.length - 1, d = q ** BigInt(degree);
    const n = a.reduce((s, c, i) => s + c * p ** BigInt(i) * q ** BigInt(degree - i), 0n);
    return {
      fraction: String(p) + "/" + q,
      approx: stored ?? (Number(p) / Number(q)),
      residual: scientific(n, d),
      pass: abs(n) * 10000n <= d
    };
  }

  function inspect(coefficients, point = "") {
    const a = parseCoefficients(coefficients);
    if (typeof point !== "string" || point.length > 512) throw Error("Use up to 512 characters for the answer.");
    point = point.trim().replace(/−/g, "-");
    const claim = point ? report(a, parsePoint(point)) : null;
    return {solution: report(a, find(a)), claim};
  }

  if (typeof module === "object" && module.exports) module.exports = {inspect};
  else window.RootExact = {inspect};
})();
