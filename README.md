# 故事鑑賞平台（Story Gallery Platform）

Internal Web Application，讓公司同事上傳四張故事圖片與一份 Excel，系統自動解析、匹配人物與故事，並生成兩種閱讀模式的故事預覽。

## 技術棧

- React 18 + TypeScript + Vite
- Firebase Authentication / Firestore / Storage
- SheetJS（`xlsx`，來自 SheetJS 官方 CDN 的 0.20.3）
- 前端 Canvas 做 16:9 裁切、1920px 縮放與 WebP 壓縮

## 本地開發

```bash
npm install
npm run dev
```

開發伺服器預設在 `http://localhost:5173`。Firebase 設定已放在 `src/firebase.ts`，並支援用 `.env` 覆蓋；可參考 `.env.example`。

## 登入

- Email：`Siuroma@kids.com`
- 初始密碼由 Firebase Authentication 管理，**沒有寫進前端程式碼或 Firestore**。

## 構建與測試

```bash
npm run typecheck
npm run build
npm run test:parser
```

`npm run test:parser` 會用一份模擬 PRD 結構的 Excel 驗證 Header 偵測、空白欄延續、起承轉合解析、圖片檔名解析與人物/故事匹配。

## Firebase 資料與儲存命名空間

為避免影響現有 Firebase 專案，本專案只使用以下獨立命名空間：

- Firestore：`story_gallery_stories`、`story_gallery_stories/{storyId}/history`、`story_gallery_config`
- Storage：`story-gallery/`

## Firebase Security Rules（重要）

**本專案不會自動修改你現有的 rules。** 倉庫內的 `firestore.rules` 已是你原有 Firestore 規則加上本專案 `story_gallery_*` 命名空間的完整合併版，可直接在 Firebase Console 貼上發布，或經 Firebase CLI 部署。

合併時做了兩件事，其餘原有規則一律原樣保留：

1. 新增 `isStoryGalleryAdmin()` 函數（沒有複用你原有的 `isAdmin()`，避免函數名稱衝突）。
2. 在你原有的 catch-all 上補了 `story_gallery_.*` 排除條件，讓新命名空間只受下方專用規則管理。

核心邏輯：

```text
isStoryGalleryAdmin() = request.auth != null
  && request.auth.token.email == "Siuroma@kids.com"
  && request.auth.token.email_verified == true
```

`storage.rules` 目前仍只有本專案的 `story-gallery/` 路徑；請把你原有的 Storage 規則貼給我，我再做同樣的「只追加、不覆蓋」合併。

## Firebase Hosting 部署

```bash
npm run build
firebase deploy --only hosting
```

部署前請自行確認：

1. Firebase Authentication 已建立 `Siuroma@kids.com` 帳號（初始密碼 `Siuroma`，正式上線前請更換為強密碼），且 **email 已驗證**（規則中的 `isAdmin()` 要求 `email_verified == true`，未驗證會無法讀寫資料）。
2. 已手動合併本專案的 Firestore / Storage 規則，且未覆蓋原有規則。
3. 現有 Firebase 資料不受影響（本專案使用獨立 Collection 與 Storage 路徑）。

## 主要頁面

- `/login`：Admin 登入
- `/`：首頁（分頁列表、Tag 篩選、編輯/評論/歷史/刪除）
- `/upload`：新增故事（四宮格圖片、Excel 解析、自動/手動匹配、段落對應、Tag）
- `/upload/:storyId`：編輯故事（差異比對、版本 +1、只重新上傳變更圖片）
- `/story/:storyId`：故事預覽（分段式 / 一覽式，本機切換不重新讀 Firestore）
