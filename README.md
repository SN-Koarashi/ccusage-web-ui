# ccusage 網頁儀表板

[ccusage](https://github.com/ccusage/ccusage) 的網頁儀表板：以「天 + 專案」檢視本機各 coding agent（Claude Code、Codex 等）的 token 用量與費用。使用 Next.js、Material UI（深色、Material 3 風格），支援繁體中文與英文。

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

- `GET /api/usage?since=YYYY-MM-DD&until=YYYY-MM-DD&refresh=1`：事實表（每列為 天 × agent × 專案 × 模型）。`refresh=1` 會略過伺服器快取，重新執行 ccusage。
- `GET /api/sessions?since=YYYY-MM-DD&until=YYYY-MM-DD`：Claude Code 的 session（與期間重疊者），和 `/api/usage` 共用同一份快照。
- `GET /api/sessions/<id>`：單一 session 的每次請求（token 數，無單次費用）。
- `GET /api/blocks`：Claude 5 小時計費區塊，含進行中區塊的消耗速率與預估。
- `GET /api/settings`、`PUT /api/settings`：讀取／儲存設定。PUT 傳 JSON patch，欄位設為 `null` 代表還原預設。
- `GET /api/health`：確認 ccusage 執行檔能正常執行。

Docker 部署會在 M5 加入。
