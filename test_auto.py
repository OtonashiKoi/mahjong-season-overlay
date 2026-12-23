import unittest
from auto_core import parse_round, round_label, RoundGate, validate_roi


class RoundTests(unittest.TestCase):
    def test_all_eight_rounds(self):
        for wind, character in [('east', '東'), ('south', '南')]:
            for number, han in enumerate('一二三四', 1):
                expected = {'wind': wind, 'hand': number}
                for text in [f'{character}{number}局', f'{character}{han}局', f'{character} {number} 局']:
                    with self.subTest(text=text):
                        self.assertEqual(parse_round(text), expected)
                self.assertEqual(round_label(expected), f'{character}{han}局')

    def test_normalization_and_ambiguous_values(self):
        self.assertEqual(parse_round('东１局'), {'wind': 'east', 'hand': 1})
        self.assertEqual(parse_round('SOUTH 3 KYOKU'), {'wind': 'south', 'hand': 3})
        for text in ['', '南風', '25000', '東5局', '南10局', '東12局', '西1局', '東一局 南三局', '隶1局']:
            with self.subTest(text=text):
                self.assertIsNone(parse_round(text))

    def test_confirmation_misses_and_repeated_honba(self):
        gate = RoundGate(3)
        first = {'wind': 'east', 'hand': 1}
        next_round = {'wind': 'east', 'hand': 3}
        self.assertIsNone(gate.observe(first))
        self.assertIsNone(gate.observe(first))
        self.assertIsNone(gate.observe(None))
        self.assertIsNone(gate.observe(first))
        self.assertIsNone(gate.observe(first))
        self.assertEqual(gate.observe(first), first)
        for _ in range(4):
            self.assertIsNone(gate.observe(first))
        self.assertIsNone(gate.observe(next_round))
        self.assertIsNone(gate.observe(first))
        self.assertEqual(gate.accepted, first)
        self.assertIsNone(gate.observe(next_round))
        self.assertIsNone(gate.observe(next_round))
        self.assertEqual(gate.observe(next_round), next_round)

    def test_roi_rejects_entire_screen_and_out_of_bounds(self):
        valid = {'x': .47, 'y': .38, 'width': .05, 'height': .04}
        self.assertEqual(validate_roi(valid), valid)
        for invalid in [None, {**valid, 'width': 1}, {**valid, 'height': 0}, {**valid, 'x': .99}, {**valid, 'x': float('nan')}]:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                validate_roi(invalid)


if __name__ == '__main__':
    unittest.main()
