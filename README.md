# 雀魂・四時 | Mahjong Season Overlay

直播用四季背景、風與花瓣轉場、局數控制面板。支援手動選局及 Windows 版雀魂視窗的本機 OCR 自動跟局數。

## 手動模式（無須 Python）

安裝 Node.js 22+，clone 或下載此專案後執行 `npm start`。

| 用途 | 本機網址 |
|---|---|
| 控制面板 | http://127.0.0.1:17863/ |
| OBS 底層背景 | http://127.0.0.1:17863/overlay.html?layer=background |
| OBS 頂層花瓣 | http://127.0.0.1:17863/overlay.html |
| 和牌特寫 | http://127.0.0.1:17863/win.html |
| 自動辨識設定 | http://127.0.0.1:17863/auto.html |

OBS 瀏覽器來源設定 1920 × 1080。底層背景在遊戲、角色與聊天室下方，風與花瓣在上方。東一至東二為春、東三至東四為夏、南一至南二為秋、南三至南四為冬。

## Windows 自動辨識（選用）

安裝 Python 3.13 與 PowerShell 7，於專案目錄執行：

```powershell
python -m venv .venv-auto
.\.venv-auto\Scripts\python.exe -m pip install -r requirements-auto.txt
$env:MAHJONG_PLAYER = '你的雀魂玩家名稱'
npm start
```

1. 開啟雀魂並進入牌桌或牌譜。
2. 在自動辨識設定頁選擇遊戲視窗、擷取畫面並框住中央局數文字。
3. 測試辨識正確後啟用自動跟局數。

局數採交叉確認及連續三次一致才同步。OCR 在本機執行，只讀取選定視窗，無遊戲操作。和牌特寫預設使用文字與 CSS 動畫，可另將自己的透明影片放在根目錄並命名為 `win.webm`。

## 驗證

- `python -m unittest test_auto.py` 測試局數解析與確認規則。
- `npm test` 測試和牌特寫的觸發、重複事件及暫停。
- 本機狀態與 OCR 校準設定首次使用時建立。玩家名稱由環境變數設定；實際辨識效果需在使用者的遊戲視窗中確認。
