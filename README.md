# 健身助理教練 (fitness_coach)

一個離線可用的個人健身 PWA：課表生成、訓練紀錄、飲食追蹤、進步圖表。

**正式網址：<https://purple0301.github.io/fitness-coach/>**（GitHub Pages，repo `Purple0301/fitness-coach`，push 到 main 就會自動更新）
沒有後端、沒有帳號、沒有建置流程 — 全部是靜態檔案，資料只存在你自己的裝置上。

## 快速開始（在電腦上跑）

ES modules 與 Service Worker 都不能用 `file://` 開啟，需要一個網頁伺服器：

```powershell
cd C:\Users\angus\fitness_coach
python -m http.server 8080
```

然後開 <http://localhost:8080>。

## 放到 iPhone 主畫面

Service Worker 需要 HTTPS（`localhost` 例外），所以要先部署到一個免費靜態空間：

| 方式 | 做法 |
| --- | --- |
| **Cloudflare Pages**（建議） | 建 repo → Pages 直接連 repo，build command 留空、output directory 填 `/` |
| **Netlify Drop** | 把整個資料夾拖到 <https://app.netlify.com/drop> |
| **GitHub Pages** | push 到 repo → Settings → Pages → 選 branch root |

部署完成後在 iPhone 上：

1. 用 **Safari** 打開網址（Chrome 版 iOS 不能加入主畫面 PWA）
2. 分享按鈕 → **加入主畫面**
3. 從主畫面啟動 → 全螢幕、無網址列，跟原生 App 一樣，離線也能開

> 想在同網段的 iPhone 上先試跑：`python -m http.server 8080 --bind 0.0.0.0`，
> 手機開 `http://<電腦IP>:8080`。純 HTTP 之下 Service Worker 不會註冊，
> 所以離線功能要等真的部署到 HTTPS 才會生效，其他功能都正常。

## 功能

| 分頁 | 內容 |
| --- | --- |
| **今日** | 今天該練哪一天、一鍵開始、逐組記錄重量/次數、自動休息計時（含震動）、體重快速記錄 |
| **課表** | 依目標／每週天數／可用器材自動生成分化課表，可隨時重新產生（不影響歷史紀錄） |
| **飲食** | TDEE 與三大營養素目標、快速加入常見食物、自訂品項、每日達成率與熱量組成 |
| **數據** | 每週訓練量、單一動作估算 1RM 進步曲線、各部位週組數、體重趨勢、熱量趨勢、PR 排行、訓練歷史 |

課表邏輯：2 天＝全身、3 天＝推/拉/腿、4 天＝上下肢、5 天＝部位分化、6 天＝推拉腿 ×2。
組數次數依目標調整（增肌 6-10 / 力量 3-6 / 減脂 8-12），總量再依訓練資歷縮放。

## 資料與備份

- 全部資料存在 `localStorage`，key 是 `fitcoach:v1`（上限約 5MB，以實際用量估算可放好幾年的紀錄）。
- **清除瀏覽器資料或換手機 = 資料消失。** 設定分頁有「匯出 JSON」，請定期備份。
- 匯入會覆蓋現有資料。

## 檔案結構

```
index.html              外殼：app bar、view 容器、底部分頁列
manifest.webmanifest    PWA 定義（standalone、圖示、主題色）
sw.js                   Service Worker：app shell 快取（改版時要 bump CACHE 常數）
css/styles.css          全部樣式，含 light/dark 變數與 iOS safe-area
js/store.js             localStorage 存取層（全部讀寫都走這裡）
js/exercises.js         動作資料庫（~60 個動作，含部位與器材標籤）
js/program.js           分化課表生成器 + 組數次數處方
js/nutrition.js         TDEE / 巨量營養素、訓練量、估算 1RM、PR、週組數
js/charts.js            零依賴 SVG 圖表（長條、折線、營養素堆疊）含 hover tooltip
js/app.js               各分頁畫面、路由與事件
tools/make_icons.py     產生 PWA 圖示（改品牌色或圖示時才需要重跑）
```

### 改版注意

`sw.js` 是 cache-first + 背景更新：改完程式後第一次載入還是舊版，第二次才會生效。
要立刻生效就把 `sw.js` 裡的 `CACHE = 'fitcoach-v3'` 往上加一號。

> 1.1 版（2026-11-26）移除了 AI 教練分頁。舊資料裡的 `chat` / `settings.keys` 欄位保留不動，不影響使用。

## 限制

- **只有本機儲存**，沒有跨裝置同步（架構上留了 `store.js` 這一層，之後要接 Supabase/Firebase 只改那個檔）。
- 沒有食物條碼掃描或食物資料庫，飲食要手動輸入（有 8 個常見食物快速鍵）。
- 不會讀取 Apple Health（那需要原生 App）。
- 動作示範影片、超級組、減量週（deload）目前都沒有。

## 免責聲明

本 App 提供一般健身與營養資訊，不能取代醫師、營養師或物理治療師的專業判斷。
有疾病、用藥、懷孕或身體不適時請先諮詢專業人員；訓練中出現胸痛、頭暈、關節銳痛請立即停止並就醫。
