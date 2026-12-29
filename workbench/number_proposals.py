"""Independent pairs of numerical solutions, with positional input arguments."""


# Expand a symmetric interval until it brackets a root, then bisect it.
def root_bisection(xs):
    def value(x):
        result = 0
        for coefficient in reversed(xs):
            result = result * x + coefficient
        return result

    if xs[0] == 0:
        return 0.0
    radius = 1
    while True:
        left, right = -radius, radius
        a, b = value(left), value(right)
        if a == 0:
            return float(left)
        if b == 0:
            return float(right)
        if (a < 0) != (b < 0):
            break
        radius *= 2
    best, error = (left, abs(a)) if abs(a) < abs(b) else (right, abs(b))
    for _ in range(256):
        mid = (left + right) / 2
        if mid == left or mid == right:
            break
        y = value(mid)
        if abs(y) < error:
            best, error = mid, abs(y)
        if error < 1e-9:
            break
        if (y < 0) == (a < 0):
            left = mid
        else:
            right = mid
    return float(best)


# Apply safeguarded Newton steps in a Cauchy root bound using decimal arithmetic.
def root_newton(xs):
    from decimal import Decimal, localcontext

    with localcontext() as context:
        context.prec = 60
        bound = 1 + Decimal(max(map(abs, xs[:-1]))) / abs(xs[-1])
        lo, hi = -bound, bound
        x = Decimal(0)
        best, error = x, Decimal("Infinity")
        for _ in range(384):
            y, slope = Decimal(xs[-1]), Decimal(0)
            for c in reversed(xs[:-1]):
                slope = slope * x + y
                y = y * x + c
            if abs(y) < error:
                best, error = x, abs(y)
            if error < Decimal("1e-20"):
                break
            if (y > 0) == (xs[-1] > 0):
                hi = x
            else:
                lo = x
            candidate = x - y / slope if slope else x
            # A periodic midpoint guarantees progress even during a Newton cycle.
            if not lo < candidate < hi or _ % 4 == 3:
                candidate = (hi + lo) / 2
            if candidate == x:
                break
            x = candidate
        return float(best)


# Visit multiples directly, skipping multiples of 13 already counted under 11.
def sevens_multiples(n):
    count = sum(str(i).count("7") for i in range(11, n, 11))
    return count + sum(str(i).count("7") for i in range(13, n, 13) if i % 11)


# Count bounded decimal prefixes by remainder, then use inclusion-exclusion.
def sevens_prefixes(n):
    def count(modulus):
        states = {(0, True): (1, 0)}
        for ch in str(n - 1):
            limit = int(ch)
            next_states = {}
            for (remainder, tight), (ways, sevens) in states.items():
                for digit in range((limit if tight else 9) + 1):
                    key = ((10 * remainder + digit) % modulus, tight and digit == limit)
                    paths, hits = next_states.get(key, (0, 0))
                    hits += sevens + (ways if digit == 7 else 0)
                    next_states[key] = paths + ways, hits
            states = next_states
        return sum(hits for (rem, _), (_, hits) in states.items() if rem == 0)

    return count(11) + count(13) - count(143)


# Generate Fibonacci numbers successively and test with deterministic 64-bit Miller-Rabin.
def fibonacci_miller_rabin(n):
    def prime(v):
        if v < 4:
            return v >= 2
        if v % 2 == 0:
            return False
        odd, shift = v - 1, 0
        while odd % 2 == 0:
            odd //= 2
            shift += 1
        for base in (2, 325, 9375, 28178, 450775, 9780504, 1795265022):
            if base % v == 0:
                continue
            residue = pow(base, odd, v)
            if residue in (1, v - 1):
                continue
            for _ in range(shift - 1):
                residue = residue * residue % v
                if residue == v - 1:
                    break
            else:
                return False
        return True

    x, y = 0, 1
    for _ in range(83):
        x, y = y, x + y
        if prime(x):
            n -= 1
            if n == 0:
                return x
    raise ValueError("Expected a rank from 1 through 12")


# Use fast doubling at prime indices (and index 4), with Lucas primality certificates.
def fibonacci_lucas(n):
    from math import gcd, isqrt

    def pair(k):
        if not k:
            return 0, 1
        a, b = pair(k // 2)
        c, d = a * (2 * b - a), a * a + b * b
        return (d, c + d) if k % 2 else (c, d)

    def certified(v):
        if v == 2:
            return True
        if pow(2, v - 1, v) != 1:
            return False
        factors = []
        rest, divisor = v - 1, 2
        while divisor * divisor <= rest:
            if rest % divisor == 0:
                factors.append(divisor)
                while rest % divisor == 0:
                    rest //= divisor
            divisor += 1
        if rest > 1:
            factors.append(rest)
        # All primes through F(83) in this sequence have a witness at most 11.
        for base in range(2, 12):
            if pow(base, v - 1, v) == 1 and all(
                gcd(pow(base, (v - 1) // p, v) - 1, v) == 1 for p in factors
            ):
                return True
        return False

    for k in range(3, 84):
        if k != 4 and any(k % d == 0 for d in range(2, isqrt(k) + 1)):
            continue
        candidate = pair(k)[0]
        if certified(candidate):
            n -= 1
            if n == 0:
                return candidate
    raise ValueError("Expected a rank from 1 through 12")


# Strip factors with multiplicity and count a possible last prime.
def three_factor_count(n):
    if n < 8:
        return False
    count, d = 0, 2
    while d * d <= n:
        while n % d == 0:
            n //= d
            count += 1
        d += 1
    return count + (n > 1) == 3


# Enumerate prime triples, bounding the largest factor by n // 4.
def three_factor_products(n):
    from itertools import combinations_with_replacement

    primes = []
    for v in range(2, n // 4 + 1):
        if all(v % p for p in primes):
            primes.append(v)
    return any(a * b * c == n for a, b, c in combinations_with_replacement(primes, 3))


# Undo multiplication one exact division at a time.
def power_division(x, n):
    if x == 1:
        return True
    if n in (-1, 0, 1) or x == 0:
        return x == n
    while x % n == 0:
        x //= n
    return x == 1


# Search the exponent by monotone magnitude, checking the sign at a match.
def power_binary_search(x, n):
    if n == 0:
        return x in (0, 1)
    if abs(n) == 1:
        return x in (1, n)
    target = abs(x)
    lo, hi = 0, target.bit_length() // (abs(n).bit_length() - 1)
    while lo <= hi:
        mid = (lo + hi) // 2
        value = n ** mid
        if abs(value) == target:
            return value == x
        if abs(value) < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return False


# Generate the progression with an exclusive upper bound.
def parity_range(n):
    return list(range(n, 3 * n, 2))


# Compute each element independently from its offset.
def parity_offsets(n):
    return [n + 2 * i for i in range(n)]


# Parse the signed leading digit separately from the remaining characters.
def positive_digits_text(xs):
    count = 0
    for x in xs:
        s = str(x)
        start = 2 if x < 0 else 1
        if int(s[:start]) + sum(map(int, s[start:])) > 0:
            count += 1
    return count


# For negative values, compare the sum of trailing digits with the leading digit.
def positive_digits_division(xs):
    count = 0
    for x in xs:
        if x >= 0:
            count += x > 0
            continue
        rest, trailing = -x, 0
        while rest >= 10:
            rest, digit = divmod(rest, 10)
            trailing += digit
        count += trailing > rest
    return count


# Test the difference of the inner bounds by trial division.
def interval_trial(first, second):
    from math import isqrt

    length = min(first[1], second[1]) - max(first[0], second[0])
    if length < 2:
        return "NO"
    for d in range(2, isqrt(length) + 1):
        if length % d == 0:
            return "NO"
    return "YES"


# Subtract the enclosing span from the summed lengths, then test 6k +/- 1 divisors.
def interval_span(first, second):
    a, b = first
    c, d = second
    length = (b - a) + (d - c) - (max(b, d) - min(a, c))
    if length in (2, 3):
        return "YES"
    if length < 2 or length % 2 == 0 or length % 3 == 0:
        return "NO"
    i = 5
    while i * i <= length:
        if length % i == 0 or length % (i + 2) == 0:
            return "NO"
        i += 6
    return "YES"


# Precompute evens including the right neighbor of a possible final odd index.
def sequence_recurrence(n):
    values = [0] * (n + 2)
    values[1] = 3
    for i in range(0, n + 2, 2):
        values[i] = 1 + i // 2
    for i in range(3, n + 1, 2):
        values[i] = values[i - 1] + values[i - 2] + values[i + 1]
    return values[:n + 1]


# The odd subsequence increases by 2k + 3, so t(2k+1) = (k+1)(k+3).
def sequence_formula(n):
    result = []
    for i in range(n + 1):
        k, odd = divmod(i, 2)
        result.append((k + 1) * (k + 3) if odd else k + 1)
    return result


# Use stable sorting with the digit total adjusted for the sign of the first digit.
def digit_sort_key(xs):
    def key(x):
        digits = str(abs(x))
        total = sum(map(int, digits))
        return total - 2 * int(digits[0]) if x < 0 else total

    return sorted(xs, key=key)


# Accumulate signed scores arithmetically and preserve insertion order in each bucket.
def digit_sort_buckets(xs):
    buckets = {}
    for x in xs:
        remaining, score = abs(x), 0
        while remaining >= 10:
            remaining, digit = divmod(remaining, 10)
            score += digit
        score += -remaining if x < 0 else remaining
        buckets.setdefault(score, []).append(x)
    return [x for score in sorted(buckets) for x in buckets[score]]


# Filter by exact type, sign and odd remainder before summing squares.
def odd_squares_filter(xs):
    return sum(x * x for x in xs if type(x) is int and x >= 0 and x % 2 == 1)


# Count repeated eligible integers using the low bit, then square each distinct value.
def odd_squares_counts(xs):
    counts = {}
    for x in xs:
        if type(x) is int and x > 0 and x & 1:
            counts[x] = counts.get(x, 0) + 1
    return sum(multiplicity * x ** 2 for x, multiplicity in counts.items())


# Filter the five possible even decimal digits by the ordered bounds.
def even_digits_filter(a, b):
    low, high = sorted((a, b))
    return [digit for digit in (0, 2, 4, 6, 8) if low <= digit <= high]


# Clamp to the digit interval and round the first allowed value up to even.
def even_digits_range(a, b):
    lo = max(0, min(a, b))
    hi = min(9, max(a, b))
    return list(range(lo + lo % 2, hi + 1, 2))


RULES = {
    32: {"plain": root_bisection, "alternative": root_newton},
    36: {"plain": sevens_multiples, "alternative": sevens_prefixes},
    39: {"plain": fibonacci_miller_rabin, "alternative": fibonacci_lucas},
    75: {"plain": three_factor_count, "alternative": three_factor_products},
    76: {"plain": power_division, "alternative": power_binary_search},
    100: {"plain": parity_range, "alternative": parity_offsets},
    108: {"plain": positive_digits_text, "alternative": positive_digits_division},
    127: {"plain": interval_trial, "alternative": interval_span},
    130: {"plain": sequence_recurrence, "alternative": sequence_formula},
    145: {"plain": digit_sort_key, "alternative": digit_sort_buckets},
    151: {"plain": odd_squares_filter, "alternative": odd_squares_counts},
    163: {"plain": even_digits_filter, "alternative": even_digits_range},
}
