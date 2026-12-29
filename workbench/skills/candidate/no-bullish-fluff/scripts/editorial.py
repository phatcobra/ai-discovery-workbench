"""Optional English wording prompts. A match supplies no verdict on truth or intent."""

import re


# Put specific phrases before individual adjectives. One span gets one prompt.
_RULES = {
    "praise": (
        r"(?:good|great|excellent|fantastic|brilliant|insightful) "
        r"(?:question|idea|point(?!\s+estimate)|catch|insight|observation)"
        r"|you(?:'re| are) (?:(?:absolutely|completely|exactly|totally) )?(?:right|spot on)"
        r"|you nailed it|I (?:completely|totally|absolutely) agree"
        r"|(?:your )?(?:logic|reasoning|analysis|argument|strategy|thesis|approach|conclusion) "
        r"(?:makes sense|holds up|is (?:correct|sensible|flawless|perfect|impeccable|airtight))"
        r"|I (?:accept|agree with) your (?:thesis|conclusion|reasoning|argument)",
        "Praise or agreement",
        "Which specific claim deserves agreement, and what evidence supports it?",
    ),
    "opposition": (
        r"you(?:'re| are) (?:(?:absolutely|completely|entirely|totally|plainly|clearly) )?"
        r"(?:wrong|mistaken|off base)"
        r"|I (?:completely|totally|absolutely|strongly) disagree"
        r"|I (?:reject|disagree with) your (?:thesis|conclusion|reasoning|argument|analysis)"
        r"|(?:your )?(?:logic|reasoning|analysis|argument|strategy|thesis|approach|conclusion) "
        r"(?:makes no sense|does(?:n't| not) hold up|is (?:(?:clearly|completely|obviously) )?"
        r"(?:wrong|incorrect|flawed|unsound|absurd|nonsense))",
        "Direct disagreement",
        "Which specific claim is contradicted? Check the evidence for agreement and uncertainty too.",
    ),
    "certainty": (
        r"this (?:confirms|proves)|clearly (?:shows|demonstrates)"
        r"|guaranteed|sure thing|risk free|(?:no|zero) (?:risk|downside|chance)"
        r"|(?:can(?:not|'t)|will never) (?:possibly )?(?:fail|lose|work|succeed|win)"
        r"|(?:certain|bound|doomed) to (?:fail|lose|work|succeed|win)"
        r"|(?:definitely|certainly|always) (?:fails?|loses?|works?|succeeds?|wins?)"
        r"|(?:strateg(?:y|ies)|trades?|models?|bets?|proposals?) will (?:win|succeed|fail|lose)"
        r"|(?:obviously|clearly) (?:doomed|worthless|a failure)",
        "Strong conclusion",
        "What evidence would change this conclusion? Check both favorable and unfavorable cases.",
    ),
    "thesis": (
        r"asymmetric (?:setups?|opportunit(?:y|ies)|upside|risk(?: |/)reward|bets?)"
        r"|genuine inefficienc(?:y|ies)"
        r"|(?:compelling|strong(?:est)?|solid|clear) "
        r"(?:thes(?:is|es)|setups?|opportunit(?:y|ies)|cases?|edges?|approach(?:es)?|signals?|advantages?)"
        r"|structural (?:alpha|edges?|advantages?)|well positioned",
        "Favorable assessment",
        "What independent comparison supports this assessment, and under what conditions?",
    ),
    "friction": (
        r"with (?:proper|good|sound) risk management|assuming (?:adequate|sufficient) liquidity"
        r"|simple (?:regime )?filters?|easily (?:filter(?:ed|s)?(?: out)?|handle|fix)"
        r"|healthy (?:pullbacks?|consolidations?)",
        "Assumption about feasibility",
        "Which cost, constraint or failure case was measured before assuming this works?",
    ),
    "promotion": (
        r"strategic partnerships?|unlocking (?:\w+ )?value|early innings"
        r"|game(?: )?chang(?:ing|ers?)|paradigm shifts?|institutional accumulation"
        r"|coiled springs?|generational buying opportunit(?:y|ies)",
        "Promotional language",
        "Which verifiable event, commitment or change does this phrase describe?",
    ),
    "degree": (
        r"robust(?:ly)?(?!\s+(?:standard errors?|regression|covariance|estimator)\b)"
        r"|meaningful(?:ly)?|significant(?:ly)?|substantial(?:ly)?|clearly"
        r"|compelling|promising|favorabl[ey]|favourabl[ey]",
        "Claim about degree",
        "Does the evidence establish the stated magnitude, relative to a baseline and uncertainty?",
    ),
}

# Spaces between words allow a hyphen or run of whitespace. Preserve source
# positions by normalizing only one-for-one punctuation variants.
_PATTERNS = [f"(?P<{key}>{rule[0]})" for key, rule in _RULES.items()]
_CUES = re.compile(r"\b(?:" + "|".join(_PATTERNS).replace(" ", r"[\s-]+") + r")\b", re.I)
_PUNCT = str.maketrans("‘’“”‐‑‒–—", "''\"\"-----")
_FENCE = re.compile(r"^\s*(`{3,}|~{3,})")
_LITERAL = re.compile(
    r"""(?<!`)(`{1,3})(?!`)[^`]*\1(?!`)|"[^"]*"|(?<!\w)'(?:[^']|(?<=\w)'(?=\w))*'(?!\w)"""
)
_CONTEXT = re.compile(
    r"\b(?:not|never|no|neither|nor|hardly|without|\w+n't|no evidence of)"
    r"(?:\s+(?:a|an|the|very|even|really|yet|necessarily|particularly|statistically)){0,3}\s+$"
    r"|\b(?:word|phrase|term|avoid saying|never write)\s*:?\s+$",
    re.IGNORECASE,
)


def inspect_text(text: str) -> list[dict]:
    """Return advisory cues in source order with one-based code-point positions.

    Skip Markdown fences, blockquotes, ordinary inline code, same-line quotes
    and simple nearby negation. This is a heuristic, not a full markup parser.
    Numbers never suppress a cue. No findings means only that no cue matched.
    """
    findings = []
    fence = ""
    for number, original in enumerate(text.splitlines(), 1):
        marker = _FENCE.match(original)
        if fence:
            if marker and marker[1].startswith(fence) and not original[marker.end():].strip():
                fence = ""
            continue
        if marker:
            fence = marker[1]
            continue
        if original.lstrip().startswith(">"):
            continue

        line = original.translate(_PUNCT)
        line = _LITERAL.sub(lambda m: "\0" * len(m[0]), line)
        for hit in _CUES.finditer(line):
            start, end = hit.span()
            prefix = line[max(0, start - 80):start].rstrip("*_~")
            if _CONTEXT.search(prefix):
                continue
            _, reason, check = _RULES[hit.lastgroup]
            if len(findings) >= 5000:
                raise ValueError("too many advisory cues, review smaller sections")
            findings.append({
                "line": number,
                "column": start + 1,
                "cue": original[start:end],
                "reason": reason,
                "check": check,
            })
    return findings
