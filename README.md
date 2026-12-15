# 台北捷運時刻表（手機網頁版）

點一下路線圖上的車站，立刻看到：這站的首末班車、時刻表，以及從這站到全路網各站的分鐘數。

- 範圍：北捷營運的所有路線（含新北投、小碧潭支線）和環狀線。不含機場捷運、輕軌、貓空纜車。
- 純前端網頁，沒有後端。時刻表事先轉成 JSON 放在網站裡，使用者開網頁時不會呼叫 TDX。
- 可以加到手機主畫面，離線也能查（PWA）。

## 在本機執行

需要 Node.js 24 以上。

```
npm install
npm run dev          # 只有這台電腦能開：http://localhost:5173
npm run dev:phone    # 同一個 Wi-Fi 的手機也能開：http://電腦的IP:5173
```

其他指令：

| 指令 | 做什麼 |
|---|---|
| `npm test` | 執行測試 |
| `npm run build` | 打包成 `dist/`（正式網站的檔案） |
| `npm run preview` | 在本機開啟打包後的版本（離線功能只在這個版本有作用） |
| `npm run check-secrets` | 檢查金鑰沒有進到 Git 歷史和打包結果（先執行 build） |
| `npm run lint` | 程式碼檢查 |

## 更新時刻表

1. 準備 TDX 金鑰：複製 `.env.example` 成 `.env`，填入 `TDX_CLIENT_ID` 和 `TDX_CLIENT_SECRET`。`.env` 不會進 Git，不要把金鑰放到別的地方。
2. 執行 `npm run update-data`。它會：
   - 重新下載 TDX 的路線、車站、時刻表、首末班車、班距、站間行車時間、轉乘時間（存在 `data/raw/`，不進 Git），以及行政院人事行政總處的辦公日曆（國定假日）。
   - 檢查資料（缺站、時間格式錯誤、時刻沒有遞增）。有問題就列出來，不會寫出任何檔案。
   - 寫出 `public/data/network.json`、`public/data/timetable.json`、`src/config/holidays.json`。
3. 執行 `npm test`，確認通過。
4. commit 後重新部署（見下方）。

只想重跑轉換、不重新下載：`npm run convert-data`。

每年政府公布下一年的辦公日曆後，把新的 CSV 網址加到 `scripts/download.ts` 的 `HOLIDAY_SOURCES`，再執行 `npm run update-data`。

## 部署

還沒部署。比較和步驟見 [`docs/deploy.md`](docs/deploy.md)。選 GitHub Pages 的話，推送到 GitHub 的 `main` 分支就會自動測試、打包、上線（`.github/workflows/deploy.yml`）。

## 資料來源

- 捷運路線、車站、時刻表、首末班車、班距、站間行車時間、轉乘時間：資料來源：交通部運輸資料流通服務平臺（TDX），https://tdx.transportdata.tw/ 。依 TDX 使用規範標示；規範的確切標示文字待驗證（TDX 網站的條款頁面無法自動讀取，請到網站上確認後修改這段與網頁底部的文字）。
- 國定假日：行政院人事行政總處「中華民國政府行政機關辦公日曆表」，政府資料開放平台 https://data.gov.tw/dataset/14718 。
- 路線圖是自己設計的簡化示意圖，不是北捷官方路線圖。

國定假日、跨年等特殊班次以營運單位公告為準。分鐘數是估計值，包含乘車與轉乘步行，不含等車時間。

## 專案結構

```
scripts/        下載與轉換資料
data/raw/       TDX 原始回應（不進 Git）
public/data/    網站使用的 JSON（進 Git）
src/lib/        時刻、營運日、最短路徑等純函式
src/components/ 畫面元件
docs/           資料探勘報告、決策紀錄、官網核對表等
```

- 規格：`CLAUDE.md`；進度：`PLAN.md`；做過的決定：`docs/decisions.md`。
