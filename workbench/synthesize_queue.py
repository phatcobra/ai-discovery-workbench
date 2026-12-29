"""Synthesize simultaneous local schedules. No names, proposed orders or model inputs."""
import json
import sys
from fractions import Fraction
from functools import lru_cache
from itertools import combinations, product
from math import comb
from pathlib import Path


def ratios(n):
    previous = Fraction(1)
    for r in sorted({Fraction(i, j) for i in range(2, n+1) for j in range(1, i)}):
        yield (previous+r)/2
        yield r
        previous = r
    yield previous+1


def last(word, s, l):
    a = b = 0
    for symbol in word:
        a, b = min(a,b), max(a,b)
        t = a
        a += l if symbol == "L" else s
    return t


def classify(n):
    """All service strings are evaluated before comparing communication rules."""
    words = tuple("".join(w) for w in product("SL", repeat=n))
    groups = {}
    for r in ratios(n):
        t = {w:last(w, r.denominator, r.numerator) for w in words}
        best = [max(t.values())] * (n+1)
        for w, score in t.items():
            k = w.count("L")
            best[k] = min(score, best[k])
        winners = frozenset(w for w in words if t[w] == best[w.count("L")])
        groups[r] = winners
    return groups


def splits(xs):
    # Unlabeled binary messages. Give the first element the first color.
    for mask in range(1, 1 << (len(xs)-1)):
        yield tuple(tuple(x for i,x in enumerate(xs) if ((mask << 1) >> i) & 1 == k)
                    for k in (0,1))


def encoder_map(split, m):
    return "".join("0" if i in split[0] else "1" for i in range(m+1))


def cell_solver(m, winners):
    """Solve a report cell X × Y. One bitset bit per A/B interleaving."""
    paths = []
    allowed = {}
    for index, ix in enumerate(combinations(range(2*m), m)):
        iy = tuple(i for i in range(2*m) if i not in ix)
        paths.append("".join("A" if i in ix else "B" for i in range(2*m)))
        for word in winners:
            pair = ("".join(word[i] for i in ix), "".join(word[i] for i in iy))
            allowed[pair] = allowed.get(pair, 0) | (1 << index)
    local = [[] for _ in range(m+1)]
    for w in product("SL", repeat=m):
        local[w.count("L")].append("".join(w))

    @lru_cache(None)
    def solve(X,Y):
        def visit(unset, options, mask):
            if not unset:
                bit = mask & -mask
                return {"path":paths[bit.bit_length()-1], "A":{},
                        "B":{k:next(y for y,v in row if v & bit) for k,row in zip(Y,options)}}
            best = None
            # For each remaining local count, keep all words consistent with
            # at least one choice in every column on a common interleaving.
            for count in unset:
                legal = []
                for x in local[count]:
                    out, possible = [], mask
                    for row in options:
                        union, kept = 0, []
                        for y, bits in row:
                            p = allowed.get((x,y), 0) & bits & possible
                            if p:
                                union |= p
                                kept.append((y,p))
                        if not union:
                            break
                        possible = union
                        out.append(kept)
                    else:
                        legal.append((x,out,possible))
                if not legal:
                    return None
                if best is None or len(legal) < len(best):
                    chosen, best = count, legal
                    if len(legal) == 1:
                        break
            for word, choices, live in best:
                found = visit(tuple(k for k in unset if k != chosen), choices, live)
                if found:
                    found["A"][chosen] = word
                    return found
            return None
        return visit(X, [[(y,-1) for y in local[k]] for k in Y], -1)

    def fixed_choices(parts):
        # The two sides can use different fixed order tables, but the same
        # local count must get the same order under both other reports.
        def visit(left, right, masks):
            if len(left) == len(right) == m+1:
                return True
            first = len(left) == len(right)
            own, other = (left,right) if first else (right,left)
            i = len(own)
            for x in local[i]:
                proposed = masks[:]
                for j,y in enumerate(other):
                    u,v = (i,j) if first else (j,i)
                    k = 2*int(u in parts[1])+int(v in parts[1])
                    proposed[k] &= allowed.get((x,y) if first else (y,x),0)
                    if not proposed[k]:
                        break
                else:
                    if visit(left+[x] if first else left, right if first else right+[x], proposed):
                        return True
            return False
        return visit([],[],[-1]*4)

    def sorted_local(x,y):
        mask = -1
        for i,j in product(x,y):
            mask &= allowed.get(("S"*(m-i)+"L"*i,"S"*(m-j)+"L"*j),0)
        return bool(mask)

    return solve, fixed_choices, sorted_local


def compile_band(n, winners, follow=False):
    m = n//2
    solve, fixed, sorted_local = cell_solver(m,winners)
    counts = tuple(range(m+1))
    options = sorted(splits(counts), key=lambda p: encoder_map(p,m))
    base = (counts[:2],counts[2:])

    @lru_cache(None)
    def route(a,b):
        if solve(a,b):
            return None, ()
        if follow:
            # A second question may go to either helper. Include ALL binary
            # partitions of that helper's possible counts. No second chance.
            for side, (x,y) in zip("AB", ((a,b),(b,a))):
                for lo,hi in splits(x):
                    if solve(lo,y) and solve(hi,y):
                        return side, hi
        return False, ()

    def choose(p,q):
        decisions, extra = {}, 0
        for i,j in product((0,1),repeat=2):
            a,b = p[i],q[j]
            side, high = route(a,b)
            if side is False:
                return None
            decisions[str(i)+str(j)] = (a,b,side,high)
            if side:
                extra += sum(comb(m,k) for k in a)*sum(comb(m,k) for k in b)
        return extra, decisions

    constant = solve(counts,counts)
    if constant:
        raise ValueError("Unexpected zero-message solution")
    good = []
    symmetric = []
    best = None
    valid = 0
    for p in options:
        for q in (options if follow else [p]):
            solution = choose(p,q)
            if solution is None:
                continue
            valid += 1
            extra, decisions = solution
            if p == q:
                symmetric.append(extra)
                if not extra:
                    good.append(p)
            rank = (extra, p!=base, q!=base, encoder_map(p,m), encoder_map(q,m))
            if best is None or rank < best[0]:
                best = (rank,p,q,decisions)
    stats = {"commonTested":len(options)+1, "common":sorted(encoder_map(p,m) for p in good),
             "noExchange":[encoder_map(p,m) for p in good if fixed(p)],
             "shortestFirst":[encoder_map(p,m) for p in good
                              if all(sorted_local(x,y) for x,y in product(p,repeat=2))]}
    if follow:
        stats.update(tested=len(options)**2, feasible=valid,
                     sameRuleMinExtra=min(symmetric,default=None),
                     thresholdMinExtra=choose(base,base)[0] if choose(base,base) else None)
    if best is None:
        return {"stats":stats}
    rank,p,q,decisions = best
    plans = {}
    for key,(a,b,side,high) in decisions.items():
        if side is None:
            plans[key] = {"main":solve(a,b)}
            continue
        x = a if side=="A" else b
        lo = tuple(k for k in x if k not in high)
        plans[key] = {"ask":side,"yes":high,
                      "0":solve(lo,b) if side=="A" else solve(a,lo),
                      "1":solve(high,b) if side=="A" else solve(a,high)}
    return {"stats":stats,"extra":rank[0],"A":encoder_map(p,m),"B":encoder_map(q,m),"plans":plans}

def common(groups, test):
    return frozenset.intersection(*(g for r, g in groups.items() if test(r)))


def build():
    data = {}
    s = Fraction(3,2)
    h = Fraction(5,2)
    for n in range(4,13,2):
        groups = classify(n)
        if n<=8:
            bands = {str(n):common(groups, lambda r: True)}
        elif n==10:
            bands = {"10a":common(groups, lambda r:r<=2), "10b":common(groups, lambda r:r>=2)}
        else:
            # Analyze the failed transfer first, allowing no extra reply.
            low = compile_band(12,common(groups, lambda r:r<=2))
            if low.get("plans"):
                raise ValueError("Unexpected universal rule at low ratios")
            data["failed12"] = low["stats"]
            bands = {"12a":common(groups, lambda r:r<=s), "12b":common(groups, lambda r:s<=r<=2),
                     "12c":groups[2], "12d":common(groups, lambda r:2<=r<=h), "12e":common(groups, lambda r:r>=h)}
        for name,winners in bands.items():
            protocol = compile_band(n, winners, n==12 and name in ("12b","12d"))
            if "plans" not in protocol:
                raise ValueError("No rule for "+name)
            print(name,protocol["A"],protocol["B"],protocol["extra"],protocol["stats"],flush=True)
            data[name] = protocol
    return (json.dumps(data, sort_keys=True, separators=(",",":"))+"\n").encode()


if __name__ == "__main__":
    dest = Path(__file__).with_name("local-queue-table.json")
    data = build()
    if sys.argv[1:] == ["--create"]:
        with dest.open("xb") as out:
            out.write(data)
    elif sys.argv[1:]:
        raise SystemExit("Expected no arguments or --create for a new table.")
    if dest.read_bytes() != data:
        raise ValueError("Changed dispatch rules")
    print("All schedules and encoder searches reproduced.")

