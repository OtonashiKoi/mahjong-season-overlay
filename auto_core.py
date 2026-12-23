"""Round parsing and a conservative temporal gate; no game actions."""
import re
import unicodedata

DIGITS = {'一': 1, '二': 2, '三': 3, '四': 4, '1': 1, '2': 2, '3': 3, '4': 4}

def parse_round(text):
    text = re.sub(r'[\s·・:：_\-]+', '', unicodedata.normalize('NFKC', text)).upper()
    matches = set()
    for match in re.finditer(r'(東|东|南|EAST|SOUTH)([一二三四1-4])(?![\d一二三四五六七八九十])(?:局|KYOKU)?', text):
        matches.add(('east' if match[1] in ('東', '东', 'EAST') else 'south', DIGITS[match[2]]))
    if len(matches) != 1:
        return None
    wind, hand = next(iter(matches))
    return {'wind': wind, 'hand': hand}

def round_label(value):
    return ('東' if value['wind'] == 'east' else '南') + '一二三四'[value['hand'] - 1] + '局'

class RoundGate:
    def __init__(self, required=3):
        self.required = required
        self.candidate = None
        self.count = 0
        self.accepted = None

    def observe(self, value):
        if value is None:
            self.candidate, self.count = None, 0
            return None
        self.count = self.count + 1 if value == self.candidate else 1
        self.candidate = dict(value)
        if self.count >= self.required and value != self.accepted:
            self.accepted = dict(value)
            return dict(value)
        return None

def validate_roi(value):
    if not isinstance(value, dict):
        raise ValueError('請先框選局數區域')
    result = {key: float(value[key]) for key in ('x', 'y', 'width', 'height')}
    if not all(0 <= result[key] <= 1 for key in result):
        raise ValueError('框選位置超出畫面')
    if result['width'] < .008 or result['height'] < .008 or result['width'] > .45 or result['height'] > .4:
        raise ValueError('請只框住局數文字，不要框整個畫面')
    if result['x'] + result['width'] > 1.001 or result['y'] + result['height'] > 1.001:
        raise ValueError('框選位置超出畫面')
    return result
