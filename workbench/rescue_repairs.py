"""Post-analysis alternatives. No names, preferred answers or reference data required."""
from fractions import Fraction
import re


def numerator(xs, p, q):
    """The polynomial at p/q, scaled by q**degree and evaluated in integers."""
    t, weight = 0, 1
    for c in reversed(xs):
        t = t*p + c*weight
        weight *= q
    return t


def certificate(xs, point):
    """Independent power sum on the exact value returned, including binary floats."""
    r = Fraction(point)
    p, q, degree = r.numerator, r.denominator, len(xs)-1
    v = sum(c * p**j * q**(degree-j) for j,c in enumerate(xs))
    return Fraction(v, q**degree)


def certified_zero(xs):
    """Use sign changes, refine by exact bisection, return a rational or None."""
    if not 1 <= len(xs) <= 64 or not all(type(v) is int and abs(v).bit_length() <= 128 for v in xs):
        raise ValueError("Expected 1 to 64 integer coefficients of at most 128 bits")
    if not xs[0]:
        return Fraction(0)
    if not any(xs[1:]):
        return None
    high = max(i for i,c in enumerate(xs) if c)
    coeff = xs[:high+1]
    bound = 1 + max(abs(x) for x in coeff[:-1]) // abs(coeff[-1])
    # The largest probe exceeds the Cauchy bound. Both directions have to
    # be checked even when the constant term is positive.
    for j in range(-12, bound.bit_length()+1):
        step = Fraction(2)**j
        for right in (step,-step):
            yr = numerator(coeff,right.numerator,right.denominator)
            if yr == 0:
                return right
            if (yr < 0) == (coeff[0] < 0):
                continue
            left = Fraction(0)
            for _ in range(512):
                mid = (left + right) / 2
                y = numerator(coeff,mid.numerator,mid.denominator)
                if abs(y)*10**8 <= mid.denominator**high:
                    return mid
                if (y < 0) == (coeff[0] < 0):
                    left = mid
                else:
                    right = mid
    # Even-degree polynomials with tangencies or two roots between probes
    # need not give a bracket. Absence of a certificate is not nonexistence.
    return None


def sentence_literal(text):
    """Compatibility interpretation. A lone I fails a required following space."""
    return len(re.findall(r"(?:^|[.!?])\s*I (?=[^.!?]*[^\s.!?])",text))


def nested_contiguous(text):
    """Two adjacent opens must precede two adjacent closes. No stack needed."""
    after = text.find("[[")
    return after >= 0 and text.find("]]",after+2) >= 0


def odd_including_booleans(items):
    """Compatibility interpretation where the boolean True contributes one."""
    return sum(n*n for n in items if isinstance(n,int) and n > 0 and n & 1)
