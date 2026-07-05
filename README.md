# PDF to Image Converter - 純前端 PDF 轉圖片工具

這是一個設計現代、極致精美且安全的純前端 PDF 轉圖片工具。

無需安裝任何 Node.js 依賴或啟動後端伺服器，直接在瀏覽器中運行。

## 🌟 特色功能

- **安全無憂**：完全在本地瀏覽器解析轉換，檔案不傳送至伺服器，隱私性 100%。
- **多檔案轉換**：支援同時拖曳上傳多個 PDF 檔案。
- **進度即時追蹤**：
  - **載入進度條**：使用 `FileReader` 監聽大檔案的本地載入/讀取進度。
  - **轉換進度條**：以頁為單位，即時顯示當前 PDF 已轉換的頁數比例。
- **高畫質輸出**：預設採用 2.0x 渲染比例，確保輸出的 PNG 圖片清晰銳利。
- **靈活下載**：
  - 單頁 PDF 或單頁轉換可直接下載為 `[檔名].png`。
  - 多頁 PDF 轉換完成後，支援在前端使用 `JSZip` 打包下載為 `[檔名].zip`。
  - 支援展開預覽面板，點選特定頁面下載單張圖片。
  - 支援「打包下載全部」一鍵下載所有已完成 PDF 的打包 zip。
- **極致視覺體驗**：採用深色模式底色配合毛玻璃（Glassmorphism）漸層發光卡片、流暢的微互動動畫與懸停回饋。

---

## 🚀 快速開始

1. 下載此專案所有檔案（`index.html`、`styles.css`、`app.js`）。
2. 在您的作業系統中，**直接雙擊 `index.html`** 檔案，即可在您的預設瀏覽器（推薦 Chrome、Edge、Safari、Firefox）中開啟並開始使用！
3. 您也可以將這些檔案部署到任何靜態網頁代管空間（例如 GitHub Pages、Vercel、Netlify）。

---

## 🛠️ 技術細節

本專案使用以下開源庫（均透過 cdnjs / unpkg CDN 載入）：
- **[PDF.js](https://mozilla.github.io/pdf.js/)** (v3.11.174) - Mozilla 出品的 PDF 解析與渲染庫。
- **[JSZip](https://stuk.github.io/jszip/)** (v3.10.1) - 用於在瀏覽器端打包圖片成 ZIP 壓縮檔。
- **[Lucide Icons](https://lucide.dev/)** - 提供現代、簡潔的向量圖示。

為了相容在 `file:///` 協議下直接開啟時的瀏覽器 Web Worker 跨域 (CORS) 限制，專案將 PDF.js 的 Worker 腳本以 `<script>` 同步方式載入，以提供最佳相容性。
