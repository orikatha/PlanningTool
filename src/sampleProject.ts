import type { Project } from "./types";

export const sampleProject: Project = {
  project: {
    id: "casual-rpg",
    name: "カジュアルRPG",
    aspectRatio: "9:16",
    defaultLang: "ja",
    updatedAt: "2026-04-25T09:02:00.000Z",
  },
  nodes: [
    {
      id: "screen-splash",
      type: "screen",
      name: "スプラッシュ",
      icon: "🚀",
      image: "",
      aspectRatio: "9:16",
      memo: "起動直後。ロゴとローディングのみ。",
      tags: ["entry"],
      x: 80,
      y: 110,
      history: [
        { id: "h1", at: "2026-04-25 17:02", label: "ノード作成" },
      ],
      tree: [
        {
          id: "tree-splash-logo",
          type: "db",
          label: "ロゴ画像",
          ref: { db: "db-assets", recordId: "logo_main" },
        },
        {
          id: "tree-splash-next",
          type: "screen",
          label: "ロード完了後",
          ref: { node: "screen-title" },
        },
      ],
    },
    {
      id: "screen-title",
      type: "screen",
      name: "タイトル画面",
      icon: "🏠",
      image: "",
      aspectRatio: "9:16",
      memo: "ニュース、課金、設定への導線を集約する。",
      tags: ["main", "release"],
      x: 390,
      y: 120,
      history: [
        { id: "h2", at: "2026-04-25 17:09", label: "構成ツリー更新" },
      ],
      tree: [
        {
          id: "folder-menu",
          type: "folder",
          icon: "📁",
          label: "メニューウインドウ",
          children: [
            {
              id: "folder-purchase",
              type: "folder",
              icon: "🛒",
              label: "課金ボタン",
              children: [
                {
                  id: "tree-purchase-button",
                  type: "db",
                  label: "ボタン画像",
                  ref: { db: "db-assets", recordId: "btn_purchase" },
                },
                {
                  id: "tree-purchase-screen",
                  type: "screen",
                  label: "タップ時",
                  ref: { node: "screen-shop" },
                },
              ],
            },
            {
              id: "folder-news",
              type: "folder",
              icon: "📰",
              label: "ニュースボタン",
              children: [
                {
                  id: "tree-news-title",
                  type: "db",
                  label: "見出しテキスト",
                  ref: { db: "db-copy", recordId: "news_headline" },
                },
                {
                  id: "tree-news-screen",
                  type: "screen",
                  label: "タップ時",
                  ref: { node: "screen-news" },
                },
              ],
            },
            {
              id: "folder-login",
              type: "folder",
              icon: "🔐",
              label: "ログイン状態",
              children: [
                {
                  id: "tree-login-process",
                  type: "process",
                  label: "起動時に検証",
                  ref: { node: "process-login" },
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "screen-shop",
      type: "screen",
      name: "課金画面",
      icon: "💎",
      image: "",
      aspectRatio: "9:16",
      memo: "購入導線と年齢確認を含む。",
      tags: ["shop"],
      x: 240,
      y: 430,
      history: [
        { id: "h3", at: "2026-04-25 17:18", label: "ノード作成" },
      ],
      tree: [
        {
          id: "tree-product-banner",
          type: "db",
          label: "おすすめ商品バナー",
          ref: { db: "db-assets", recordId: "banner_starter_pack" },
        },
        {
          id: "tree-product-master",
          type: "db",
          label: "スターターパック",
          ref: { db: "db-products", recordId: "starter_pack" },
        },
      ],
    },
    {
      id: "screen-news",
      type: "screen",
      name: "ニュース一覧",
      icon: "📰",
      image: "",
      aspectRatio: "9:16",
      memo: "運営告知とイベント情報を並べる。",
      tags: ["liveops"],
      x: 560,
      y: 430,
      history: [
        { id: "h4", at: "2026-04-25 17:21", label: "ノード作成" },
      ],
      tree: [
        {
          id: "tree-news-thumb",
          type: "db",
          label: "イベントサムネイル",
          ref: { db: "db-assets", recordId: "thumb_spring_event" },
        },
      ],
    },
    {
      id: "process-login",
      type: "process",
      name: "ログイン検証",
      icon: "⚙️",
      memo: "トークン確認、セッション更新、失敗時のリトライ。",
      tags: ["auth"],
      x: 730,
      y: 145,
      history: [
        { id: "h5", at: "2026-04-25 17:23", label: "処理ノード作成" },
      ],
      tree: [
        { id: "proc-input", type: "folder", icon: "📥", label: "Input", children: [] },
        {
          id: "proc-process",
          type: "folder",
          icon: "⚙️",
          label: "Process",
          children: [
            {
              id: "proc-token",
              type: "db",
              label: "保存済みトークン",
              ref: { db: "virtual-user-input", recordId: "saved_auth_token" },
            },
          ],
        },
        {
          id: "proc-output",
          type: "folder",
          icon: "📤",
          label: "Output",
          children: [
            {
              id: "proc-session",
              type: "db",
              label: "セッション状態",
              ref: { db: "virtual-temp-data", recordId: "login_result" },
            },
          ],
        },
      ],
    },
    {
      id: "db-assets",
      type: "db",
      name: "アセット",
      icon: "🗂️",
      memo: "画面で直接使う画像、音声、動画。",
      tags: ["db"],
      x: 80,
      y: 420,
      history: [
        { id: "h6", at: "2026-04-25 17:34", label: "スキーマ更新" },
      ],
      schema: [
        { name: "名前", type: "text", required: true },
        { name: "種別", type: "enum", required: true, enum: ["image", "audio", "video"] },
        { name: "ファイル", type: "image", required: true, description: "プロジェクト内パスまたはURL" },
        { name: "備考", type: "text", required: false },
      ],
      records: [
        {
          id: "logo_main",
          fields: { 名前: "メインロゴ", 種別: "image", ファイル: "assets/logo_main.png", 備考: "透過PNG" },
          meta: { createdAt: "2026-04-25", updatedAt: "2026-04-25" },
        },
        {
          id: "btn_purchase",
          fields: { 名前: "課金ボタン", 種別: "image", ファイル: "assets/ui/btn_purchase.png", 備考: "" },
          meta: { createdAt: "2026-04-25", updatedAt: "2026-04-25" },
        },
        {
          id: "banner_starter_pack",
          fields: { 名前: "スターターパックバナー", 種別: "image", ファイル: "", 備考: "未入稿" },
          meta: { createdAt: "2026-04-25", updatedAt: "2026-04-25" },
        },
        {
          id: "thumb_spring_event",
          fields: { 名前: "春イベントサムネイル", 種別: "image", ファイル: "assets/news/spring_thumb.png", 備考: "" },
          meta: { createdAt: "2026-04-25", updatedAt: "2026-04-25" },
        },
      ],
    },
    {
      id: "db-copy",
      type: "db",
      name: "文言",
      icon: "✏️",
      memo: "UIテキスト、告知文、ラベル。",
      tags: ["db", "copy"],
      x: 745,
      y: 420,
      history: [
        { id: "h7", at: "2026-04-25 17:36", label: "DB追加" },
      ],
      schema: [
        { name: "キー", type: "text", required: true },
        { name: "日本語", type: "text", required: true },
        { name: "英語", type: "text", required: false },
      ],
      records: [
        {
          id: "news_headline",
          fields: { キー: "news_headline", 日本語: "春イベント開催中", 英語: "Spring event is live" },
          meta: { createdAt: "2026-04-25", updatedAt: "2026-04-25" },
        },
      ],
    },
    {
      id: "db-products",
      type: "db",
      name: "商品マスタ",
      icon: "📦",
      memo: "ストア商品定義。",
      tags: ["db", "commerce"],
      x: 410,
      y: 625,
      history: [
        { id: "h8", at: "2026-04-25 17:42", label: "DB追加" },
      ],
      schema: [
        { name: "商品名", type: "text", required: true },
        { name: "価格", type: "number", required: true },
        { name: "バナー", type: "reference", required: true, ref: "db-assets" },
      ],
      records: [
        {
          id: "starter_pack",
          fields: { 商品名: "スターターパック", 価格: 480, バナー: "ref:db-assets/banner_starter_pack" },
          meta: { createdAt: "2026-04-25", updatedAt: "2026-04-25" },
        },
      ],
    },
  ],
  edges: [],
};

export const virtualDbNames: Record<string, string> = {
  "virtual-user-input": "ユーザー入力",
  "virtual-temp-data": "一時データ",
};
