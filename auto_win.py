"""Conservative result-screen recognition. No game input or network access."""
import os
import re
import time
import unicodedata
import numpy as np
from PIL import ImageOps

PLAYER = re.sub(r'\s+', '', unicodedata.normalize('NFKC', os.environ.get('MAHJONG_PLAYER', '音無戀')))


def crop(image, bounds):
    # The game centers a 16:9 design inside wider windows. Exclude the Windows
    # title bar before mapping coordinates, including maximized windows.
    pixels = np.asarray(image.convert('RGB'))
    strip = pixels[:min(45, image.height), image.width // 4:3 * image.width // 4]
    light = (strip.min(axis=2) > 180).mean(axis=1)
    rows = np.flatnonzero(light > .7)
    top = int(rows[-1] + 1) if len(rows) else 0
    scale = min((image.width - 2) / 1092, (image.height - top - 1) / 614)
    left = (image.width - 1092 * scale) / 2
    upper = top + (image.height - top - 1 - 614 * scale) / 2
    box = tuple(round((left + (value * 1094 - 1) * scale) if i % 2 == 0
                      else (upper + (value * 646 - 31) * scale))
                for i, value in enumerate(bounds))
    return image.crop(box).convert('RGB')


class WinReader:
    def __init__(self, model):
        self.model = model

    def text(self, image):
        rows, _ = self.model(np.asarray(image)[:, :, ::-1].copy(),
                             use_det=False, use_cls=False, use_rec=True)
        return clean(''.join(row[0] for row in (rows or []))), min(
            (float(row[1]) for row in (rows or [])), default=0)

    def recognize(self, image):
        # Explicit result badge: 和 for ron, 自摸 for tsumo. Neither the
        # in-game action buttons nor a yaku named 自摸 are sufficient.
        badge = crop(image, (.936, .168, .991, .227))
        kind_text, confidence = self.text(badge)
        if confidence < .90 or kind_text not in ('和', '自摸'):
            return None
        second, confidence = self.text(ImageOps.autocontrast(badge))
        if second != kind_text or confidence < .90:
            return None
        name = crop(image, (.065, .803, .127, .855))
        player, confidence = self.text(name)
        if player != PLAYER or confidence < .72:
            return None
        second, confidence = self.text(ImageOps.autocontrast(name))
        if second != PLAYER or confidence < .72:
            return None
        point_crop = crop(image, (.70, .70, .97, .89))
        points, confidence = self.text(point_crop)
        amount = re.fullmatch(r'([1-9][0-9]{2,5})\D{1,2}', points)
        # The decorative 點 glyph can read 貼 at larger sizes. It is not
        # a win-type signal: independently confirm the numeric amount instead.
        points_again, second_confidence = self.text(ImageOps.autocontrast(point_crop))
        second_amount = re.fullmatch(r'([1-9][0-9]{2,5})\D{1,2}', points_again)
        if confidence < .90 or second_confidence < .90 or not amount or not second_amount or amount[1] != second_amount[1]:
            return None
        return {'player': PLAYER, 'kind': 'tsumo' if kind_text == '自摸' else 'ron',
                'label': '我方自摸' if kind_text == '自摸' else '我方榮和', 'points': amount[1] + '點'}


def clean(text):
    return re.sub(r'\s+', '', unicodedata.normalize('NFKC', text))


class WinGate:
    """Confirm twice, then latch until a stable return to the table.

    Missing OCR alone must never rearm a result that is still on screen.
    """
    def __init__(self):
        self.candidate = None
        self.count = 0
        self.latched = False
        self.table_since = None

    def observe(self, value, table=False, now=None):
        now = time.monotonic() if now is None else now
        if table and value is None:
            if self.table_since is None:
                self.table_since = now
            if now - self.table_since >= 2:
                self.latched = False
        else:
            self.table_since = None
        if value is None:
            self.candidate, self.count = None, 0
            return None
        self.count = self.count + 1 if self.candidate == value else 1
        self.candidate = dict(value)
        if self.count >= 2 and not self.latched:
            self.latched = True
            return dict(value)
        return None
