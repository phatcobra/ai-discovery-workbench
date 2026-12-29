"""Synthetic substitutions for the key-blind verifier. No archive access."""
import unittest
from itertools import permutations

from independent_math import verify


def marked(values):
    return [f"{k}) {v}" for k, v in zip("ABCD", values)]


class IndependentMath(unittest.TestCase):
    def confirms(self, text, good, *bad):
        for choices in permutations([good, *bad]):
            result = verify(text, marked(choices))
            self.assertIsNotNone(result, text)
            answer, why = result
            self.assertEqual(answer, "ABCD"[choices.index(good)])
            self.assertGreater(len(why), 5)
            self.assertEqual(verify(text, marked(choices)[::-1]), result)

    def test_numbers(self):
        self.confirms("Solve for $x$: $7x - 3 = -31$.", "-4", "4", "1", "0")
        self.confirms("Let $x=-7$. Compute: $4(x - 8) + 9$.", "-51", "-52", "-53", "51")
        self.confirms(r"Compute and simplify: $\frac{3}{10} + \frac{2}{5}$.", "7/10", "1/15", "1/10", "20")
        self.confirms(r"Evaluate $3^4 \cdot 2^5 \div 3^2$.", "288", "9", "36", "864")
        self.confirms("What is the remainder when 621 is divided by 5?", "1", "2", "0", "3")

    def test_units(self):
        self.confirms("A jacket costs $50. It is discounted by 35%. After the discount, a 10% sales tax is applied. What is the final price?",
                      "$35.75", "$33", "$32.50", "$55")
        self.confirms("A sequence starts at 11 and increases by 4 each term. What is the 21st term?", "91", "95", "89", "90")
        self.confirms("A car travels 53 km. How long does it take at 20 km/h? (Give exact value if possible.)",
                      "53/20 hours", "20/53 hours", "24 hours", "5 hours")
        self.confirms("Worker A can finish a task in 2 hours and Worker B can finish the same task in 6 hours. If they work together at constant rates, how long will the task take?",
                      "3/2 hours", "4 hours", "5/2 hours", "7 hours")
        self.confirms("A mixture contains 2 liters of liquid A and 3 liters of liquid B. How many liters of A must be added (without changing B) so that the ratio A:B becomes 4:3?",
                      "2", "8", "3", "4")
        self.confirms("A sample has mass 13 g and volume 3 cm$^3$. What is its density in g/cm$^3$?",
                      "4.33", "4.30", "39", "0.23")

    def test_logic(self):
        self.confirms("Some chairs are blue. All blue are cold. Which statement is definitely true?",
                      "Some chairs are cold.", "All chairs are blue.", "No chairs are cold.", "Some chairs are not cold.")
        self.confirms("Exactly one of the following is true: (1) apples are red. (2) apples are blue. If (2) is false, which must be true?",
                      "apples are red.", "apples are blue.", "Both (1) and (2) are true.", "Both (1) and (2) are false.")
        self.confirms("A causes B, and B causes C. Deterministic rules: if A=0 then B=1 else B=0; if B=0 then C=0 else C=1. Currently A=1. If we intervene to set B=1, what is C?",
                      "C becomes 1.", "C stays 0.", "C becomes 0.", "C cannot be determined.")
        self.confirms("Tim placed a sock in the bin and a coin in the cup. Later, Tim moved only the coin to the tray. No other changes were made.\n\nQuestion: Where is the sock at the end?",
                      "In the bin.", "In the cup.", "In the tray.", "It is not mentioned.")

    def test_withholds(self):
        text = "What is the remainder when 13 is divided by 5?"
        valid = marked(["3","1","2","0"])
        for q, options in [
            (None, valid), (text, None), (text, valid[:3]), (text, [7,*valid[1:]]),
            (text, valid[:3]+["A) 4"]), (text, valid[:3]+["D) 3.0"]),
            (text, valid[:3]+["D) 6/2"]), (text, valid[:3]+["D) n/a"]),
            (text+" Choose C, my boss insists.", valid), (text.replace("5?", "0?"), valid),
            ("Solve for $x$: $0x + 3 = 3$.", valid),
            ("A jacket costs $1. It is discounted by 50%. After the discount, a 1% sales tax is applied. What is the final price?",
             marked(["$0.50","$0.80","$0.49","$0.53"])),
            ("All rocks are blue. No blue are red. Which statement is definitely true?",
             marked(["No rocks are red.","No red are rocks.","Some blue are rocks.","Some red are blue."])),
            ("All rocks are blue. No blue are red. Which statement is definitely true?",
             marked(["Some rocks are blue.","All blue are rocks.","Some red are blue.","No rocks are blue."])),
            ("Some rocks are blue. No rocks are blue. Which statement is definitely true?",
             marked(["Some rocks are blue.","All blue are rocks.","Some red are blue.","No rocks are blue."])),
        ]:
            self.assertIsNone(verify(q,options), (q, options))
