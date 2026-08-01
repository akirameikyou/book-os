# BOOK OS — Prototype 001

AI参照可能・日報保存サイト。
大量のAI対話・開発記録・日報・判断・発見を、**開発速度を落とさず**保存し、
後から人間とAIの双方が検索・参照できる状態にする。

> 設計原則: **Capture now, organize later.** 必須操作は「原文を貼る」「保存する」だけ。

---

## 使い方

1. サイトを開く。
2. 大きな入力欄にチャット全文などを貼る。
3. 「保存」を押す（`Ctrl`/`Cmd`+`Enter` でも保存）。
4. 後日「一覧・検索」でキーワード検索して元記録を開く。
5. 詳細画面から **Markdown書き出し** → `records/inbox/` に置けば Claude Code が読める。

任意項目（タイトル・プロジェクト・記録日・記録種別）は**未入力でOK**。
未入力時は ID・保存日時・推定タイトル・推定プロジェクト・推定種別・文字数・作成/更新日時・原文ハッシュを自動生成する。

## 構成（GitHub Pages 入口）

**入口はルートの `index.html` に統一**。ルートは `app/` へ即時リダイレクトし、
実体は `app/index.html`（+ ES Modules）。

```
book-os/
├─ index.html          ← 公開入口（app/ へリダイレクト）
├─ README.md / CLAUDE.md / .gitignore
├─ app/                ← アプリ本体（UIのみ・公開対象）
│  ├─ index.html  styles.css  main.js
│  ├─ storage.js  search.js   importExport.js  schema.js
├─ records/            ← 書き出した原文の置き場（.gitignore 済み・非公開）
│  ├─ inbox/ observed/ reviewed/ archive/
├─ exports/            ← 書き出し置き場（.gitignore 済み・非公開）
│  ├─ markdown/ json/ backup/
└─ docs/               ← SPEC / ARCHITECTURE / DATA_SCHEMA / OPERATING_RULES / CURRENT_STATE
```

## データ保存とプライバシー（重要）

- 記録の主保存は**ブラウザ内 IndexedDB**（DB名 `book-os`）。サーバー送信なし・端末内に残る。
- `records/` `exports/` は `.gitignore` 済み。**個人記録を公開リポジトリへ push しない**。
- 推奨: 公開 `book-os`（UIのみ）と、非公開の記録保管（別リポジトリ or ローカル）を分離。
- 公開版にサンプルを載せる場合は**架空データのみ**。

## ローカルで動かす

ES Modules を使うため `file://` の直接オープンでは動きません。簡易サーバーで開いてください。

```bash
cd book-os && python -m http.server 8000
# → http://localhost:8000/  (または /app/)
```

## Prototype 001 の範囲

**やること**: 保存 / 一覧 / 検索 / 詳細 / JSON・Markdown書き出し / バックアップ・復元 / Trash削除。
**やらないこと**: 自動書籍生成・PDF/EPUB・note投稿・有料販売・ユーザー登録・クラウド同期・AI API接続・複雑なタグ管理・自動公開・大規模分類体系。

詳細は [docs/SPEC.md](docs/SPEC.md) / 現状は [docs/CURRENT_STATE.md](docs/CURRENT_STATE.md)。
