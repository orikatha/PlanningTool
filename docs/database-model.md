# PlanningTool Database Model

更新日: 2026-05-03

## 目的

PlanningTool内の「データベース」機能用のモデルです。
プロジェクト保存用DBではありません。

## 方針

- 実行環境は最終的にTauri + SQLiteを想定します。
- 1つのPlanningToolプロジェクト内に複数のDBを持てる形にします。
- すべてのDB、アセット、ノード紐づけは`planning_project_id`で分離します。
- 画像、音声、動画などの実体はプロジェクト配下のassetsディレクトリに置きます。
- SQLiteにはアセットのメタ情報と相対パスだけを保存します。

## 保存方法

現行のブラウザ版では、プロジェクト状態を`localStorage`へ保存します。
保存キーは`planningTool.project.v1:<プロジェクトファイルID>`です。
同じプロジェクトファイルIDを開いた時に、前回の続きとして復元します。
DB編集内容もプロジェクト内のDBノードとして保存されます。
開発サーバー実行時は、同じ内容を`.planningtool/projects/<プロジェクトファイルID>.json`にも保存します。
ブラウザを閉じて再アクセスした場合は、この状態ファイルから復元します。
ヘッダー左上のプロジェクトメニューから、新規作成、保存、読込を実行します。

Tauri化後はPlanningToolプロジェクト配下にSQLiteファイルを置きます。
例: `data/app.sqlite`

起動時にマイグレーションを適用します。
フロントは直接SQLを組み立てず、Tauri command経由でDB操作します。

アセット実体は同じプロジェクト配下の`assets/`へ保存します。
SQLiteには`assets.relative_path`だけを保存します。

プロジェクトを閉じる時は、SQLiteファイルとassetsディレクトリをプロジェクトファイル群として扱います。
JSON出力では、DB本体は必要に応じてエクスポート形式へ変換します。

## テーブル

### app_databases

PlanningTool内のDB本体です。
例: キャラクター、アイテム、画面素材、クエスト。

### db_fields

DBの列定義です。
Excel風の可変カラムを扱います。

対応予定の型:

- text
- number
- boolean
- image
- audio
- video
- reference
- enum
- date
- json

### db_records

DBの行です。
表示名、並び順、作成日時、更新日時を持ちます。

### db_cell_values

セル値です。
値の型ごとに保存先カラムを分けます。

単一参照は`value_ref_record_id`で扱います。
複数参照は`db_record_links`で扱います。

### db_record_links

複数レコード参照用の中間テーブルです。
参照順を`sort_order`で保持します。

### assets

画像、音声、動画、その他ファイルのメタ情報です。
実体はSQLiteに入れず、`relative_path`で参照します。

### node_db_bindings

ノード、ツリー項目、DB、レコード、フィールドの紐づけです。
画面ノードやDB参照ノードから、どのDB情報を使うかを保持します。

## 初期マイグレーション

`db/migrations/0001_app_database.sql`に定義します。
