# 人工智慧應用學士學位學程系學會 發起人線上連署

給政大 AI 學程同學用手機簽連署書的網頁。拿到連結 → 填姓名、學號、系級、Email → 手寫簽名 → 送出，簽名會自動填進課外組格式的「發起人連署書」。

- 簽名頁：<https://frankfangcode.github.io/nccu-ai-petition/>
- 資料存在籌備團隊的 Google 試算表，**不在這個 repo 裡**。

## 運作方式

| 部分 | 檔案 | 說明 |
| --- | --- | --- |
| 簽名頁 | `index.html`、`style.css`、`app.js` | 靜態網頁，由 GitHub Pages 提供 |
| 設定 | `config.js` | 後端網址、目標人數、章程草案連結 |
| 後端 | `backend/Code.gs`、`backend/appsscript.json` | 綁在 Google 試算表上的 Apps Script，只有「這一份試算表」的權限 |

試算表有兩個分頁：

- **連署書**：課外組官方格式（系級、學號、姓名親簽，左右各 15 列），有人簽就填進下一格。超過 30 人會自動多一頁。
- **名單**：完整資料。同一個學號只能簽一次。

## 常用操作

- **印出或存成 PDF**：在試算表開「連署書」分頁 → 檔案 → 下載 → PDF，紙張選 A4、縮放選「符合寬度」。
- **刪掉某一筆**：在「名單」刪掉那一整列，再按選單「連署」→「依名單重排連署書」。
- **加上章程草案連結**：把公開連結填進 `config.js` 的 `charterUrl`。
- **修改後端**：改完 Apps Script 後，要在「部署 → 管理部署作業 → 編輯」選「新版本」，網址才會用到新的程式，而且網址不會變。

字型為 [LXGW WenKai TC](https://github.com/lxgw/LxgwWenkaiTC)（SIL OFL 1.1，見 `fonts/OFL.txt`），只收錄頁面用到的字。
