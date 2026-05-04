# Penpot Integration Spike

## 目的

PlanningTool の UIデザインモードに Penpot を組み込めるかを確認する。
対象は「別タブや別ウィンドウに作業を逃がす」のではなく、PlanningTool 側のモード切替ヘッダを残したまま Penpot の編集体験を使い、画面ノードやプレビュー画像と連携できるか。

## 確認結果

### 1. Penpot エディタ単体を React コンポーネントとして組み込むのは難しい

Penpot のワークスペースは ClojureScript / shadow-cljs 製で、React/Vite 用の独立したコンポーネントとして公開されていない。
`frontend/src/app/main/ui/workspace.cljs` の `workspace-page*` は存在するが、ルーター、状態管理、チーム/ファイル/ページ UUID、権限、バックエンドRPC、永続化、worker/WASM などに依存している。

### 2. 通常の別ポート iframe はそのままだとブロックされる可能性が高い

配布用 nginx テンプレートに以下のヘッダがある。

```nginx
add_header X-Frame-Options SAMEORIGIN always;
```

PlanningTool が `http://localhost:5733`、Penpot が `http://localhost:9001` のように別ポートで動く場合は同一 origin ではないため、iframe 表示はブロックされる可能性が高い。

### 3. 回避するなら同一 origin 化が必要

候補は以下。

- Penpot 側の nginx に PlanningTool を同居させ、親画面も iframe 先も同じ origin にする。
- 逆に PlanningTool 側のサーバーで Penpot を同一 origin 配下にリバースプロキシする。ただし Penpot は root 前提のルーティングが強いため、サブパス運用は調整が必要。
- Penpot fork 側で `X-Frame-Options` を外す。ただしセキュリティ上はローカル専用・個人利用前提に限定した方がよい。

### 4. 連携データを持たせる仕組みはある

Penpot には plugin-data の保存処理があり、以下の単位で文字列メタデータを持たせられる。

- file
- page
- shape
- component
- color
- typography

PlanningTool 用の `componentType = screen | process | database` や、説明文、画面ノードIDなどはこの仕組みで保持できる可能性がある。

### 5. サムネイル・エクスポート系の口もある

Penpot には以下のRPC/プラグイン機能がある。

- `create-file`
- `get-file`
- `update-file`
- `get-file-object-thumbnails`
- `create-file-object-thumbnail`
- shape export
- file export

画面ノードのプレビュー画像に Penpot の frame/component を反映する余地はある。

## 2026-05-02 現在の確認結果

- ローカル Penpot は起動済み。PlanningTool の UIデザインモード内に Penpot workspace を iframe 表示するところまでは確認済み。
- ローカル検証用に、Penpot frontend の iframe 禁止ヘッダーを外し、`planningtool-bridge.js` を注入する方式を試している。
- Penpot 標準のログイン、チーム、ファイル一覧、テンプレート導線は PlanningTool の用途では不要。最終的には、UIデザインモードを開いたら対象ファイルの workspace へ直接入る状態を目指す。
- 画面ノードとの紐づけは未完成。PlanningTool 側の保存ボタン押下で、Penpot 内の選択オブジェクトURLも画像も取得できていない。
- Penpot の workspace URL をそのまま保存しても要件は満たさない。画面ノードに必要なのは、選択オブジェクトを後から開けるURLと、そのオブジェクトをレンダリングしたプレビュー画像。

## 未解決の検証点

1. iframe 内に注入した bridge が、実際に Penpot の現在状態へアクセスできているか。
2. 選択中オブジェクトIDをどの経路で取得できるか。
3. Penpot が生成する選択オブジェクトへのリンク、またはそれと同等に開けるURLをどう取得するか。
4. 同じ選択オブジェクトを `/api/export` などで PNG 化する正しい payload。
5. PlanningTool 側で、URL登録と画像保存の両方が成功したときだけ保存成功扱いにする実装。

## 次の検証手順

1. 保存ボタン押下時の bridge 応答を PlanningTool 画面に表示する。
   - bridge 読み込み成否
   - `$APP` 参照可否
   - 選択オブジェクトID
   - file-id / page-id / board-id
   - export API の status / error
2. Penpot 上で実際にオブジェクトを選択し、bridge から選択IDが取れるか確認する。
3. 選択IDが取れない場合は、Penpot の内部 store、イベント、DOM、またはプラグインAPI経由を調査する。
4. 選択IDが取れたら、同じセッションで `/api/export` の正しい呼び出しを確定する。
5. URLとPNGの両方を取得できた段階で、画面ノードの UIデザイン設定へ保存する。

## 現時点の判断

Penpot を「部品として React アプリに埋め込む」のは避ける。
検証を継続する価値があるのは、ローカル Penpot を PlanningTool の UIデザインモード内に表示し、選択オブジェクトのURLと画像を PlanningTool 側へ取り込む方向。
ただし、現時点では保存連携は未成立。次回は成功扱いの実装ではなく、失敗箇所を画面上で確認できる状態を先に作る。
