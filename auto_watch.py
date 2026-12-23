"""Local window capture + RapidOCR. JSONL RPC; never sends game input."""
import asyncio
import base64
import ctypes
from ctypes import wintypes
import io
import json
import queue
import sys
import threading
import time
from pathlib import Path

from PIL import Image, ImageOps
import numpy as np
from rapidocr_onnxruntime import RapidOCR
from windows_capture import WindowsCapture
from auto_core import parse_round, round_label, RoundGate, validate_roi
from auto_vision import cyan_mask, roi_box, nearby_text_lines
from auto_win import WinReader, WinGate, PLAYER

SCAN_INTERVAL_SECONDS = .25
CAPTURE_INTERVAL_MS = 125

sys.stdout.reconfigure(encoding='utf-8', line_buffering=True)
sys.stdin.reconfigure(encoding='utf-8')
output_lock = threading.Lock()

def emit(value):
    with output_lock:
        print(json.dumps(value, ensure_ascii=False), flush=True)

def game_windows():
    user = ctypes.WinDLL('user32', use_last_error=True)
    kernel = ctypes.WinDLL('kernel32', use_last_error=True)
    callback_type = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    user.IsWindowVisible.argtypes = [wintypes.HWND]
    user.GetWindowTextLengthW.argtypes = [wintypes.HWND]
    user.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    user.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
    kernel.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    kernel.OpenProcess.restype = wintypes.HANDLE
    kernel.QueryFullProcessImageNameW.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)]
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    found = []
    def callback(hwnd, _):
        if not user.IsWindowVisible(hwnd):
            return True
        length = user.GetWindowTextLengthW(hwnd)
        if not length:
            return True
        title = ctypes.create_unicode_buffer(length + 1)
        user.GetWindowTextW(hwnd, title, length + 1)
        pid = wintypes.DWORD()
        user.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        process = ''
        handle = kernel.OpenProcess(0x1000, False, pid.value)
        if handle:
            try:
                buffer = ctypes.create_unicode_buffer(32768)
                size = wintypes.DWORD(len(buffer))
                if kernel.QueryFullProcessImageNameW(handle, 0, buffer, ctypes.byref(size)):
                    process = Path(buffer.value).name
            finally:
                kernel.CloseHandle(handle)
        title_lower = title.value.lower()
        process_lower = process.lower()
        if ('雀魂' in title.value or 'mahjong soul' in title_lower or 'majsoul' in title_lower or 'mahjongsoul' in process_lower) and process_lower not in ('chrome.exe', 'msedge.exe', 'obs64.exe', 'discord.exe'):
            found.append({'hwnd': int(hwnd), 'title': title.value, 'pid': pid.value, 'process': process})
        return True
    callback_ref = callback_type(callback)
    user.EnumWindows.argtypes = [callback_type, wintypes.LPARAM]
    user.EnumWindows(callback_ref, 0)
    return found

class LocalReader:
    def __init__(self):
        self.model = RapidOCR(intra_op_num_threads=2, inter_op_num_threads=1)
        self.languages = ['RapidOCR · 本機中文模型']
        self.capture = self.control = None
        self.latest = None
        self.frame_time = 0
        self.lock = threading.Lock()
        self.selected = None
        self.roi = None
        self.enabled = False
        self.gate = RoundGate()
        self.last_test = None
        self.capture_generation = 0
        self.require_cyan = False
        self.win_stop = threading.Event()
        self.table_visible = False

    def watch_wins(self):
        """Own OCR model/thread so result checks don't block round scans."""
        try:
            reader = WinReader(RapidOCR(intra_op_num_threads=1, inter_op_num_threads=1))
            gate = WinGate()
            generation = self.capture_generation
            last_win = None
            while not self.win_stop.wait(.5):
                if not self.enabled or self.latest is None or time.monotonic() - self.frame_time > 8:
                    continue
                current = self.capture_generation
                if current != generation:
                    gate, generation = WinGate(), current
                try:
                    started = time.perf_counter()
                    result = reader.recognize(self.image())
                    if not self.enabled or current != self.capture_generation:
                        continue
                    accepted = gate.observe(result, table=self.table_visible)
                    if accepted:
                        last_win = {**accepted, 'id': str(time.time_ns()),
                                    'at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}
                    emit({'event': 'status', 'enabled': True, 'winPlayer': PLAYER,
                          'winLast': last_win, 'winCount': min(gate.count, 2),
                          'winScanMs': round((time.perf_counter() - started) * 1000, 1),
                          'winMessage': '結算已確認' if result else '等待本人和牌結算'})
                except Exception as error:
                    emit({'event': 'status', 'enabled': True, 'winMessage': '和牌辨識暫不可用：' + str(error)})
        except Exception as error:
            emit({'event': 'status', 'enabled': self.enabled, 'winMessage': '和牌辨識未啟動：' + str(error)})

    def stop_capture(self):
        self.capture_generation += 1
        if self.control:
            try:
                self.control.stop()
            except Exception:
                pass
        self.control = self.capture = None
        self.latest = None
        self.frame_time = 0
        self.table_visible = False

    async def select(self, hwnd):
        matches = [item for item in game_windows() if item['hwnd'] == int(hwnd)]
        if len(matches) != 1:
            raise ValueError('雀魂視窗已關閉或不唯一，請重新整理清單')
        self.enabled = False
        self.stop_capture()
        self.selected = matches[0]
        self.last_test = None
        self.require_cyan = False
        self.gate = RoundGate()
        generation = self.capture_generation
        capture = WindowsCapture(cursor_capture=False, draw_border=None, minimum_update_interval=CAPTURE_INTERVAL_MS, window_hwnd=int(hwnd))
        @capture.event
        def on_frame_arrived(frame, capture_control):
            if generation != self.capture_generation:
                capture_control.stop()
                return
            with self.lock:
                self.latest = frame.frame_buffer.copy()
                self.frame_time = time.monotonic()
        @capture.event
        def on_closed():
            if generation == self.capture_generation:
                self.enabled = False
                emit({'event': 'status', 'enabled': False, 'message': '雀魂視窗已關閉，保留最後局數'})
        self.capture = capture
        self.control = capture.start_free_threaded()
        await self.wait_frame()
        return self.selected

    async def wait_frame(self):
        start = time.monotonic()
        while self.latest is None:
            if time.monotonic() - start > 6:
                raise RuntimeError('尚未取得雀魂畫面，請還原遊戲視窗並停在牌桌')
            await asyncio.sleep(.06)

    def image(self):
        if self.latest is None:
            raise ValueError('請先選擇雀魂視窗')
        with self.lock:
            pixels = self.latest.copy()
        return Image.fromarray(pixels[:, :, [2, 1, 0, 3]], 'RGBA')

    def frame(self, format='JPEG'):
        image = self.image().convert('RGB')
        output = io.BytesIO()
        image.save(output, format=format, quality=88)
        return {'image': base64.b64encode(output.getvalue()).decode(), 'width': image.width, 'height': image.height, 'ageSeconds': round(time.monotonic() - self.frame_time, 2)}

    async def recognize_image(self, image):
        image = image.convert('RGB')
        # Resizing can turn the glowing 東 glyph into 秉 in grayscale.
        # Preserve the original color channels for an independent contrast read.
        variants = [('彩色', image), ('彩色對比', ImageOps.autocontrast(image)), ('灰階', ImageOps.autocontrast(image.convert('L')).convert('RGB'))]
        colors = np.asarray(image).astype('int16')
        red, green, blue = colors[:, :, 0], colors[:, :, 1], colors[:, :, 2]
        if float(((green > red + 18) & (blue > red + 14) & (green > 90) & (blue > 90)).mean()) > .025:
            cyan = np.clip(np.minimum(green - red, blue - red) * 3, 0, 255).astype('uint8')
            variants.append(('字色分離', Image.fromarray(255 - cyan).convert('RGB')))
        reads = []
        for variant_name, variant in variants:
            pixels = np.asarray(variant)[:, :, ::-1].copy()
            result, _ = self.model(pixels, use_det=False, use_cls=False, use_rec=True)
            text = ' '.join(item[0] for item in (result or []))
            confidence = min((float(item[1]) for item in (result or [])), default=0)
            reads.append({'language': 'RapidOCR / ' + variant_name, 'text': text, 'confidence': round(confidence, 4), 'round': parse_round(text) if confidence >= .7 else None})
        values = [item['round'] for item in reads if item['round']]
        unique = {json.dumps(item, sort_keys=True) for item in values}
        candidate = values[0] if len(unique) == 1 and len(values) >= 2 else None
        return {'round': candidate, 'label': round_label(candidate) if candidate else None, 'matches': len(values), 'confidence': min((item['confidence'] for item in reads if item['round']), default=0), 'reads': reads, 'message': '辨識一致' if candidate else '未讀到唯一局數，請縮小範圍後再試'}

    async def recognize_frame(self, image, calibrate=False):
        crop = image.crop(roi_box(image, self.roi))
        cyan_ratio = float(cyan_mask(crop).mean())
        obscured = {'round': None, 'label': None, 'matches': 0, 'reads': [], 'message': '中央局數被遮住，保留最後季節'}
        result = obscured if self.require_cyan and not calibrate and cyan_ratio < .02 else await self.recognize_image(crop)
        result['roiUsed'] = self.roi
        chosen_crop = crop
        if not result['round']:
            candidates = []
            for line, line_roi in nearby_text_lines(image, self.roi):
                read = await self.recognize_image(line)
                if read['round']:
                    read['roiUsed'] = line_roi
                    candidates.append((read, line))
            unique = {json.dumps(read['round'], sort_keys=True) for read, _ in candidates}
            if len(unique) == 1:
                result, chosen_crop = max(candidates, key=lambda item: item[0]['confidence'])
        if calibrate and result['round']:
            self.require_cyan = float(cyan_mask(chosen_crop).mean()) > .025
        return result

    async def recognize(self, calibrate=False):
        if not self.roi:
            raise ValueError('請先框選局數文字')
        if time.monotonic() - self.frame_time > 8:
            raise ValueError('遊戲畫面暫停更新，保留最後局數；請還原雀魂視窗')
        return await self.recognize_frame(self.image(), calibrate)

    async def command(self, name, payload):
        if name == 'probe':
            return {'languages': self.languages, 'windows': game_windows()}
        if name == 'windows':
            return game_windows()
        if name == 'select':
            return await self.select(payload['hwnd'])
        if name == 'frame':
            await self.wait_frame()
            return self.frame('PNG' if payload.get('format') == 'png' else 'JPEG')
        if name == 'configure':
            self.enabled = False
            self.roi = validate_roi(payload['roi'])
            self.last_test = None
            self.require_cyan = False
            self.gate = RoundGate()
            return {'roi': self.roi}
        if name == 'test':
            self.enabled = False
            self.last_test = await self.recognize(calibrate=True)
            return self.last_test
        if name == 'enable':
            if not self.last_test or not self.last_test['round']:
                raise ValueError('請先讓「測試辨識」成功，再啟用自動')
            self.enabled = True
            self.gate = RoundGate()
            return {'enabled': True}
        if name == 'pause':
            self.enabled = False
            self.gate = RoundGate()
            return {'enabled': False}
        raise ValueError('不支援的操作')

async def serve():
    reader = LocalReader()
    threading.Thread(target=reader.watch_wins, daemon=True).start()
    commands = queue.Queue()
    def read_stdin():
        for line in sys.stdin:
            try:
                commands.put(json.loads(line))
            except ValueError:
                pass
        commands.put({'cmd': 'shutdown'})
    threading.Thread(target=read_stdin, daemon=True).start()
    emit({'event': 'ready', 'languages': reader.languages})
    next_scan = 0
    try:
        while True:
            while not commands.empty():
                request = commands.get()
                if request.get('cmd') == 'shutdown':
                    return
                try:
                    result = await reader.command(request['cmd'], request.get('payload') or {})
                    emit({'id': request['id'], 'result': result})
                except Exception as error:
                    emit({'id': request.get('id'), 'error': str(error)})
            if reader.enabled and time.monotonic() >= next_scan:
                next_scan = time.monotonic() + SCAN_INTERVAL_SECONDS
                try:
                    scan_started = time.perf_counter()
                    result = await reader.recognize()
                    reader.table_visible = bool(result['round'])
                    scan_ms = round((time.perf_counter() - scan_started) * 1000, 1)
                    accepted = reader.gate.observe(result['round'])
                    emit({'event': 'status', 'enabled': True, 'label': result['label'], 'matches': result['matches'], 'count': reader.gate.count, 'scanIntervalMs': round(SCAN_INTERVAL_SECONDS * 1000), 'scanMs': scan_ms, 'roiUsed': result.get('roiUsed'), 'text': ' / '.join(item['text'] for item in result['reads'])[:250], 'message': '連續辨識中' if result['round'] else result['message']})
                    if accepted:
                        emit({'event': 'round', 'round': accepted, 'label': round_label(accepted)})
                except Exception as error:
                    reader.table_visible = False
                    reader.gate.observe(None)
                    emit({'event': 'status', 'enabled': True, 'count': 0, 'message': str(error)})
            await asyncio.sleep(.02)
    finally:
        reader.win_stop.set()
        reader.stop_capture()

if __name__ == '__main__':
    try:
        if len(sys.argv) == 3 and sys.argv[1] == '--image':
            async def test_image():
                reader = LocalReader()
                result = await reader.recognize_image(Image.open(sys.argv[2]))
                emit(result)
            asyncio.run(test_image())
        else:
            asyncio.run(serve())
    except Exception as error:
        emit({'event': 'fatal', 'message': str(error)})
        raise SystemExit(1)
