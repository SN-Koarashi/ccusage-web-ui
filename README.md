# ccusage 網頁儀表板

[ccusage](https://github.com/ccusage/ccusage) 的網頁儀表板：以「天 + 專案」檢視本機各 coding agent（Claude Code、Codex 等）的 token 用量與費用。使用 Next.js、Material UI（深色、Material 3 風格），支援繁體中文與英文。

專案以資料夾為單位：Claude Code 與 Codex 的用量會依專案資料夾拆分，同一個資料夾裡兩者的用量合併在同一個專案。其他 agent 目前無法拆分，歸在「(未歸屬)」。

設計與里程碑見 [PLAN.md](PLAN.md)。

## 本機執行

```bash
npm install
npm run dev        # http://localhost:3000
```

預設值來自環境變數（見 [.env.example](.env.example)）。在設定頁儲存的值會寫進 `DATA_DIR/settings.json`（預設 `./.data/settings.json`），並覆蓋對應的環境變數。

## 指令

| 指令 | 說明 |
|---|---|
| `npm run dev` | 開發伺服器 |
| `npm run build` / `npm start` | 正式版建置與啟動（`output: standalone`） |
| `npm run lint` | ESLint |
| `npm run typecheck` | 產生路由型別後執行 `tsc --noEmit` |
| `npm test` | 單元測試（vitest） |
| `npm run gen:tokens` | 依種子色重新產生 M3 色彩 token（需要 bun）：`npm run gen:tokens -- '#6750A4'` |

## API

- `GET /api/usage?since=YYYY-MM-DD&until=YYYY-MM-DD&refresh=1`：事實表（每列為 天 × agent × 專案 × 模型）與專案清單（每個專案列出用過的 agent，Codex 專案附真實路徑）。`refresh=1` 會略過伺服器快取，重新執行 ccusage。
- `GET /api/sessions?since=YYYY-MM-DD&until=YYYY-MM-DD`：Claude Code 的 session（與期間重疊者），和 `/api/usage` 共用同一份快照。
- `GET /api/sessions/<id>`：單一 session 的每次請求（token 數，無單次費用）。
- `GET /api/blocks`：Claude 5 小時計費區塊，含進行中區塊的消耗速率與預估。
- `GET /api/settings`、`PUT /api/settings`：讀取／儲存設定。PUT 傳 JSON patch，欄位設為 `null` 代表還原預設。
- `GET /api/health`：確認 ccusage 執行檔能正常執行。

## Docker 部署

```bash
cp .env.example .env    # 視需要修改；至少確認 HOST_UID / HOST_GID 等於 `id -u` / `id -g`
docker compose up -d --build
# 開啟 http://localhost:3000
```

- **只開放本機**：容器只發布在 `127.0.0.1:${CCUSAGE_WEB_PORT}`（預設 3000）。儀表板沒有登入機制，請勿改成對外開放。
- **讀取用量資料**：主機的家目錄以**唯讀**、相同路徑掛進容器，並設定 `HOME`。ccusage 用預設路徑就能找到所有 agent 的資料（`~/.claude`、`~/.codex`、`~/.gemini`、`~/.local/share/opencode` 等約 20 種）。
  - 不逐一掛載個別資料夾的原因：主機上不存在的資料夾，Docker 會自動建成 root 擁有的空資料夾。
  - 容器以 `HOST_UID:HOST_GID` 執行，才讀得到只有你能讀的檔案。
- **加固**：容器檔案系統唯讀、移除所有 capabilities、`no-new-privileges`。
- **可寫入的位置**：只有資料卷 `ccusage-web-data`（`/data/app`），存放設定頁儲存的 `settings.json` 和 ccusage 的價格快取。
- **價格**：預設線上抓取，容器需要能連外網；無法連外時設 `CCUSAGE_OFFLINE=true`。
- **時區**：`TZ` 預設 `Asia/Taipei`，決定「一天」從幾點開始算。
- **健康檢查**：`/api/health`，用 `docker compose ps` 查看狀態。

常用指令：

```bash
docker compose logs -f           # 看日誌
docker compose up -d --build     # 更新程式後重建
docker compose down              # 停止（保留設定）
docker compose down -v           # 停止並刪除設定資料卷
```
