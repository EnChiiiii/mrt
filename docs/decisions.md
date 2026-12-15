# 決策紀錄

每筆寫明：遇到什麼、怎麼處理、影響哪些站、怎麼改。

## 階段 0

### 共站資料要用合併代碼 TRTC_NTMC
- 遇到什麼：`TransferStations` 用 `TRTC` 或 `NTMC` 查詢都回 HTTP 400，訊息說只接受 `TRTC_NTMC`。
- 怎麼處理：下載腳本對這個資料集改用 `TRTC_NTMC`，存在 `data/raw/TRTC_NTMC/`。
- 影響：只用來交叉檢查轉乘站。實際能不能轉乘、轉乘幾分，以 `LineTransfer` 為準，因為共站資料缺「新埔↔新埔民生」。
- 怎麼改：`scripts/download.ts` 的 `SHARED_DATASETS`。

### 額外下載 StationOfRoute
- 遇到什麼：規格列的資料集沒有「各行駛路線的站序」，但判斷分岔（迴龍／蘆洲、小碧潭、新北投）需要它。
- 怎麼處理：一併下載 `StationOfRoute`。
- 怎麼改：`scripts/download.ts` 的 `DATASETS`。

### 待使用者決定（階段 1 版面確認時一起提出）
見 `docs/data-report.md` 第 8 節。
