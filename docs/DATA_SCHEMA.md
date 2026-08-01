# DATA_SCHEMA — BOOK OS Prototype 001

## レコード（IndexedDB / JSON）

| フィールド | 型 | 説明 |
|---|---|---|
| `id` | string | `record-YYYYMMDD-NNNN`（NNNN=日次連番, 0埋め4桁）。 |
| `title` | string | タイトル。未入力時は原文先頭行から推定。 |
| `title_auto` | bool | 自動生成なら true。 |
| `project` | string | プロジェクト。未入力時は推定（既知名 or `unsorted`）。 |
| `project_auto` | bool | 自動推定なら true。 |
| `record_type` | string | 記録種別（`ai-dialogue` / `development-log` / `daily-report` / `handoff` / `research-note` / `thought-memo` / `note`）。 |
| `record_type_auto` | bool | 自動推定なら true。 |
| `created_at` | string | ISO-8601＋TZ（記録日）。 |
| `updated_at` | string | ISO-8601＋TZ（更新時刻）。 |
| `saved_at` | string | 実際に保存した時刻（並び替えの基準）。 |
| `status` | string | `inbox` / `observed` / `reviewed` / `selected` / `published` / `trash`。 |
| `privacy` | string | 既定 `private`。 |
| `ai_status` | string | 既定 `unprocessed`。 |
| `tags` | string[] | 既定 `[]`（002+）。 |
| `summary` | string | 既定 `""`（002+）。 |
| `decisions` | string[] | 既定 `[]`（002+）。 |
| `open_questions` | string[] | 既定 `[]`（002+）。 |
| `source_hash` | string | 原文ハッシュ `sha256:…`（不可時 `fnv1a:…`）。 |
| `char_count` | number | 原文の文字数（コードポイント基準）。 |
| `original` | string | **原文（不可侵領域）**。 |
| `revisions` | {at, previous}[] | 原文編集時の旧原文スナップショット（新しい順）。 |
| `ai_observation` | string | AI生成の観察（002+）。原文とは別領域。 |
| `human_review` | string | 人間の確認メモ。 |
| `schema_version` | number | 現行 `1`。 |

## Markdown 書き出し形式

YAML front-matter（`---` で囲う）＋3セクション。**原文とAI生成内容は明確に分離**する。

```markdown
---
id: record-20260801-0001
title: 自動生成タイトル
project: history-os
record_type: development-log
created_at: 2026-08-01T15:30:00+09:00
updated_at: 2026-08-01T15:30:00+09:00
status: inbox
privacy: private
ai_status: unprocessed
tags: []
summary: ""
decisions: []
open_questions: []
source_hash: "sha256:…"
---

## Original Record

ここに原文を保存する。

## AI Observation

未処理。

## Human Review

未確認。
```

> 依頼書の素の key: value 列挙に対し、標準的な YAML front-matter（`---`）で囲んでいる。
> パースが安定し、他OSシリーズのメモ形式とも揃うため。フィールド名・並び・3セクション構成は依頼書どおり。

## バックアップ形式（全件JSON）

```json
{
  "format": "book-os-backup",
  "version": 1,
  "exported_at": "…ISO…",
  "count": 12,
  "records": [ { …record… } ]
}
```
復元は `records` 配列、または素のレコード配列の両方を受け付ける（`id` と `original` を必須検証）。
