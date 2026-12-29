"""Independent output checks for the selected HumanEval+ JSON inputs."""

import math
import re
from datetime import date
from heapq import nlargest
from itertools import accumulate, combinations_with_replacement


def _poly(coefficients, point):
    # Match the archive's left-to-right binary64 sum. Python 3.12+ sum()
    # compensates cancellation, changing both convergence and root selection.
    total = 0.0
    for exponent, value in enumerate(coefficients):
        total += value * math.pow(point, exponent)
    return total


def root_ok(args, result):
    """Task 32 accepts finite real roots within the absolute residual limit."""
    if type(result) not in (int, float):
        return False
    try:
        return math.isfinite(result) and abs(_poly(args[0], result)) <= 0.0001
    except OverflowError:
        return False


def _root(coefficients):
    """Produce the particular root reached by Newton iteration from zero."""
    slope = tuple(j * c for j, c in enumerate(coefficients) if j)
    point = 0
    for step in range(1001):
        error = _poly(coefficients, point)
        if abs(error) < 1e-5:
            return point
        gradient = _poly(slope, point)
        if step == 1000 or gradient == 0 or not math.isfinite(gradient):
            break
        point -= error / gradient
    raise ArithmeticError("No supported Newton root within 1000 steps")


def _sevens(stop):
    def hits(step):
        return sum(str(x).count("7") for x in range(step, stop, step))

    return hits(11) + hits(13) - hits(143)


def _prime_fibonacci(rank):
    # The contract covers exactly these twelve prime terms of the sequence.
    index = (3, 4, 5, 7, 11, 13, 17, 23, 29, 43, 47, 83)[rank - 1]
    previous, current = 0, 1
    for _ in range(index - 1):
        previous, current = current, previous + current
    return current


# Each factor is at most 99 // (2 * 2).
_THREE_PRIMES = {
    math.prod(triple)
    for triple in combinations_with_replacement((2, 3, 5, 7, 11, 13, 17, 19, 23), 3)
}


def _power(value, base):
    if abs(base) < 2:
        return value in (1, base)
    while value not in (0, 1):
        value, remainder = divmod(value, base)
        if remainder:
            return False
    return value == 1


def _digit_score(value):
    # Only the most significant digit inherits a minus sign.
    head, tail = abs(value), 0
    while head >= 10:
        head, digit = divmod(head, 10)
        tail += digit
    return tail - head if value < 0 else tail + head


def _odd_message(digits):
    n = sum(int(ch) & 1 for ch in digits)
    return f"the number of odd elements {n}n the str{n}ng {n} of the {n}nput."


_INNER_VOWEL = re.compile(r"(?<=[^aeiouAEIOU])[aeiouAEIOU](?=[^aeiouAEIOU])")


def _joinable(parts):
    # The first balance must be nonnegative. If both balances are zero,
    # each part must be independently balanced.
    def net(s):
        return 2 * s.count("(") - len(s)

    combined = "".join(sorted(parts, key=net, reverse=True))
    levels = accumulate(1 if ch == "(" else -1 for ch in combined)
    return "Yes" if net(combined) == 0 and min(levels, default=0) >= 0 else "No"


def _valid_date(text):
    fields = text.split("-")
    if list(map(len, fields)) != [2, 2, 4] or not all(map(str.isdigit, fields)):
        return False
    try:
        # The year is syntactic only. February always permits 29 days.
        date(2000, int(fields[0]), int(fields[1]))
    except ValueError:
        return False
    return True


def _split(text):
    if re.search(r"[ \t\n\r]", text):
        return text.split()
    if "," in text:
        return text.split(",")
    return sum(ch.islower() and ord(ch) % 2 == 0 for ch in text)


def _prime_length(left, right):
    span = min(left[1], right[1]) - max(left[0], right[0])
    if span == 2:
        return True
    if span < 3 or span % 2 == 0:
        return False
    return all(span % divisor for divisor in range(3, math.isqrt(span) + 1, 2))


def _path(grid, count):
    cells = {(r, c): x for r, row in enumerate(grid) for c, x in enumerate(row)}
    y, x = min(cells, key=cells.get)
    neighbor = min(v for (r, c), v in cells.items() if abs(y - r) + abs(x - c) == 1)
    return [1, neighbor] * (count // 2) + [1] * (count % 2)


def _tri(limit):
    # At indices 2m and 2m+1 the terms are m+1 and (m+1)(m+3).
    values = [1, 3][:limit + 1]
    for j in range(2, limit + 1):
        m = j // 2
        values.append(float((m + 1) * (m + 3) if j % 2 else m + 1))
    return values


def _nested(text):
    # A matched outer pair must enclose at least one other matched pair.
    openings = []
    for index, char in enumerate(text):
        if char == "[":
            openings.append(index)
        elif openings and index - openings.pop() > 1:
            return True
    return False


def _larger(pair):
    a, b = (float(v.replace(",", ".")) if isinstance(v, str) else float(v) for v in pair)
    if a == b:
        return None
    return pair[0 if a > b else 1]


def expected(i, args):
    """Return a fresh result from one JSON positional argument array."""
    first = args[0]
    if i == 32:
        return _root(first)
    if i == 36:
        return _sevens(first)
    if i == 39:
        return _prime_fibonacci(first)
    if i == 75:
        return first in _THREE_PRIMES
    if i == 76:
        return _power(*args)
    if i == 91:
        return sum(s.strip()[:2] == "I " for s in re.split(r"[.?!]", first))
    if i == 100:
        return list(range(first, 3 * first, 2))
    if i == 108:
        return sum(_digit_score(n) > 0 for n in first)
    if i == 109:
        return sum(first[j - 1] > n for j, n in enumerate(first)) <= 1
    if i == 113:
        return [_odd_message(s) for s in first]
    if i == 118:
        vowels = _INNER_VOWEL.findall(first)
        return vowels[-1] if vowels else ""
    if i == 119:
        return _joinable(first)
    if i == 120:
        return nlargest(args[1], first)[::-1]
    if i == 124:
        return _valid_date(first)
    if i == 125:
        return _split(first)
    if i == 127:
        return "YES" if _prime_length(*args) else "NO"
    if i == 129:
        return _path(*args)
    if i == 130:
        return _tri(first)
    if i == 132:
        return _nested(first)
    if i == 134:
        suffix = first.rpartition(" ")[2]
        return len(suffix) == 1 and suffix.isalpha()
    if i == 137:
        return _larger(args)
    if i == 140:
        return re.sub(" {3,}", "-", first).replace(" ", "_")
    if i == 145:
        return sorted(first, key=_digit_score)
    if i == 151:
        # For these JSON numbers, bool is accepted as int and floats are skipped.
        return sum(v * v for v in first if isinstance(v, int) and v > 0 and v & 1)
    if i == 163:
        low, high = sorted(args)
        return [n for n in (2, 4, 6, 8) if low <= n <= high]
    raise KeyError(i)
