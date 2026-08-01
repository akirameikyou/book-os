# CLAUDE.md — BOOK OS Prototype 001

BOOK OSは、記録を増やすためのシステムではない。
**開発速度を落とさず、失われる記録を捕捉し、後から人間とAIが回収するためのシステム**である。
この原則を最優先で維持すること。

設計原則: **Capture now, organize later.** 今は保存する。整理は後から行う。

---

## Claude Code 基本原則（厳守）

1. `records/` 内の原文を勝手に削除・短縮・上書きしない。
2. AI要約と原文を**別領域**に保存する（Markdownの `## Original Record` と `## AI Observation` / `## Human Review` を混ぜない）。
3. 引用文を捏造しない。
4. 出典のない情報を事実として追加しない。
5. AI生成内容は**未確認**として扱う（`ai_status: unprocessed` / `Human Review: 未確認。`）。
6. `privacy: private` の記録を公開用データへ含めない。
7. GitHub Pagesへ公開するファイルと、非公開記録を分離する。
8. 保存失敗を無言で処理しない。必ずエラーを表示・記録する。
9. ユーザーの作業を増やす機能を安易に追加しない。
10. 新機能追加より、保存・回収の信頼性を優先する。

---

## この時点でできること / できないこと

- **できる**: capture（貼る→保存）、archive一覧、部分一致検索（日本語可）、記録詳細、原文編集（履歴付き）、
  JSON/Markdown書き出し（1件・全件）、全件バックアップ（JSON）、復元、Trash方式の削除。
- **やらない（Prototype 002以降）**: 外部AI API接続、自動書籍生成、PDF/EPUB、note投稿、
  有料販売、ユーザー登録、クラウド同期、複雑なタグ管理、自動公開、大規模分類体系。

## データの在り処

- 主保存は**ブラウザのIndexedDB**（DB名 `book-os`、object store `records`）。サーバーには送らない。
- Claude Codeが読むのは、ユーザーがアプリから書き出した `records/inbox/*.md`（各記録1ファイル）。
- Markdownの構造・スキーマは [docs/DATA_SCHEMA.md](docs/DATA_SCHEMA.md) を参照。

## Prototype 002 以降で Claude Code が生成する想定（未実装）

`records/inbox/*.md` を読み、`## AI Observation` 側にのみ書き込む:
タグ / プロジェクト分類 / 要約 / 決定事項 / 発見 / 転換点 / 未解決事項 / 引用候補 /
関連記録 / 書籍章候補 / 日報 / 引継ぎ書。**原文（`## Original Record`）は不可侵。**

## リポジトリ分離（重要）

- 公開: UIのみ（このリポジトリ）。`records/` `exports/` は `.gitignore` 済み。
- 非公開: 書き出した原文・日報・記録は別の**非公開**リポジトリまたはローカルで保管する。
- 公開版にサンプルを載せるときは**架空データのみ**。
