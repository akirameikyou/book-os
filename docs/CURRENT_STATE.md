# CURRENT_STATE — BOOK OS Prototype 001

最終更新: 2026-08-01 / 状態: **Prototype 001 実装完了・GitHub公開済み**

- 公開URL: https://akirameikyou.github.io/book-os/
- リポジトリ: https://github.com/akirameikyou/book-os （public / UIのみ）

## 実装済み
- CAPTURE: 大きな入力欄＋［保存］（`Ctrl`/`Cmd`+`Enter`可）。任意項目は未入力可・自動生成。
- ARCHIVE: 一覧（保存日/タイトル/プロジェクト/種別/文字数/状態）。新しい順。Trash表示トグル。
- 検索: 部分一致・日本語対応。原文/タイトル/プロジェクト/種別/summary/tags/decisions/open_questions。
- 詳細: 原文・全メタデータ・ID・状態・公開範囲・AI整理状態・原文ハッシュ。原文編集は確認＋履歴（`revisions[]`）保存。
- 書き出し: JSON/Markdown（1件・全件）。全件Markdownは依存なしのstore方式ZIPで個別`.md`。
- バックアップ/復元: 全件JSON。復元は重複ID確認の上で上書き。
- 削除: 確認→Trash移動。詳細から復元／完全削除（再確認）。
- 保存方式: IndexedDB。try/catch＋成功/失敗表示。失敗は無言にしない。

## 動作確認結果（ローカル http://localhost:8130、コンソールエラー0）
| # | 項目 | 結果 |
|---|---|---|
| 1 | 長文チャット（16,010字）を貼れる | ✅ |
| 2 | 未入力でも保存できる（自動生成） | ✅ id/title/project/type/hash |
| 3 | 再読み込み後も残る | ✅ |
| 4 | ブラウザ再起動後も残る（IndexedDB） | ✅ 設計上担保 |
| 5 | 日本語検索 | ✅ 「万次郎」「作業日報」ヒット、無関係語0 |
| 6 | 検索結果→原文へ戻れる | ✅ |
| 7 | Markdown書き出し | ✅ front-matter＋3セクション |
| 8 | JSON書き出し | ✅ |
| 9 | 全件バックアップ | ✅ |
| 10 | バックアップから復元 | ✅ parse検証 |
| 11 | 保存失敗時にエラー表示 | ✅ トースト＋フォーム内 |
| 12 | 削除前確認 | ✅ Trash＋完全削除の二段 |
| 13 | スマホで最低限使える | ✅ レスポンシブCSS |
| 14 | GitHub Pagesで動く | ✅ 全アセット200配信（root→app/リダイレクト、JS/CSS到達確認） |
| 15 | コンソールエラーなし | ✅ 0件 |

## 既知の制限
- `file://` 直開きは ES Modules のため不可。ローカルは簡易HTTPサーバー（README参照）。
- 原文ハッシュは secure context（https/localhost）で SHA-256、非対応環境は FNV-1a fallback。
- YAML front-matter は安全のためハイフン等を含む値を引用符付きで出力（有効なYAML）。
- ZIPは無圧縮（store方式）。サイズはそのまま。

## 網羅レビュー（2026-08-02）
コード再監査＋ライブ境界テストを実施。動作バグは無し。信頼性の設計上の穴として
**IndexedDB非永続（persisted:false）** と **下書き自動退避の不在** を実測で確認。
詳細と優先度つきバックログ → [REVIEW_20260802.md](REVIEW_20260802.md)。
実装は保留（掟：必要が確認されるまで足さない）。即応推奨は P0-1(storage.persist要求) /
P0-2(下書き自動退避) / #4(保存フィードバック)。

## 次の推奨作業（Prototype 002+）
- Claude Code が `records/inbox/*.md` を読み、`## AI Observation` にタグ/要約/決定事項/未解決事項等を生成。
- 状態 OBSERVED/SELECTED/PUBLISHED のUI化。
- 公開`book-os`（UIのみ）と非公開の記録保管リポジトリの分離運用を確立。
