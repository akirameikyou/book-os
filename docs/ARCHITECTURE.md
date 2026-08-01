# ARCHITECTURE — BOOK OS Prototype 001

フレームワークなし。HTML + CSS + ES Modules。ビルド工程なし。GitHub Pages でそのまま動く。

## 入口
- `index.html`（ルート）→ `app/` へ即時リダイレクト（GitHub Pages 公開入口）。
- `app/index.html` がアプリ本体。`type="module"` で `app/main.js` を読み込む。

## モジュール構成
| ファイル | 役割 |
|---|---|
| `app/schema.js` | 記録スキーマ、ID採番規則、ISO時刻、原文ハッシュ（SHA-256 / FNV-1a fallback）、自動推定（title/project/type）、record factory。 |
| `app/storage.js` | IndexedDB 層（DB `book-os` / store `records`）。open/saveNew/put/get/getAll/hardDelete/count。全書き込みは try/catch＋明示エラー。 |
| `app/search.js` | 部分一致検索（日本語安全）、検索スニペット生成。 |
| `app/importExport.js` | Markdown生成（YAML front-matter＋3セクション）、JSON/Markdown書き出し、全件バックアップ、復元パース、依存なしの store方式ZIP writer（CRC-32付き）。 |
| `app/main.js` | UI制御（capture/archive/detail のルーティング、保存・検索・詳細・状態遷移・トースト）。 |
| `app/styles.css` | 静謐なテーマ。light/dark（prefers-color-scheme）対応、モバイル対応。 |

## データフロー
1. capture: textarea → `buildRecord()` → `hashText()` で source_hash → `saveNew()`（日次連番でID採番）→ IndexedDB。
2. archive: `getAll()` → status で絞り込み → `searchRecords()` → 新しい順に描画。
3. detail: `getRecord(id)` → 原文編集は確認ダイアログ＋`revisions[]` に旧原文を退避 → `putRecord()`。
4. export: レコード → `recordToMarkdown()` / JSON → Blob ダウンロード。全件MDは store方式ZIPで個別`.md`。
5. backup/restore: 全レコード（Trash含む）JSON → `parseBackup()` で検証 → `putRecord()` で復元。

## 保存の信頼性
- 書き込みは IDBRequest＋transaction 両方の完了/失敗を Promise 化し、失敗は必ずトースト＋フォーム内表示で通知。
- 保存成功後にのみ入力欄をクリア（保存前に消さない）。

## 将来拡張（002+）
status に OBSERVED/SELECTED/PUBLISHED を追加、`## AI Observation` へ Claude Code が生成物を書き込む前提。原文は不可侵。
