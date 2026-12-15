# 部署方式比較：GitHub Pages 與 Cloudflare Pages

查詢日期：2026-12-15。**還沒有部署。**

## 結論

**建議用 GitHub Pages**，前提是你同意把這個專案的 GitHub repo 設成公開。

- 免費。你已經在用 Git，只要一個 GitHub 帳號。
- 推送到 GitHub 後會自動測試、打包、上線，設定檔已經寫好（`.github/workflows/deploy.yml`）。
- 公開 repo 不會洩漏金鑰：金鑰只在你電腦的 `.env`，不進 Git（`npm run check-secrets` 已檢查 Git 歷史和打包結果）。公開的只有程式和時刻表資料（本來就是公開資料）。

**如果 repo 要保持私人**，改用 Cloudflare Pages。GitHub 的免費方案不能從私人 repo 發布網站。

## 比較

| | GitHub Pages | Cloudflare Pages |
|---|---|---|
| 費用 | 免費 | 免費方案即可 |
| 私人 repo | 免費方案**不行**：「GitHub Free… the repository must be public」〔GitHub 說明文件〕。付費方案才可以，方案與價格待驗證 | 說明文件寫可以管理公開和私人 repo，但沒寫明免費方案是否適用（待驗證） |
| 流量 | 每月 100 GB 軟上限〔GitHub 說明文件〕 | 靜態檔案的請求免費，沒寫流量上限〔Cloudflare 說明文件〕 |
| 網站大小、檔案數 | 網站不超過 1 GB | 免費方案最多 20,000 個檔案，每檔最大 25 MiB |
| 每月部署次數 | 每小時 10 次軟上限（用 GitHub Actions 部署時不受此限） | 免費方案每月 500 次 |
| 自訂 HTTP 標頭 | 說明文件沒提到（待驗證） | 可以（`_headers` 檔） |
| 需要的帳號 | GitHub | Cloudflare（加上 GitHub，如果要自動部署） |
| 其他 | 不可用於商業用途 | Cloudflare 有一份「從 Pages 搬到 Workers」的指南，說 Workers 功能比較多；沒看到說 Pages 停用 |

這個網站約 11 個檔案、打包後不到 400 KB，兩邊的限制都遠遠用不到。

## GitHub Pages 的步驟（需要你自己登入操作）

1. 在 GitHub 建立新的 repo（例如 `mrt`），設成 Public。
2. 在本機把專案推上去（我可以幫你下指令，但推送前會先問你）：
   ```
   git remote add origin https://github.com/你的帳號/mrt.git
   git branch -M main
   git push -u origin main
   ```
3. 到 repo 的 Settings → Pages → Build and deployment → Source，選「GitHub Actions」。
4. 到 Actions 分頁等「部署到 GitHub Pages」跑完（約 1 分鐘），網址會是 `https://你的帳號.github.io/mrt/`。
5. 用手機打開，加到主畫面，開飛航模式再打開一次，確認離線可用。

網站用相對路徑打包（`vite.config.ts` 的 `base: './'`），放在 `/mrt/` 這種子目錄下也能正常運作。

## Cloudflare Pages 的步驟（如果選這個）

1. 註冊 Cloudflare 帳號，進入 Workers & Pages → 建立 → Pages → 連接 Git，選這個 repo。
2. 建置指令填 `npm run build`，輸出目錄填 `dist`，環境變數加 `NODE_VERSION=24`。
3. 部署完成後網址是 `https://專案名稱.pages.dev`。

## 更新時刻表後重新部署

1. 本機執行 `npm run update-data`（需要 `.env` 金鑰），會重新下載並轉換。
2. 看一下輸出有沒有錯誤，執行 `npm test`。
3. commit 並推送到 GitHub，網站會自動更新。
4. 使用者下次有網路時打開網頁，就會拿到新的時刻表（離線快取會自動換成新版本）。

## 來源

- 〔GitHub 說明文件〕https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits 、https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
- 〔Cloudflare 說明文件〕https://developers.cloudflare.com/pages/platform/limits/ （2026-11-28 更新）、https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/ （2026-11-30 更新）、https://www.cloudflare.com/plans/developer-platform/
