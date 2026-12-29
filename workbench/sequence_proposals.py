"""Two independent implementations of each sequence task.

Words in 91 are whitespace tokens within sentences. Dates have four year
digits with no year restriction. Comma splitting in 125 keeps empty fields.
In 134 only literal spaces separate words. In 137 finite floats are compared
by their printed decimal values, just like the supplied decimal strings.
"""

from datetime import date
from decimal import Decimal
from fractions import Fraction
from heapq import nlargest
from itertools import chain, groupby
import re


def sentence_count(text):
    # Normalize the delimiters, then inspect the first token of each piece.
    pieces = text.replace("!", ".").replace("?", ".").split(".")
    return sum(piece.split(None, 1)[:1] == ["I"] for piece in pieces)


def sentence_starts(text):
    # Look ahead at the token boundary so a delimiter can start the next match.
    return sum(1 for _ in re.finditer(r"(?:^|[.?!])\s*I(?=\s|[.?!]|$)", text))


def circular_descents(values):
    # The cut in the circle can remove at most one descending edge.
    return sum(value < values[i - 1] for i, value in enumerate(values)) <= 1


def check_from_minimum(values):
    if not values:
        return True
    start = values.index(min(values))
    rotated = values[start:] + values[:start]
    return all(a < b for a, b in zip(rotated, rotated[1:]))


def odd_digit_substitution(strings):
    template = "the number of odd elements in the string i of the input."
    return [template.replace("i", str(sum(int(c) % 2 for c in digits)))
            for digits in strings]


def odd_digit_format(strings):
    # Deleting even digits leaves one character per odd digit.
    remove_even = str.maketrans("", "", "02468")
    result = []
    for digits in strings:
        n = len(digits.translate(remove_even))
        result.append(f"the number of odd elements {n}n the str{n}ng {n} of the {n}nput.")
    return result


def scan_vowel(word):
    vowels = "aeiouAEIOU"
    for i in range(len(word) - 2, 0, -1):
        if (word[i] in vowels and word[i - 1] not in vowels
                and word[i + 1] not in vowels):
            return word[i]
    return ""


def match_vowel(word):
    # Reversing preserves the consonant-vowel-consonant pattern.
    match = re.search(r"[b-df-hj-np-tv-z]([aeiou])[b-df-hj-np-tv-z]",
                      word[::-1], re.IGNORECASE)
    return match.group(1) if match else ""


def check_orders(pair):
    def balanced(first, second):
        depth = 0
        for ch in chain(first, second):
            depth += 1 if ch == "(" else -1
            if depth < 0:
                return False
        return depth == 0

    a, b = pair
    return "Yes" if balanced(a, b) or balanced(b, a) else "No"


def match_residuals(pair):
    # After matching internal pairs, each part has only closes then opens.
    def residual(part):
        closes = opens = 0
        for ch in part:
            if ch == "(":
                opens += 1
            elif opens:
                opens -= 1
            else:
                closes += 1
        return closes, opens

    (ca, oa), (cb, ob) = map(residual, pair)
    possible = (ca == ob == 0 and oa == cb) or (cb == oa == 0 and ob == ca)
    return "Yes" if possible else "No"


def sorted_tail(values, k):
    return sorted(values)[len(values) - k:]


def heap_tail(values, k):
    # nlargest emits descending order, including duplicates.
    return nlargest(k, values)[::-1]


def date_by_limits(text):
    parts = text.split("-")
    if (list(map(len, parts)) != [2, 2, 4] or not text.isascii()
            or not all(part.isdigit() for part in parts)):
        return False
    month, day = map(int, parts[:2])
    limits = (31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)
    return 1 <= month <= 12 and 1 <= day <= limits[month - 1]


def date_by_calendar(text):
    match = re.fullmatch(r"([0-9]{2})-([0-9]{2})-[0-9]{4}", text)
    if not match:
        return False
    try:
        # A fixed leap year allows February 29 regardless of the given year.
        date(2000, int(match[1]), int(match[2]))
    except ValueError:
        return False
    return True


def split_or_count(text):
    if any(c.isspace() for c in text):
        return text.split()
    if "," in text:
        return text.split(",")
    return sum("a" <= c <= "z" and (ord(c) - ord("a")) % 2 for c in text)


def tokenize_or_filter(text):
    if re.search(r"\s", text):
        return re.findall(r"\S+", text)
    fields = re.split(",", text)
    if len(fields) > 1:
        return fields
    return len(re.findall("[bdfhjlnprtvxz]", text))


def alternating_walk(grid, k):
    # From the smallest neighbor of 1 the best next move is always back to 1.
    n = len(grid)
    row = next(i for i, line in enumerate(grid) if 1 in line)
    col = grid[row].index(1)
    neighbors = []
    if row:
        neighbors.append(grid[row - 1][col])
    if col:
        neighbors.append(grid[row][col - 1])
    if row + 1 < n:
        neighbors.append(grid[row + 1][col])
    if col + 1 < n:
        neighbors.append(grid[row][col + 1])
    return [1, min(neighbors)] * (k // 2) + [1] * (k % 2)


def greedy_walk(grid, k):
    # Each value is unique, so the cheapest next step never requires a tie break.
    n = len(grid)
    value, r, c = min((x, i, j) for i, row in enumerate(grid)
                      for j, x in enumerate(row))
    path = [value]
    for _ in range(k - 1):
        adjacent = ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1))
        value, r, c = min((grid[i][j], i, j) for i, j in adjacent
                          if 0 <= i < n and 0 <= j < n)
        path.append(value)
    return path


def nested_pattern(text):
    # A nested pair exists exactly when [ [ ] ] occurs as a subsequence.
    remaining = iter(text)
    return all(ch in remaining for ch in "[[]]")


def nested_cut(text):
    # A cut must have two opens to its left and two closes to its right.
    opens = 0
    closes = text.count("]")
    for ch in text:
        if ch == "[":
            opens += 1
        else:
            closes -= 1
        if opens >= 2 and closes >= 2:
            return True
    return False


def last_letter(text):
    return text[-1:].isalpha() and (len(text) == 1 or text[-2] == " ")


def last_word(text):
    tail = text.rpartition(" ")[2]
    return len(tail) == 1 and tail.isalpha()


def compare_decimals(a, b):
    left = Decimal(str(a).replace(",", "."))
    right = Decimal(str(b).replace(",", "."))
    if left == right:
        return None
    return a if left > right else b


def compare_rationals(a, b):
    # Compare exact rational values, keeping the original objects for output.
    delta = Fraction(str(a).replace(",", ".")) - Fraction(str(b).replace(",", "."))
    if delta > 0:
        return a
    if delta < 0:
        return b
    return None


def substitute_spaces(text):
    # Consume long runs before translating the remaining single spaces.
    return re.sub(r" {3,}", "-", text).replace(" ", "_")


def grouped_spaces(text):
    parts = []
    for spaces, group in groupby(text, key=lambda ch: ch == " "):
        chunk = "".join(group)
        if spaces:
            chunk = "-" if len(chunk) > 2 else "_" * len(chunk)
        parts.append(chunk)
    return "".join(parts)


RULES = {
    91: {"plain": sentence_count, "alternative": sentence_starts},
    109: {"plain": circular_descents, "alternative": check_from_minimum},
    113: {"plain": odd_digit_substitution, "alternative": odd_digit_format},
    118: {"plain": scan_vowel, "alternative": match_vowel},
    119: {"plain": check_orders, "alternative": match_residuals},
    120: {"plain": sorted_tail, "alternative": heap_tail},
    124: {"plain": date_by_limits, "alternative": date_by_calendar},
    125: {"plain": split_or_count, "alternative": tokenize_or_filter},
    129: {"plain": alternating_walk, "alternative": greedy_walk},
    132: {"plain": nested_pattern, "alternative": nested_cut},
    134: {"plain": last_letter, "alternative": last_word},
    137: {"plain": compare_decimals, "alternative": compare_rationals},
    140: {"plain": substitute_spaces, "alternative": grouped_spaces},
}
