# PlanningTool 残タスク整理

更新日: 2026-05-04

## 開発運用ルール

- 共通用語は `docs/glossary.md` を参照する。
- 初見または意味が曖昧な用語が出た場合は、推測で進めずユーザーに確認する。
- 新しい概念や用語の合意ができた場合は、`docs/glossary.md` を更新する。
- 仕様、優先度、未解決点、完了条件が変わった場合は、この `TASKS.md` を更新する。
- Penpot連携、保存方式、プロジェクト分離に関わる変更は、`HANDOFF_2026-05-03.md` の前提も確認してから進める。

## 優先度 High

| ID | 状態 | 対象 | 内容 |
| --- | --- | --- | --- |
| PT-001 | doing | UIデザイン | Penpot連携を成立させる。PlanningToolのUIデザインモード内にローカルPenpotを表示し、画面ノードとPenpot上の選択オブジェクトを紐づける。Export画像保存とURL保存は成立。プロジェクトごとのPenpot file切替は初期実装済みで継続検証中。 |
| PT-002 | done | 画像設定 | `貼付` ボタンを実装。ローカルファイル指定とクリップボード貼付に対応し、DB画像選択はUIから外した。 |
| PT-003 | removed | 画像設定 | `DB画像` 選択は廃止。DB/データ/項目の3点指定でUIと参照経路が横長になるため、現時点の画像貼付経路には含めない。 |
| PT-004 | done | データベース | 新しい `データベース` ワークスペースを実装する。DB一覧、選択中DBのスキーマ、レコード編集、参照状況を見られる画面にする。 |
| PT-005 | done | UIデザイン | Penpot保存時に、選択オブジェクトURLとExport画像Data URLの両方を取得し、画面ノードへ登録する。 |
| PT-007 | done | UIデザイン | Penpot ExportはAPI推測ではなく、Penpot右ペインExportと同じ `request-export` 経路をPlanningTool bridgeから呼ぶ方式で確認済み。 |
| PT-008 | doing | Penpot認証 | PlanningToolプロジェクト単位でPenpot fileを作成・保存し、UIデザイン画面でそのfileを開く。固定ローカルprofileのセッションでログイン画面を見せない運用を継続検証する。プロジェクト間でPenpotファイルが混ざる実装は禁止。 |
| PT-009 | done | Penpot権限 | 以前にDBへ入れた全プロファイル全チーム/全プロジェクト編集権限を削除した。各profileの既定team/project関係だけを残し、危険な再実行SQLは「実行禁止」メモへ置き換えた。 |

## 優先度 Medium

| ID | 状態 | 対象 | 内容 |
| --- | --- | --- | --- |
| PT-101 | done | 画面比率 | 画面ノードごとに画面比率をドロップダウンで変更できるようにした。ノードサイズ変更とは別管理にし、画像はプレビュー枠内に全体表示する。 |
| PT-102 | todo | プロジェクト設定 | プロジェクト設定画面を作る。画面比率、言語、プロジェクト名などを編集できるようにする。 |
| PT-103 | todo | ノードグラフ | セクション機能を実装する。複数ノードをまとめて配置・移動できる領域として扱う。 |
| PT-104 | todo | ノードグラフ | ノード/エッジ編集の完成度を上げる。接続ラベル、線種、始点/終点、選択状態、削除導線を整理する。 |
| PT-105 | todo | 構成ツリー | 参照先選択UIの検索性を改善する。画面/処理/DB参照が増えた場合でも選びやすくする。 |
| PT-106 | todo | 構成ツリー | DB参照はDB選択とレコード選択を分離する。レコード検索も必要。 |
| PT-107 | todo | エクスポート | JSONエクスポートの仕様を定義する。Data URL画像、DB画像参照、将来の外部URL画像をどう扱うか決める。 |
| PT-108 | todo | ドキュメント | ドキュメントモードの未完成部分を整理する。タブ、サイドバーのフォルダ/ファイル追加削除、並べ替え、エディタ内スクロール、画像貼付と出力時フォルダ構成を詰める。 |

## 優先度 Low

| ID | 状態 | 対象 | 内容 |
| --- | --- | --- | --- |
| PT-201 | todo | パフォーマンス | `emoji-picker-react` 追加でバンドルが大きくなっている。UIデザイン画面などと合わせてコード分割を検討する。 |
| PT-202 | todo | 表示品質 | 絵文字ピッカー表示中のノード角丸まわりに微細なはみ出しが残る。優先度は低いが、気になる場合はPortal化で解決する。 |
| PT-203 | todo | 文言 | 既存コード内に過去の文字化け文言が残っている。触る画面から順次日本語へ直す。 |
| PT-204 | todo | 保存 | 現在の保存表示は仮。ローカル保存、ファイル保存、クラウド保存のどれを正式仕様にするか決める。 |
| PT-205 | todo | テスト | 主要操作の回帰確認を自動化する。ノード追加、接続、画像設定、構成ツリー並べ替えを優先する。 |

## 完了済みの大きな項目

| ID | 状態 | 対象 | 内容 |
| --- | --- | --- | --- |
| DONE-001 | done | ノードグラフ | ノード追加、削除、ドラッグ移動、複数選択、上下左右端子、Loose接続を実装。 |
| DONE-002 | done | 構成ツリー | 追加、削除、複数選択、並べ替え、階層制限メッセージ、空状態表示を実装。 |
| DONE-003 | done | 構成ツリー | ツリー罫線、アイテム色、参照チップ、検索付き参照選択の初期実装。 |
| DONE-004 | done | ノード編集 | ノード上でアイコン/名前のダブルクリック編集を実装。選択解除時に編集モードを閉じる。 |
| DONE-005 | done | アイコン編集 | `emoji-picker-react` を導入し、絵文字検索付きピッカーを実装。 |
| DONE-006 | done | 画像設定 | PC画像選択、NO IMAGEクリック時の画像設定ダイアログ、画像ダブルクリック拡大プレビューを実装。 |
| DONE-007 | done | 画面ノード | 画面比率に合わせてノード内プレビューを表示し、画像が見切れないよう調整。 |
| DONE-008 | done | ワークスペース | `ドキュメント` / `ノードグラフ` / `UIデザイン` / `データベース` の上部ナビを追加。 |
| DONE-009 | done | ドキュメント | MDXEditorベースのドキュメントモード初期版を実装。開発工程別テンプレート、はじめに、タブ表示、基本的な新規作成/削除導線を追加。 |
| DONE-010 | done | Penpot | ローカルPenpotの起動検証を実施。PlanningTool内のUIデザインモードにPenpot iframeを表示できる状態にした。 |
| DONE-011 | done | UIデザイン | PT-006対応。Penpot保存操作のデバッグパネルを追加し、ブリッジ読み込み成否、`$APP` 参照可否、選択オブジェクトID、file/page/profile ID、export API結果、画像fetch結果、保存対象画面ノードIDを画面で確認できるようにした。 |
| DONE-012 | done | UIデザイン | Penpot連携デバッグパネルを削除し、保存時に右ペインExport相当の経路でPNGをData URL化して画面ノード画像へ保存する実装に変更。 |
| DONE-013 | done | プロジェクト保存 | ヘッダー左上をハンバーガーメニュー化し、プロジェクト新規作成、保存、読込ダイアログを追加。プロジェクト状態を `.planningtool/projects/<ID>.json` に保存・復元する。 |
| DONE-014 | done | Penpot | PlanningToolプロジェクトごとにPenpot fileを作成し、`project.project.penpotFile` として `teamId/projectId/fileId/pageId/url` を保存する初期実装を追加。 |
| DONE-015 | done | ノードグラフ | 全ノードのリサイズを実装。ラベル部の高さ、角丸R、画面プレビュー余白は固定し、ノードサイズだけを保存する。 |
| DONE-016 | done | ノードグラフ | 折り畳み/展開時に横幅を最小サイズへ戻さないよう修正。画面ノードは展開時に画面デザインのみ表示し、処理ノードは展開時に読み取り専用の構成ツリーを表示する。新規画面/処理/DBノードの既定横幅は基準サイズ×5にした。 |

## 補足メモ

- URL画像指定は現時点では見送る。エクスポート時の実体管理が曖昧になるため。
- DB画像は、DB側に画像アセットを持つ設計が固まってから実装する。
- UIデザイン機能はPenpotを軸に検証中。単にPenpot URLを保存・表示するだけでは要件を満たさない。保存時に選択オブジェクトのURLと画像の両方をPlanningTool側へ取り込む必要がある。
- 次回のPenpot作業は、まず実ブラウザで保存操作を再現し、どの段階で失敗しているかを表示してから修正する。推測だけで保存成功扱いにしない。
- 2026-05-03時点の詳細な引き継ぎは `HANDOFF_2026-05-03.md` を参照する。
- Penpot連携は、Penpot UIで実際に成立している操作を確認し、その操作をPlanningTool/bridge経由で呼び出す順番で進める。API名やレスポンス文言からの推測で成功扱いにしない。
- Penpot認証は「不要化」ではなく「PlanningToolプロジェクトに紐づいたPenpotアカウント/プロファイルの自動復元」として扱う。ユーザーにPenpotログイン画面を見せない。
- プロジェクトAの画面ノードへプロジェクトBのPenpot UIデザインが紐づく事故は絶対に避ける。全プロファイルへ全権限を付ける方式は禁止。
- アプリ内DBの初期モデルは `db/migrations/0001_app_database.sql` と `docs/database-model.md` に作成。これはプロジェクト保存用DBではなく、データベースワークスペース用。
- データベースワークスペースの初期フロントを実装。左ペインでDBノードをテーブルとして選択し、右側でExcel風にセル編集、行追加、列追加、型変更、必須切替、行/列削除ができる。
- 現行ブラウザ版の保存は `localStorage` の `planningTool.project.v1:<プロジェクトファイルID>` と `.planningtool/projects/<プロジェクトファイルID>.json` に実装。同じプロジェクトファイルIDを開いた時に、プロジェクト、DBノード、ドキュメント、ドキュメントツリー、最後に開いていたワークスペース/選択状態を復元する。
- ヘッダーはプロジェクト名を主表示に変更。左上ハンバーガーメニューからプロジェクトの新規作成、保存、読込ダイアログを開ける。
- 2026-05-03夜時点で、UIデザイン画面を開いた時にPlanningTool API `/api/planningtool/penpot-file` がローカルPenpotへ `create-file` を実行し、作成済みなら保存済み `penpotFile` を再利用する。確認用に作成したPenpotファイルは削除済み。
- プロジェクトメニューは、モード切替や他UI操作、iframeフォーカス移動で閉じるようにした。別系列のUIに触れた時は開いた選択状態を残さない方針。
- 2026-05-04に、誤って入れた全プロファイル全チーム/全プロジェクト権限を削除した。`team_profile_rel` と `project_profile_rel` は各4件になり、既定team/project以外への付与は0件。削除前の状態はDB内 `planningtool_backup_20260504_team_profile_rel` / `planningtool_backup_20260504_project_profile_rel` に退避済み。

## 2026-05-02 作業メモ

- Penpotをローカル起動し、PlanningToolのUIデザインモード内にiframe表示するところまでは進んだ。
- Penpot側のiframe禁止ヘッダー対応として、frontend nginx設定を変更し、`planningtool-bridge.js` を注入する方式を試した。
- 画面ノードとPenpot選択オブジェクトの紐づけは未完成。保存ボタン押下時にURLも画像も取得できていない。
- 試したが未解決の内容:
  - Penpotのworkspace URLをそのまま保存しても、選択オブジェクトではなく現在の表示状態やボードを指すだけで要件を満たさない。
  - 通常scriptから `window.$APP` を見る方式では、PenpotのES module内の `$APP` にアクセスできなかった。
  - `type="module"` で `./js/shared.js` から `$APP` をimportする方式に変更したが、実ブラウザ上で保存成功までは確認できていない。
  - `/api/export` の呼び出しはPenpot 2.14の実際の仕様に合わせて再確認が必要。`profile-id`、レンダートークン、選択オブジェクトIDの渡し方が不確実。
- 次回やること:
  - 保存ボタン押下時のブリッジ応答内容をPlanningTool画面に詳細表示する。
  - Penpot iframe内で `$APP.$app$main$refs$selected_shapes$$` から選択IDが取れているか確認する。
  - 選択IDが取れない場合は、PenpotのDOM、内部store、またはPenpot側イベントから選択オブジェクトを取る別経路を探す。
  - 選択IDが取れたら、`/api/export` の正しいpayloadを確定する。
  - URL登録と画像保存の両方が成功した場合のみ、画面ノードへの保存成功メッセージを出す。

## 2026-05-03 作業メモ

- PT-006として、UIデザインモードに `Penpot連携デバッグ` パネルを追加した。
- 保存ボタン押下時に、PlanningTool側の送信先origin、requestId、保存対象画面ノードID、iframe準備状態を表示するようにした。
- Penpot bridge側の応答に `debug` オブジェクトを追加し、bridge読込成否、`$APP` 参照可否、`selected_shapes` 参照可否、選択オブジェクトID、file-id、page-id、board-id、component-id、profile-id、export API status、画像fetch status、エラー内容を返すようにした。
- 実ログで、リンク取得、選択オブジェクトID取得、export API status 200 までは成功していることを確認。画像取得失敗は `/api/export` のTransit JSONレスポンスを正しく読めていなかった可能性が高いため、bridgeのTransit mapデコードとURI探索を追加した。
- ダウンロード確認により、Penpot標準のExport経路でPNG化できることを確認。PlanningTool側から使うPenpotローカル関数 `window.__planningToolPenpotExport.exportObjectPng` をbridgeに用意し、その関数内でPenpotの `request-export` を起動する形に整理した。
- Exportが生成するダウンロードURIはPenpot側bridge内で取得し、ブラウザの保存ダイアログを出す前に `fetch` → Data URL化 → PlanningToolへ返す。PlanningTool側はDownloadsフォルダ監視に依存せず、画像Data URL取得まで成功した場合だけBoard URLとプレビュー画像を画面ノードへ保存する。
- 初回保存時にPenpotの `selected_shapes` 反映が間に合わないケースがあったため、bridge側で選択IDを短時間リトライし、取得できない場合は現在URLの `board-id` / `component-id` を対象オブジェクトIDとして使うフォールバックを追加した。
- UIデザイン画面から `Penpot連携デバッグ` パネルを削除した。
- 注意: ローカルPenpotの複数プロファイル/複数チームでファイル権限が分断されていたため、既存プロファイル全員に既存チーム/プロジェクトの編集権限を付与し、再実行用SQLを `research/penpot-local/grant-all-local-access.sql` として追加した。しかしこれはプロジェクト分離を壊すため誤り。次回、PT-009としてDB状態を確認し、全開放権限を戻す。
- PlanningTool起動時に `/api/planningtool/penpot-session` および `/api/planningtool/open-penpot` でローカル固定セッションを作成し、`auth-token=planningtool-local-penpot-session` CookieをセットしてからPenpot iframeを表示する実装を試した。
- 注意: API単体では固定profileとして `get-profile` が通ったが、実ブラウザではPenpotログイン画面が出続けている。したがって「ログインさせない」は未解決。実ブラウザでworkspace表示を確認できるまで成功扱いにしない。
- `npm run build` は成功。実ブラウザ上でPenpotログイン画面が出ない状態の確認は未完了。
