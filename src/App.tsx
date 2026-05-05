import {
  Background,
  ConnectionMode,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  NodeResizer,
  Position,
  ReactFlow,
  type Connection,
  type Edge as FlowEdge,
  type Node,
  type ReactFlowInstance,
} from "@xyflow/react";
import {
  BlockTypeSelect,
  BoldItalicUnderlineToggles,
  CreateLink,
  InsertImage,
  InsertTable,
  ListsToggle,
  MDXEditor,
  Separator,
  UndoRedo,
  headingsPlugin,
  imagePlugin,
  linkDialogPlugin,
  linkPlugin,
  listsPlugin,
  markdownShortcutPlugin,
  quotePlugin,
  tablePlugin,
  thematicBreakPlugin,
  toolbarPlugin,
} from "@mdxeditor/editor";
import BaseEmojiPicker, { EmojiStyle, Theme, type EmojiClickData } from "emoji-picker-react";
import {
  Clipboard,
  ClipboardList,
  Database,
  FileJson,
  FileText,
  GitBranch,
  FolderOpen,
  Menu,
  Palette,
  Pencil,
  Plus,
  Save,
  Search,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { sampleProject, virtualDbNames } from "./sampleProject";
import type {
  DbField,
  DbNode,
  DbRecord,
  EdgeLineStyle,
  EdgeMarker,
  FieldType,
  AspectRatio,
  ProcessNode,
  Project,
  ProjectEdge,
  ProjectNode,
  ScreenNode,
  TreeItem,
} from "./types";
import {
  calculateAssets,
  collectReferencedNodeIds,
  findNode,
  formatNodeTitle,
  getTree,
  isDbNode,
  isProcessNode,
  isScreenNode,
  summarizeTree,
  walkTree,
} from "./projectLogic";
import "@mdxeditor/editor/style.css";

type BoardNodeData = {
  project: Project;
  node: ProjectNode;
  referenceStats: { outgoing: number; incoming: number };
  selectedNodeIds: string[];
  onDeleteRequest: (id: string) => void;
  onUpdateNode: (id: string, patch: Partial<ProjectNode>) => void;
  onResizeNode: (id: string, width: number, height: number, x: number, y: number, commit: boolean) => void;
};

type DocumentAttachment = {
  id: string;
  fileName: string;
  dataUrl: string;
  mimeType: string;
};

type MarkdownDocument = {
  id: string;
  title: string;
  slug: string;
  markdown: string;
  attachments: DocumentAttachment[];
};

type DocumentTreeNode = {
  id: string;
  type: "root" | "folder" | "document";
  icon: string;
  title: string;
  documentId?: string;
  children?: DocumentTreeNode[];
};

const nodeTypeLabel: Record<ProjectNode["type"], string> = {
  screen: "画面",
  process: "処理",
  db: "DB",
  group: "グループ",
};

const tabLabels = ["基本情報", "構成ツリー", "遷移", "変更履歴"] as const;
const edgeLineStyles: { value: EdgeLineStyle; label: string }[] = [
  { value: "normal", label: "通常" },
  { value: "bold", label: "太" },
  { value: "dotted", label: "点線" },
];
const edgeMarkers: { value: EdgeMarker; label: string }[] = [
  { value: "none", label: "なし" },
  { value: "arrow", label: "矢印" },
];
const aspectRatioOptions: { value: AspectRatio; label: string }[] = [
  { value: "9:16", label: "9:16" },
  { value: "16:9", label: "16:9" },
  { value: "4:3", label: "4:3" },
  { value: "1:1", label: "1:1" },
];
const NODE_BASE_SIZE = 42;
const NODE_COLLAPSED_WIDTH = NODE_BASE_SIZE * 3;
const NODE_COLLAPSED_HEIGHT = NODE_BASE_SIZE;
const NODE_DEFAULT_WIDTH = NODE_BASE_SIZE * 5;
const NODE_SCREEN_EXPANDED_HEIGHT = NODE_BASE_SIZE * 5;
const NODE_PROCESS_EXPANDED_HEIGHT = NODE_BASE_SIZE * 5;
const NODE_DB_EXPANDED_HEIGHT = NODE_BASE_SIZE * 2;
const NODE_HEADER_HEIGHT = NODE_BASE_SIZE;
const SCREEN_PREVIEW_PADDING = 3;
const DEFAULT_NODE_SIZES: Record<ProjectNode["type"], { width: number; height: number }> = {
  screen: { width: NODE_DEFAULT_WIDTH, height: NODE_SCREEN_EXPANDED_HEIGHT },
  process: { width: NODE_DEFAULT_WIDTH, height: NODE_COLLAPSED_HEIGHT },
  db: { width: NODE_DEFAULT_WIDTH, height: NODE_COLLAPSED_HEIGHT },
  group: { width: NODE_COLLAPSED_WIDTH, height: NODE_COLLAPSED_HEIGHT },
};

const PENPOT_BASE_URL = "http://localhost:9001/";
const DEFAULT_PENPOT_WORKSPACE_URL =
  `${PENPOT_BASE_URL}#/workspace?team-id=81482da1-39ca-8019-8007-f47424dc949d` +
  "&file-id=81482da1-39ca-8019-8007-f4743b009423" +
  "&page-id=e67aa85d-1524-80e6-8007-f4745092645e" +
  "&board-id=9a8e7a3a-30a6-80fb-8007-f47a204a0f10" +
  "&layout=layers";
const PENPOT_SCREEN_URLS_STORAGE_KEY = "planningTool.penpot.screenUrls";
const PENPOT_LAST_URL_STORAGE_KEY = "planningTool.penpot.lastUrl";
const DEFAULT_PROJECT_FILE_ID = sampleProject.project.id;
const LAST_PROJECT_FILE_ID_STORAGE_KEY = "planningTool.project.lastFileId";
const PLANNING_PROJECT_STORAGE_KEY_PREFIX = "planningTool.project.v1";
const PROJECT_FILES_ENDPOINT = "/api/planningtool/project-files";
const PENPOT_FILE_ENDPOINT = "/api/planningtool/penpot-file";
const PENPOT_ORIGIN = new URL(PENPOT_BASE_URL).origin;
const PENPOT_LOCAL_SESSION_COOKIE = "auth-token=planningtool-local-penpot-session; path=/; max-age=604800; SameSite=Lax";
const PENPOT_LINK_REQUEST_TIMEOUT_MS = 20000;
const PENPOT_BRIDGE_VERSION = "20260503-object-id-wait-url-fallback";

type PenpotBridgeDebug = {
  bridgeLoaded?: boolean;
  bridgeVersion?: string;
  appAvailable?: boolean;
  selectedRefAvailable?: boolean;
  requestId?: string;
  receivedAt?: string;
  selectedObjectId?: string | null;
  selectedReadAttempts?: number | null;
  urlObjectId?: string | null;
  objectId?: string | null;
  objectSource?: string | null;
  href?: string | null;
  fileId?: string | null;
  pageId?: string | null;
  boardId?: string | null;
  componentId?: string | null;
  profileId?: string | null;
  exportAttempted?: boolean;
  exportStatus?: number | null;
  exportOk?: boolean;
  exportContentType?: string | null;
  exportError?: string | null;
  exportImageUri?: string | null;
  exportFilename?: string | null;
  exportMtype?: string | null;
  exportResourceUri?: string | null;
  exportDialogRequested?: boolean;
  rightPaneExportRequested?: boolean;
  exportButtonText?: string | null;
  exportRawHead?: string | null;
  imageFetchStatus?: number | null;
  imageFetchOk?: boolean;
  previewDataUrlBytes?: number | null;
  linkError?: string | null;
  previewError?: string | null;
  fatalError?: string | null;
};

type PenpotDebugState = {
  status: "未実行" | "確認中" | "応答あり" | "タイムアウト" | "エラー";
  message: string;
  requestedAt?: string;
  respondedAt?: string;
  requestId?: string;
  targetOrigin: string;
  frameReady: boolean;
  saveTargetScreenId?: string;
  saveTargetScreenName?: string;
  normalizedUrl?: string | null;
  previewSaved?: boolean;
  bridge?: PenpotBridgeDebug;
};

type StoredPlanningProject = {
  version: 1;
  project: Project;
  documents: Record<string, MarkdownDocument>;
  documentTreeRoot: DocumentTreeNode;
  penpotScreenUrls?: Record<string, string>;
  lastPenpotUrl?: string;
  selectedDocumentId?: string;
  selectedDocumentTreeNodeId?: string;
  openDocumentIds?: string[];
  selectedNodeId?: string;
  selectedNodeIds?: string[];
  selectedEdgeId?: string | null;
  workspace?: WorkspaceName;
  tab?: string;
  selectedDatabaseId?: string;
};

type WorkspaceName = "document" | "board" | "uiDesign" | "database";

type ProjectFileSummary = {
  id: string;
  name: string;
  updatedAt: string;
};

type PenpotFileBinding = NonNullable<Project["project"]["penpotFile"]>;

function readLastProjectFileId() {
  if (typeof window === "undefined") return DEFAULT_PROJECT_FILE_ID;
  const stored = window.localStorage.getItem(LAST_PROJECT_FILE_ID_STORAGE_KEY);
  return stored && /^[a-zA-Z0-9_-]+$/.test(stored) ? stored : DEFAULT_PROJECT_FILE_ID;
}

function getPlanningProjectStorageKey(projectFileId = readLastProjectFileId()) {
  return `${PLANNING_PROJECT_STORAGE_KEY_PREFIX}:${projectFileId}`;
}

function getPlanningProjectFileEndpoint(projectFileId: string) {
  return `/api/planningtool/project-state/${encodeURIComponent(projectFileId)}`;
}

function normalizePenpotWorkspaceUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed, PENPOT_BASE_URL);
    const base = new URL(PENPOT_BASE_URL);
    if (url.origin !== base.origin || !url.hash.startsWith("#/workspace")) return null;

    const queryIndex = url.hash.indexOf("?");
    if (queryIndex < 0) return null;

    const params = new URLSearchParams(url.hash.slice(queryIndex + 1));
    if (!params.get("team-id") || !params.get("file-id") || !params.get("page-id")) return null;

    return `${PENPOT_BASE_URL}${url.hash}`;
  } catch {
    return null;
  }
}

function readStoredPenpotScreenUrls() {
  if (typeof window === "undefined") return {};

  try {
    const raw = window.localStorage.getItem(PENPOT_SCREEN_URLS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(parsed).flatMap(([id, url]) => {
        if (typeof url !== "string") return [];
        const normalized = normalizePenpotWorkspaceUrl(url);
        return normalized ? [[id, normalized]] : [];
      }),
    );
  } catch {
    return {};
  }
}

function normalizePenpotScreenUrls(value: unknown) {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).flatMap(([id, url]) => {
      if (typeof url !== "string") return [];
      const normalized = normalizePenpotWorkspaceUrl(url);
      return normalized ? [[id, normalized]] : [];
    }),
  );
}

function getProjectPenpotUrl(project: Project) {
  return project.project.penpotFile?.url && normalizePenpotWorkspaceUrl(project.project.penpotFile.url)
    ? project.project.penpotFile.url
    : DEFAULT_PENPOT_WORKSPACE_URL;
}

function getNodeSize(node: ProjectNode) {
  const fallback = DEFAULT_NODE_SIZES[node.type];
  return {
    width: Math.max(NODE_COLLAPSED_WIDTH, typeof node.width === "number" ? node.width : fallback.width),
    height: Math.max(NODE_COLLAPSED_HEIGHT, typeof node.height === "number" ? node.height : fallback.height),
  };
}

function normalizeNodeForDisplay(node: ProjectNode): ProjectNode {
  const size = getNodeSize(node);
  const aspectRatio = isScreenNode(node) && aspectRatioOptions.some((option) => option.value === node.aspectRatio)
    ? node.aspectRatio
    : "9:16";
  return {
    ...node,
    width: size.width,
    height: size.height,
    ...(isScreenNode(node) ? { aspectRatio } : {}),
  } as ProjectNode;
}

function getAspectRatioValue(aspectRatio: AspectRatio) {
  const [width, height] = aspectRatio.split(":").map(Number);
  return width / height;
}

function getFittedScreenPreviewSize(node: ScreenNode, nodeSize = getNodeSize(node)) {
  const availableWidth = Math.max(1, nodeSize.width - SCREEN_PREVIEW_PADDING * 2);
  const availableHeight = Math.max(1, nodeSize.height - NODE_HEADER_HEIGHT - SCREEN_PREVIEW_PADDING * 2);
  const aspect = getAspectRatioValue(node.aspectRatio);
  const widthBasedHeight = availableWidth / aspect;

  if (widthBasedHeight <= availableHeight) {
    return { width: availableWidth, height: widthBasedHeight };
  }

  return { width: availableHeight * aspect, height: availableHeight };
}

function getExpandedNodeHeight(node: ProjectNode, nodeSize = getNodeSize(node)) {
  const defaultExpandedHeight = isScreenNode(node)
    ? NODE_SCREEN_EXPANDED_HEIGHT
    : isProcessNode(node)
      ? NODE_PROCESS_EXPANDED_HEIGHT
      : isDbNode(node)
        ? NODE_DB_EXPANDED_HEIGHT
        : nodeSize.height;
  return Math.max(nodeSize.height, defaultExpandedHeight);
}

function readStoredPenpotLastUrl() {
  if (typeof window === "undefined") return DEFAULT_PENPOT_WORKSPACE_URL;

  const stored = window.localStorage.getItem(PENPOT_LAST_URL_STORAGE_KEY);
  return stored ? normalizePenpotWorkspaceUrl(stored) ?? DEFAULT_PENPOT_WORKSPACE_URL : DEFAULT_PENPOT_WORKSPACE_URL;
}

const initialDocuments: Record<string, MarkdownDocument> = {
  "getting-started": {
    id: "getting-started",
    title: "はじめに",
    slug: "getting-started",
    attachments: [],
    markdown: "# はじめに\n\nこのドキュメントには、PlanningToolの使い方と、ドキュメント機能で整理しておくべき内容をまとめます。\n\n## 書く予定のこと\n\n- ノードグラフ、UIデザイン、データベース、ドキュメントの役割\n- AIに開発を依頼するときの推奨手順\n- 各テンプレートに何を書くべきか\n- 画像貼り付けとエクスポート時のファイル構成\n- 作業中に迷ったときの判断ルール\n",
  },
  "phase-planning": { id: "phase-planning", title: "企画", slug: "planning", attachments: [], markdown: "# 企画\n\nこの工程では、AIに開発を依頼するときの前提になる目的、対象ユーザー、作りたい体験を整理します。\n" },
  "project-overview": { id: "project-overview", title: "プロジェクト概要", slug: "project-overview", attachments: [], markdown: "# プロジェクト概要\n\n## 目的\n\n\n## 対象ユーザー\n\n\n## 主要機能\n\n\n## 作らないもの\n\n" },
  "core-experience": { id: "core-experience", title: "コア体験・目的", slug: "core-experience", attachments: [], markdown: "# コア体験・目的\n\n## 最も重要な体験\n\n\n## ユーザーが達成したいこと\n\n\n## 成功条件\n\n" },
  "reference-research": { id: "reference-research", title: "競合・参考調査", slug: "reference-research", attachments: [], markdown: "# 競合・参考調査\n\n| 名称 | 参考点 | 避けたい点 |\n| --- | --- | --- |\n|  |  |  |\n" },
  "phase-requirements": { id: "phase-requirements", title: "要件", slug: "requirements", attachments: [], markdown: "# 要件\n\nAIが実装判断に迷わないように、必要な機能と制約を明文化します。\n" },
  "user-needs": { id: "user-needs", title: "ユーザー要求", slug: "user-needs", attachments: [], markdown: "# ユーザー要求\n\n## ユーザーが困っていること\n\n\n## 期待する操作\n\n\n## 優先度\n\n" },
  "functional-requirements": { id: "functional-requirements", title: "機能要件", slug: "functional-requirements", attachments: [], markdown: "# 機能要件\n\n| ID | 要件 | 優先度 | 備考 |\n| --- | --- | --- | --- |\n| FR-001 |  |  |  |\n" },
  "non-functional-requirements": { id: "non-functional-requirements", title: "非機能要件", slug: "non-functional-requirements", attachments: [], markdown: "# 非機能要件\n\n## 性能\n\n\n## 保存・復元\n\n\n## ブラウザ対応\n\n\n## アクセシビリティ\n\n" },
  "phase-design": { id: "phase-design", title: "設計", slug: "design", attachments: [], markdown: "# 設計\n\n画面、データ、状態、連携の設計をまとめます。\n" },
  "screen-design": { id: "screen-design", title: "画面設計", slug: "screen-design", attachments: [], markdown: "# 画面設計\n\n## 画面一覧\n\n\n## 主要画面\n\n\n## 操作フロー\n\n" },
  "node-design": { id: "node-design", title: "ノード設計", slug: "node-design", attachments: [], markdown: "# ノード設計\n\n## ノード種別\n\n\n## 接続ルール\n\n\n## 編集ルール\n\n" },
  "database-design": { id: "database-design", title: "データベース設計", slug: "database-design", attachments: [], markdown: "# データベース設計\n\n## DB一覧\n\n\n## スキーマ\n\n\n## 参照関係\n\n" },
  "state-save-design": { id: "state-save-design", title: "状態・保存仕様", slug: "state-save-design", attachments: [], markdown: "# 状態・保存仕様\n\n## 保存対象\n\n\n## 復元ルール\n\n\n## エクスポート形式\n\n" },
  "phase-ai-dev": { id: "phase-ai-dev", title: "AI開発指示", slug: "ai-development", attachments: [], markdown: "# AI開発指示\n\nAIに作業を依頼するときのルール、優先順位、禁止事項をまとめます。\n" },
  "implementation-rules": { id: "implementation-rules", title: "実装ルール", slug: "implementation-rules", attachments: [], markdown: "# 実装ルール\n\n## 技術スタック\n\n\n## コーディング方針\n\n\n## 禁止事項\n\n" },
  "prompt-policy": { id: "prompt-policy", title: "プロンプト方針", slug: "prompt-policy", attachments: [], markdown: "# プロンプト方針\n\n## 依頼時に必ず含める情報\n\n\n## 判断を任せる範囲\n\n\n## 確認が必要な範囲\n\n" },
  "known-limitations": { id: "known-limitations", title: "未実装・制約", slug: "known-limitations", attachments: [], markdown: "# 未実装・制約\n\n| 項目 | 状態 | メモ |\n| --- | --- | --- |\n|  |  |  |\n" },
  "phase-test": { id: "phase-test", title: "テスト", slug: "test", attachments: [], markdown: "# テスト\n\n確認観点と受け入れ条件をまとめます。\n" },
  "test-perspectives": { id: "test-perspectives", title: "テスト観点", slug: "test-perspectives", attachments: [], markdown: "# テスト観点\n\n## 基本操作\n\n\n## データ保存\n\n\n## 画面表示\n\n\n## 例外系\n\n" },
  "acceptance-criteria": { id: "acceptance-criteria", title: "受け入れ条件", slug: "acceptance-criteria", attachments: [], markdown: "# 受け入れ条件\n\n- [ ] \n- [ ] \n- [ ] \n" },
  "phase-release": { id: "phase-release", title: "リリース", slug: "release", attachments: [], markdown: "# リリース\n\n公開前の確認事項と変更履歴を整理します。\n" },
  "release-check": { id: "release-check", title: "リリースチェック", slug: "release-check", attachments: [], markdown: "# リリースチェック\n\n- [ ] ビルドが通る\n- [ ] 主要操作を確認した\n- [ ] 既知の制約を記録した\n" },
  "changelog": { id: "changelog", title: "変更履歴", slug: "changelog", attachments: [], markdown: "# 変更履歴\n\n| 日付 | 変更 | メモ |\n| --- | --- | --- |\n|  |  |  |\n" },
};

const documentTree: DocumentTreeNode = {
  id: "documents-root",
  type: "root",
  icon: "📁",
  title: "ドキュメント",
  children: [
    { id: "doc-getting-started", type: "document", icon: "📄", title: "はじめに", documentId: "getting-started" },
    { id: "folder-planning", type: "folder", icon: "💡", title: "企画", documentId: "phase-planning", children: [
      { id: "doc-project-overview", type: "document", icon: "📄", title: "プロジェクト概要", documentId: "project-overview" },
      { id: "doc-core-experience", type: "document", icon: "📄", title: "コア体験・目的", documentId: "core-experience" },
      { id: "doc-reference-research", type: "document", icon: "📄", title: "競合・参考調査", documentId: "reference-research" },
    ] },
    { id: "folder-requirements", type: "folder", icon: "🧭", title: "要件", documentId: "phase-requirements", children: [
      { id: "doc-user-needs", type: "document", icon: "📄", title: "ユーザー要求", documentId: "user-needs" },
      { id: "doc-functional-requirements", type: "document", icon: "📄", title: "機能要件", documentId: "functional-requirements" },
      { id: "doc-non-functional-requirements", type: "document", icon: "📄", title: "非機能要件", documentId: "non-functional-requirements" },
    ] },
    { id: "folder-design", type: "folder", icon: "📝", title: "設計", documentId: "phase-design", children: [
      { id: "doc-screen-design", type: "document", icon: "📄", title: "画面設計", documentId: "screen-design" },
      { id: "doc-node-design", type: "document", icon: "📄", title: "ノード設計", documentId: "node-design" },
      { id: "doc-database-design", type: "document", icon: "📄", title: "データベース設計", documentId: "database-design" },
      { id: "doc-state-save-design", type: "document", icon: "📄", title: "状態・保存仕様", documentId: "state-save-design" },
    ] },
    { id: "folder-ai-dev", type: "folder", icon: "🤖", title: "AI開発指示", documentId: "phase-ai-dev", children: [
      { id: "doc-implementation-rules", type: "document", icon: "📄", title: "実装ルール", documentId: "implementation-rules" },
      { id: "doc-prompt-policy", type: "document", icon: "📄", title: "プロンプト方針", documentId: "prompt-policy" },
      { id: "doc-known-limitations", type: "document", icon: "📄", title: "未実装・制約", documentId: "known-limitations" },
    ] },
    { id: "folder-test", type: "folder", icon: "🧪", title: "テスト", documentId: "phase-test", children: [
      { id: "doc-test-perspectives", type: "document", icon: "📄", title: "テスト観点", documentId: "test-perspectives" },
      { id: "doc-acceptance-criteria", type: "document", icon: "📄", title: "受け入れ条件", documentId: "acceptance-criteria" },
    ] },
    { id: "folder-release", type: "folder", icon: "🚀", title: "リリース", documentId: "phase-release", children: [
      { id: "doc-release-check", type: "document", icon: "📄", title: "リリースチェック", documentId: "release-check" },
      { id: "doc-changelog", type: "document", icon: "📄", title: "変更履歴", documentId: "changelog" },
    ] },
  ],
};

function isStoredPlanningProject(value: unknown): value is StoredPlanningProject {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<StoredPlanningProject>;
  return (
    candidate.version === 1 &&
    !!candidate.project &&
    Array.isArray(candidate.project.nodes) &&
    Array.isArray(candidate.project.edges) &&
    !!candidate.documents &&
    typeof candidate.documents === "object" &&
    !!candidate.documentTreeRoot &&
    typeof candidate.documentTreeRoot === "object"
  );
}

function getDefaultDatabaseId(project: Project, storedId?: string) {
  const dbs = project.nodes.filter(isDbNode);
  if (storedId && dbs.some((db) => db.id === storedId)) return storedId;
  return dbs[0]?.id ?? "";
}

function getDefaultSelectedNodeId(project: Project, storedId?: string) {
  if (storedId && project.nodes.some((node) => node.id === storedId)) return storedId;
  return project.nodes.find(isScreenNode)?.id ?? project.nodes[0]?.id ?? "";
}

function getDefaultSelectedNodeIds(project: Project, storedIds: string[] | undefined, fallbackId: string) {
  const nodeIds = new Set(project.nodes.map((node) => node.id));
  const selected = Array.isArray(storedIds) ? storedIds.filter((id) => nodeIds.has(id)) : [];
  if (selected.length) return selected;
  return fallbackId ? [fallbackId] : [];
}

function getDefaultDocumentId(documents: Record<string, MarkdownDocument>, storedId?: string) {
  if (storedId && documents[storedId]) return storedId;
  return documents["project-overview"] ? "project-overview" : Object.keys(documents)[0] ?? "";
}

function getDefaultDocumentTreeNodeId(root: DocumentTreeNode, storedId?: string) {
  if (storedId && findDocumentTreeNodeById(root, storedId)) return storedId;
  return findDocumentTreeNode(root, "project-overview")?.node.id ?? root.children?.[0]?.id ?? root.id;
}

function getDefaultOpenDocumentIds(documents: Record<string, MarkdownDocument>, storedIds: string[] | undefined, fallbackId: string) {
  const openIds = Array.isArray(storedIds) ? storedIds.filter((id) => documents[id]) : [];
  if (openIds.length) return openIds;
  return fallbackId ? [fallbackId] : [];
}

function getDefaultWorkspace(value?: WorkspaceName) {
  return value === "document" || value === "board" || value === "uiDesign" || value === "database" ? value : "board";
}

function getDefaultSelectedEdgeId(project: Project, storedId?: string | null) {
  if (storedId && project.edges.some((edge) => edge.id === storedId)) return storedId;
  return null;
}

function normalizeStoredPlanningProject(state: StoredPlanningProject): StoredPlanningProject {
  const selectedNodeId = getDefaultSelectedNodeId(state.project, state.selectedNodeId);
  const selectedDocumentId = getDefaultDocumentId(state.documents, state.selectedDocumentId);
  const penpotScreenUrls = normalizePenpotScreenUrls(state.penpotScreenUrls);
  const lastPenpotUrl = typeof state.lastPenpotUrl === "string"
    ? normalizePenpotWorkspaceUrl(state.lastPenpotUrl) ?? getProjectPenpotUrl(state.project)
    : getProjectPenpotUrl(state.project);

  return {
    ...state,
    project: {
      ...state.project,
      nodes: state.project.nodes.map(normalizeNodeForDisplay),
    },
    penpotScreenUrls,
    lastPenpotUrl,
    selectedDocumentId,
    selectedDocumentTreeNodeId: getDefaultDocumentTreeNodeId(state.documentTreeRoot, state.selectedDocumentTreeNodeId),
    openDocumentIds: getDefaultOpenDocumentIds(state.documents, state.openDocumentIds, selectedDocumentId),
    selectedNodeId,
    selectedNodeIds: getDefaultSelectedNodeIds(state.project, state.selectedNodeIds, selectedNodeId),
    selectedEdgeId: getDefaultSelectedEdgeId(state.project, state.selectedEdgeId),
    workspace: getDefaultWorkspace(state.workspace),
    tab: state.tab && typeof state.tab === "string" ? state.tab : "構成ツリー",
    selectedDatabaseId: getDefaultDatabaseId(state.project, state.selectedDatabaseId),
  };
}

function readStoredPlanningProject(projectFileId = readLastProjectFileId()): StoredPlanningProject {
  const fallback = normalizeStoredPlanningProject({
      version: 1,
      project: {
        ...sampleProject,
        project: { ...sampleProject.project, id: projectFileId },
      },
      documents: initialDocuments,
      documentTreeRoot: documentTree,
    });

  if (typeof window === "undefined") return fallback;

  try {
    const raw = window.localStorage.getItem(getPlanningProjectStorageKey(projectFileId));
    if (!raw) throw new Error("No saved project");
    const parsed = JSON.parse(raw) as unknown;
    if (!isStoredPlanningProject(parsed)) throw new Error("Invalid saved project");
    return normalizeStoredPlanningProject(parsed);
  } catch {
    return fallback;
  }
}

function EmojiPicker({
  onSelect,
  className = "",
}: {
  onSelect: (emoji: string) => void;
  className?: string;
}) {
  return (
    <div className={`emoji-picker-shell ${className}`} onMouseDown={(event) => event.preventDefault()}>
      <BaseEmojiPicker
        height={320}
        width={300}
        theme={Theme.LIGHT}
        emojiStyle={EmojiStyle.NATIVE}
        previewConfig={{ showPreview: false }}
        searchPlaceholder="絵文字を検索"
        skinTonesDisabled
        lazyLoadEmojis
        onEmojiClick={(emoji: EmojiClickData, event) => {
          event.stopPropagation();
          onSelect(emoji.emoji);
        }}
      />
    </div>
  );
}

function createId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function createProjectFileId(name: string) {
  const ascii = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return ascii || `project-${Date.now().toString(36)}`;
}

function createInitialStoredPlanningProject(name: string, projectFileId: string): StoredPlanningProject {
  return normalizeStoredPlanningProject({
    version: 1,
    project: {
      ...sampleProject,
      project: {
        ...sampleProject.project,
        id: projectFileId,
        name,
        updatedAt: new Date().toISOString(),
      },
    },
    documents: initialDocuments,
    documentTreeRoot: documentTree,
    workspace: "document",
  });
}

function BoardNode({ data }: { data: BoardNodeData }) {
  const node = data.node;
  const isSelected = data.selectedNodeIds.includes(node.id);
  const initialNodeSize = getNodeSize(node);
  const hasExpandableDetails = isScreenNode(node) || isProcessNode(node) || isDbNode(node);
  const [detailsOpen, setDetailsOpen] = useState(() => hasExpandableDetails && initialNodeSize.height > NODE_COLLAPSED_HEIGHT);
  const [editingField, setEditingField] = useState<"icon" | "name" | null>(null);
  const [draft, setDraft] = useState("");
  const [resizePreview, setResizePreview] = useState<{ width: number; height: number } | null>(null);
  const iconInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const nodeSize = resizePreview ?? getNodeSize(node);
  const screenPreviewSize = isScreenNode(node) ? getFittedScreenPreviewSize(node, nodeSize) : null;

  useEffect(() => {
    if (!editingField) return;
    const input = editingField === "icon" ? iconInputRef.current : nameInputRef.current;
    const timer = window.setTimeout(() => {
      input?.focus();
      input?.select();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [editingField]);

  useEffect(() => {
    if (isSelected || !editingField) return;
    setEditingField(null);
    setDraft("");
  }, [isSelected, editingField]);

  function startEdit(field: "icon" | "name", event: MouseEvent<HTMLElement>) {
    event.preventDefault();
    event.stopPropagation();
    setEditingField(field);
    setDraft(field === "icon" ? (node.icon ?? "") : node.name);
  }

  function commitEdit() {
    if (!editingField) return;
    if (editingField === "icon") {
      const icon = Array.from(draft.trim()).slice(0, 1).join("");
      if (icon !== (node.icon ?? "")) {
        data.onUpdateNode(node.id, { icon: icon || undefined } as Partial<ProjectNode>);
      }
    } else {
      const name = draft.trim() || "新規ノード";
      if (name !== node.name) {
        data.onUpdateNode(node.id, { name } as Partial<ProjectNode>);
      }
    }
    setEditingField(null);
  }

  function cancelEdit() {
    setEditingField(null);
    setDraft("");
  }

  function selectIcon(icon: string) {
    data.onUpdateNode(node.id, { icon } as Partial<ProjectNode>);
    setEditingField(null);
    setDraft("");
  }

  function handleEditKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      commitEdit();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      cancelEdit();
    }
  }

  function toggleDetails(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    const nextOpen = !detailsOpen;
    setDetailsOpen(nextOpen);
    data.onResizeNode(
      node.id,
      nodeSize.width,
      nextOpen ? getExpandedNodeHeight(node, nodeSize) : NODE_COLLAPSED_HEIGHT,
      node.x,
      node.y,
      true,
    );
  }

  return (
    <div className={`board-node board-node-${node.type} ${isSelected ? "is-selected" : ""}`}>
      <NodeResizer
        isVisible={isSelected}
        minWidth={NODE_COLLAPSED_WIDTH}
        minHeight={NODE_COLLAPSED_HEIGHT}
        lineClassName="node-resize-line"
        handleClassName="node-resize-handle"
        onResize={(_, params) => {
          setResizePreview({ width: params.width, height: params.height });
          data.onResizeNode(node.id, params.width, params.height, params.x, params.y, false);
        }}
        onResizeEnd={(_, params) => {
          setResizePreview(null);
          data.onResizeNode(node.id, params.width, params.height, params.x, params.y, true);
        }}
      />
      <Handle id="right" type="source" position={Position.Right} className="node-handle node-handle-right" />
      <Handle id="left" type="source" position={Position.Left} className="node-handle node-handle-left" />
      <Handle id="top" type="source" position={Position.Top} className="node-handle node-handle-top" />
      <Handle id="bottom" type="source" position={Position.Bottom} className="node-handle node-handle-bottom" />
      <div className="board-node-head">
        {editingField === "icon" ? (
          <span
            className="node-icon-edit-wrap nodrag"
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
          >
            <input
              ref={iconInputRef}
              className="node-icon-edit"
              value={draft}
              maxLength={4}
              onChange={(event) => setDraft(Array.from(event.target.value).slice(0, 1).join(""))}
              onBlur={commitEdit}
              onKeyDown={handleEditKeyDown}
            />
            <EmojiPicker className="node-emoji-picker" onSelect={selectIcon} />
          </span>
        ) : (
          <span
            className="emoji node-editable"
            title="アイコンをダブルクリックで編集"
            onDoubleClick={(event) => startEdit("icon", event)}
          >
            {node.icon}
          </span>
        )}
        {editingField === "name" ? (
          <input
            ref={nameInputRef}
            className="node-name-edit nodrag"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commitEdit}
            onKeyDown={handleEditKeyDown}
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
          />
        ) : (
          <span
            className="node-name node-editable"
            title="名前をダブルクリックで編集"
            onDoubleClick={(event) => startEdit("name", event)}
          >
            {node.name}
          </span>
        )}
        {hasExpandableDetails ? (
          <button
            className={`node-expand-button ${detailsOpen ? "is-open" : ""}`}
            title={detailsOpen ? "詳細を閉じる" : "詳細を開く"}
            aria-label={detailsOpen ? "詳細を閉じる" : "詳細を開く"}
            onClick={toggleDetails}
          >
            ・ｽE・ｽE・ｽE
          </button>
        ) : (
          <span className="node-head-spacer" />
        )}
      </div>
      {isScreenNode(node) && detailsOpen ? (
        <div className="screen-preview-wrap">
          <div
            className="screen-preview"
            style={{
              width: screenPreviewSize?.width ?? nodeSize.width,
              height: screenPreviewSize?.height ?? nodeSize.height,
            }}
          >
            {node.image ? <img src={node.image} alt="" /> : <span>[ No Image ]</span>}
          </div>
        </div>
      ) : null}
      {isDbNode(node) && detailsOpen ? (
        <div className="db-reference-summary">
          <span title="このDBが参照している数">↗ <strong>{data.referenceStats.outgoing}</strong></span>
          <span title="このDBが参照されている数">↙ <strong>{data.referenceStats.incoming}</strong></span>
        </div>
      ) : null}
      {isProcessNode(node) && detailsOpen ? (
        <ReadOnlyTreeRows items={node.tree} project={data.project} />
      ) : null}
    </div>
  );
}

const nodeTypes = { boardNode: BoardNode };

function getNodeReferenceStats(project: Project, targetNode: ProjectNode) {
  const collectAnyReferencedNodeIds = (node: ProjectNode) => {
    const ids = new Set<string>();
    if (isScreenNode(node) || isProcessNode(node)) {
      walkTree(node.tree, (item) => {
        if (item.ref?.node) ids.add(item.ref.node);
        if (item.ref?.db) ids.add(item.ref.db);
      });
    }
    if (isDbNode(node)) {
      for (const field of node.schema) {
        if (field.type === "reference" && field.ref) ids.add(field.ref);
      }
    }
    return ids;
  };
  const outgoing = collectAnyReferencedNodeIds(targetNode).size;
  const incoming = project.nodes.reduce((count, node) => {
    if (node.id === targetNode.id) return count;
    return collectAnyReferencedNodeIds(node).has(targetNode.id) ? count + 1 : count;
  }, 0);
  return { outgoing, incoming };
}

function makeFlowNodes(
  project: Project,
  selectedNodeIds: string[],
  onDeleteRequest: (id: string) => void,
  onUpdateNode: (id: string, patch: Partial<ProjectNode>) => void,
  onResizeNode: (id: string, width: number, height: number, x: number, y: number, commit: boolean) => void,
): Node<BoardNodeData>[] {
  return project.nodes.map((node) => {
    const size = getNodeSize(node);
    return {
      id: node.id,
      type: "boardNode",
      position: { x: node.x, y: node.y },
      style: { width: size.width, height: size.height },
      data: {
        project,
        node,
        referenceStats: getNodeReferenceStats(project, node),
        selectedNodeIds,
        onDeleteRequest,
        onUpdateNode,
        onResizeNode,
      },
    };
  });
}

function makeFlowEdges(project: Project, selectedEdgeId: string | null): FlowEdge[] {
  const edges: FlowEdge[] = [];
  const nodeIds = new Set(project.nodes.map((node) => node.id));

  for (const node of project.nodes) {
    if (isScreenNode(node) || isProcessNode(node)) {
      walkTree(node.tree, (item) => {
        if (item.type === "screen" && item.ref?.node && nodeIds.has(item.ref.node)) {
          edges.push({
            id: `transition-${node.id}-${item.id}`,
            source: node.id,
            target: item.ref.node,
            sourceHandle: "right",
            targetHandle: "left",
            label: item.label,
            type: "smoothstep",
            markerEnd: { type: MarkerType.ArrowClosed },
            className: "edge-transition",
          });
        }
        if (item.type === "process" && item.ref?.node && nodeIds.has(item.ref.node)) {
          edges.push({
            id: `process-${node.id}-${item.id}`,
            source: node.id,
            target: item.ref.node,
            sourceHandle: "right",
            targetHandle: "left",
            label: item.label,
            type: "smoothstep",
            markerEnd: { type: MarkerType.ArrowClosed },
            className: "edge-process",
          });
        }
        if (item.type === "db" && item.ref?.db && nodeIds.has(item.ref.db) && !virtualDbNames[item.ref.db]) {
          edges.push({
            id: `data-${node.id}-${item.id}`,
            source: node.id,
            target: item.ref.db,
            sourceHandle: "right",
            targetHandle: "left",
            label: item.label,
            type: "smoothstep",
            markerEnd: { type: MarkerType.ArrowClosed },
            className: "edge-data",
          });
        }
      });
    }

    if (isDbNode(node)) {
      for (const field of node.schema) {
        if (field.type === "reference" && field.ref && nodeIds.has(field.ref)) {
          edges.push({
            id: `schema-${node.id}-${field.name}`,
            source: node.id,
            target: field.ref,
            sourceHandle: "right",
            targetHandle: "left",
            label: field.name,
            type: "smoothstep",
            markerEnd: { type: MarkerType.ArrowClosed },
            className: "edge-schema",
          });
        }
      }
    }
  }

  for (const edge of project.edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) continue;
      edges.push({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: edge.sourceHandle ?? undefined,
        targetHandle: edge.targetHandle ?? undefined,
        label: edge.label,
        type: "smoothstep",
      markerStart: edge.startMarker === "arrow" ? { type: MarkerType.ArrowClosed } : undefined,
      markerEnd: edge.endMarker === "arrow" ? { type: MarkerType.ArrowClosed } : undefined,
      className: [
        "edge-manual",
        `edge-line-${edge.lineStyle}`,
        selectedEdgeId === edge.id ? "is-selected" : "",
      ].filter(Boolean).join(" "),
    });
  }

  return edges;
}

function collectDbReferences(project: Project, dbId: string) {
  const refs: { screen: string; label: string; recordId: string }[] = [];
  for (const node of project.nodes.filter(isScreenNode)) {
    walkTree(node.tree, (item) => {
      if (item.type === "db" && item.ref?.db === dbId && item.ref.recordId) {
        refs.push({ screen: node.name, label: item.label, recordId: item.ref.recordId });
      }
    });
  }
  return refs;
}

type TreeLine = {
  item: TreeItem;
  depth: number;
  isLast: boolean;
  ancestorHasNext: boolean[];
  path: number[];
};

type DropPosition = "before" | "after" | "inside";
type AddTreeItemType = "folder" | "screen" | "process" | "db";
type TreeMessage = {
  tone: "info" | "warning";
  text: string;
};
type SearchOption = {
  value: string;
  label: string;
  meta?: string;
};

function SearchSelect({
  value,
  placeholder,
  options,
  tone,
  actionLabel,
  onChange,
  onAction,
}: {
  value?: string;
  placeholder: string;
  options: SearchOption[];
  tone: "screen" | "process" | "db";
  actionLabel?: string;
  onChange: (value: string) => void;
  onAction?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((option) => option.value === value);
  const normalizedQuery = query.trim().toLowerCase();
  const filteredOptions = normalizedQuery
    ? options.filter((option) =>
        `${option.label} ${option.meta ?? ""}`.toLowerCase().includes(normalizedQuery),
      )
    : options;

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (rootRef.current?.contains(event.target as globalThis.Node)) return;
      setOpen(false);
      setQuery("");
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={`search-select search-select-${tone}`}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <button
        className={`search-select-trigger ref-chip ref-chip-${tone}`}
        type="button"
        onClick={() => {
          setOpen((current) => !current);
          setQuery("");
        }}
      >
        <span>{selected?.label ?? placeholder}</span>
        <span className="search-select-caret">隨・・ｽ・ｽ</span>
      </button>
      {open ? (
        <div className="search-select-menu">
          <input
            value={query}
            autoFocus
            placeholder="検索"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setOpen(false);
            }}
          />
          <div className="search-select-options">
            {filteredOptions.length ? filteredOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                className={option.value === value ? "is-selected" : ""}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                  setQuery("");
                }}
              >
                <span>{option.label}</span>
                {option.meta ? <small>{option.meta}</small> : null}
              </button>
            )) : (
              <div className="search-select-empty">候補がありません</div>
            )}
          </div>
          {actionLabel && onAction ? (
            <button
              type="button"
              className="search-select-action"
              onClick={() => {
                onAction();
                setOpen(false);
                setQuery("");
              }}
            >
              {actionLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function flattenTreeLines(
  items: TreeItem[],
  depth = 1,
  ancestorHasNext: boolean[] = [],
  parentPath: number[] = [],
): TreeLine[] {
  return items.flatMap((item, index) => {
    const isLast = index === items.length - 1;
    const path = [...parentPath, index];
    const current: TreeLine = { item, depth, isLast, ancestorHasNext, path };
    const children = item.children?.length
      ? flattenTreeLines(item.children, depth + 1, depth === 1 ? ancestorHasNext : [...ancestorHasNext, !isLast], path)
      : [];
    return [current, ...children];
  });
}

function TreeRows({
  items,
  project,
  onJump,
  onReorder,
  selectedItemIds,
  onSelectItem,
  onUpdateItem,
  onCreateReference,
  onCreateRecord,
  onMessage,
}: {
  items: TreeItem[];
  project: Project;
  onJump: (id: string) => void;
  onReorder: (draggedId: string, targetId: string, position: DropPosition) => void;
  selectedItemIds: string[];
  onSelectItem: (id: string, additive: boolean) => void;
  onUpdateItem: (id: string, patch: Partial<TreeItem>) => void;
  onCreateReference: (itemId: string, type: "screen" | "process" | "db") => void;
  onCreateRecord: (itemId: string, dbId: string) => void;
  onMessage: (message: TreeMessage | null) => void;
}) {
  const lines = flattenTreeLines(items);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    position: DropPosition;
  } | null>(null);
  const [editing, setEditing] = useState<{ id: string; field: "icon" | "label"; value: string } | null>(null);

  function handleDragOver(event: DragEvent<HTMLDivElement>, target: TreeItem) {
    event.preventDefault();
    const bounds = event.currentTarget.getBoundingClientRect();
    const relativeY = event.clientY - bounds.top;
    const canDropInside = target.type === "folder";
    let position: DropPosition = "inside";

    if (relativeY < bounds.height * 0.3) {
      position = "before";
    } else if (relativeY > bounds.height * 0.7) {
      position = "after";
    } else if (!canDropInside) {
      position = relativeY < bounds.height / 2 ? "before" : "after";
    }

    setDropTarget({ id: target.id, position });
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, targetId: string) {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/tree-item-id") || draggedId;
    if (!id || id === targetId || !dropTarget) {
      setDraggedId(null);
      setDropTarget(null);
      return;
    }
    onReorder(id, targetId, dropTarget.position);
    setDraggedId(null);
    setDropTarget(null);
  }

  return (
    <div className="tree-lines">
      {lines.map(({ item, depth, isLast, ancestorHasNext }, lineIndex) => {
        const targetId = item.ref?.node;
        const targetNode = targetId ? findNode(project, targetId) : undefined;
        const selectedDb = item.ref?.db ? project.nodes.find((node): node is DbNode => isDbNode(node) && node.id === item.ref?.db) : undefined;
        const icon = item.icon === undefined ? itemTypeGlyph(item.type) : item.icon;
        const tone = getTreeItemTone(item, project);
        const isSelected = selectedItemIds.includes(item.id);
        const screenOptions: SearchOption[] = project.nodes
          .filter(isScreenNode)
          .map((node) => ({ value: node.id, label: formatNodeTitle(node), meta: node.id }));
        const processOptions: SearchOption[] = project.nodes
          .filter(isProcessNode)
          .map((node) => ({ value: node.id, label: formatNodeTitle(node), meta: node.id }));
        const dbOptions: SearchOption[] = project.nodes
          .filter(isDbNode)
          .map((node) => ({ value: node.id, label: formatNodeTitle(node), meta: `${node.records.length} records` }));
        const recordOptions: SearchOption[] = selectedDb
          ? selectedDb.records.map((record) => ({
              value: record.id,
              label: record.id,
              meta: selectedDb.schema
                .map((field) => record.fields[field.name])
                .filter((value) => value != null && String(value).trim())
                .slice(0, 2)
                .join(" / "),
            }))
          : [];

        function commitTreeEdit() {
          if (!editing || editing.id !== item.id) return;
          const value = editing.value.trim();
          onUpdateItem(item.id, editing.field === "icon" ? { icon: value || undefined } : { label: value || item.label });
          setEditing(null);
        }

        return (
          <div
            key={item.id}
            className={[
              `tree-line tree-line-${tone}`,
              draggedId === item.id ? "is-dragging" : "",
              isSelected ? "is-selected" : "",
              dropTarget?.id === item.id ? `drop-${dropTarget.position}` : "",
            ].filter(Boolean).join(" ")}
            style={
              {
                "--tree-z": lines.length - lineIndex,
                "--drop-line-left": `${Math.max(0, depth - 1) * 24}px`,
                "--tree-indent": `${Math.max(0, depth - 1) * 24}px`,
              } as CSSProperties
            }
            draggable
            onDragStart={(event) => {
              if (selectedItemIds.length > 1) {
                event.preventDefault();
                onMessage({
                  tone: "warning",
                  text: "複数のアイテムを同時に並べ替えることはできません。",
                });
                return;
              }
              onMessage(null);
              setDraggedId(item.id);
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/tree-item-id", item.id);
            }}
            onDragOver={(event) => handleDragOver(event, item)}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as globalThis.Node | null)) {
                setDropTarget((current) => (current?.id === item.id ? null : current));
              }
            }}
            onDrop={(event) => handleDrop(event, item.id)}
            onDragEnd={() => {
              setDraggedId(null);
              setDropTarget(null);
            }}
          >
            {ancestorHasNext.map((hasNext, connectorIndex) => (
              <span
                key={`${item.id}-ancestor-${connectorIndex}`}
                className={`tree-connector ${hasNext ? "continue" : ""}`}
              />
            ))}
            {depth > 1 ? (
              <span className={`tree-connector ${isLast ? "elbow" : "tee"}`} />
            ) : null}
            <div
              className={`tree-row tree-row-${item.type} tree-row-${tone}`}
              onClick={(event) => {
                event.stopPropagation();
                onSelectItem(item.id, event.ctrlKey || event.metaKey || event.shiftKey);
              }}
            >
              {editing?.id === item.id && editing.field === "icon" ? (
                <input
                  className="tree-inline-edit tree-icon-edit"
                  value={editing.value}
                  autoFocus
                  onChange={(event) => setEditing({ id: item.id, field: "icon", value: Array.from(event.target.value).slice(0, 1).join("") })}
                  onBlur={commitTreeEdit}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") commitTreeEdit();
                    if (event.key === "Escape") setEditing(null);
                  }}
                />
              ) : icon ? (
                <span
                  className="tree-glyph"
                  title="アイコンをダブルクリックで編集"
                  onDoubleClick={(event) => {
                    event.stopPropagation();
                    setEditing({ id: item.id, field: "icon", value: icon });
                  }}
                >
                  {icon}
                </span>
              ) : null}
              {editing?.id === item.id && editing.field === "label" ? (
                <input
                  className="tree-inline-edit tree-label-edit"
                  value={editing.value}
                  autoFocus
                  onChange={(event) => setEditing({ id: item.id, field: "label", value: event.target.value })}
                  onBlur={commitTreeEdit}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") commitTreeEdit();
                    if (event.key === "Escape") setEditing(null);
                  }}
                />
              ) : (
                <span
                  className="tree-label"
                  title="名前をダブルクリックで編集"
                  onDoubleClick={(event) => {
                    event.stopPropagation();
                    setEditing({ id: item.id, field: "label", value: item.label });
                  }}
                >
                  {item.label}
                </span>
              )}
              {item.type === "db" ? (
                <>
                  <SearchSelect
                    value={item.ref?.db}
                    placeholder="DBを選択"
                    options={dbOptions}
                    tone="db"
                    actionLabel="新規DBを作成"
                    onChange={(db) => onUpdateItem(item.id, { ref: { db } })}
                    onAction={() => onCreateReference(item.id, "db")}
                  />
                  <SearchSelect
                    value={item.ref?.recordId}
                    placeholder="データを選択"
                    options={recordOptions}
                    tone="db"
                    actionLabel={selectedDb ? "新規データを作成" : undefined}
                    onChange={(recordId) => {
                      if (!item.ref?.db) return;
                      onUpdateItem(item.id, { ref: { db: item.ref.db, recordId } });
                    }}
                    onAction={selectedDb ? () => onCreateRecord(item.id, selectedDb.id) : undefined}
                  />
                </>
              ) : null}
              {(item.type === "screen" || item.type === "process") ? (
                <SearchSelect
                  value={item.ref?.node}
                  placeholder={item.type === "screen" ? "画面を選択" : "処理を選択"}
                  options={item.type === "screen" ? screenOptions : processOptions}
                  tone={item.type}
                  actionLabel={`新規${item.type === "screen" ? "画面" : "処理"}を作成`}
                  onChange={(nodeId) => onUpdateItem(item.id, { ref: { node: nodeId } })}
                  onAction={() => onCreateReference(item.id, item.type as "screen" | "process")}
                />
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ReadOnlyTreeRows({ items, project }: { items: TreeItem[]; project: Project }) {
  const lines = flattenTreeLines(items);

  if (!lines.length) {
    return <div className="node-tree-preview node-tree-preview-empty">構成ツリーは空です。</div>;
  }

  return (
    <div className="node-tree-preview">
      <div className="tree-lines">
        {lines.map(({ item, depth, isLast, ancestorHasNext }, lineIndex) => {
          const icon = item.icon === undefined ? itemTypeGlyph(item.type) : item.icon;
          const tone = getTreeItemTone(item, project);
          const targetNode = item.ref?.node ? findNode(project, item.ref.node) : undefined;
          const targetDb = item.ref?.db
            ? project.nodes.find((node): node is DbNode => isDbNode(node) && node.id === item.ref?.db)
            : undefined;

          return (
            <div
              key={item.id}
              className={`tree-line tree-line-${tone}`}
              style={
                {
                  "--tree-z": lines.length - lineIndex,
                  "--drop-line-left": `${Math.max(0, depth - 1) * 24}px`,
                  "--tree-indent": `${Math.max(0, depth - 1) * 24}px`,
                } as CSSProperties
              }
            >
              {ancestorHasNext.map((hasNext, connectorIndex) => (
                <span
                  key={`${item.id}-ancestor-${connectorIndex}`}
                  className={`tree-connector ${hasNext ? "continue" : ""}`}
                />
              ))}
              {depth > 1 ? (
                <span className={`tree-connector ${isLast ? "elbow" : "tee"}`} />
              ) : null}
              <div className={`tree-row tree-row-${item.type} tree-row-${tone}`}>
                {icon ? <span className="tree-glyph">{icon}</span> : null}
                <span className="tree-label">{item.label}</span>
                {targetNode ? <span className="node-tree-ref">{formatNodeTitle(targetNode)}</span> : null}
                {targetDb ? <span className="node-tree-ref">{targetDb.name}{item.ref?.recordId ? ` / ${item.ref.recordId}` : ""}</span> : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function getTreeItemTone(item: TreeItem, project: Project) {
  if (item.type === "folder") return "folder";
  if (item.type === "db") return "db";
  const targetId = item.ref?.node;
  const target = targetId ? findNode(project, targetId) : undefined;
  if (target?.type === "screen" || target?.type === "process" || target?.type === "db") {
    return target.type;
  }
  return item.type;
}

function itemTypeGlyph(type: TreeItem["type"]) {
  if (type === "folder") return "📁";
  if (type === "db") return "🗄️";
  if (type === "screen") return "🖼️";
  return "⚙️";
}

function findTreePath(items: TreeItem[], id: string, path: number[] = []): number[] | null {
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const currentPath = [...path, index];
    if (item.id === id) return currentPath;
    if (item.children?.length) {
      const childPath = findTreePath(item.children, id, currentPath);
      if (childPath) return childPath;
    }
  }
  return null;
}

function pathsEqual(a: number[], b: number[]) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function pathStartsWith(path: number[], prefix: number[]) {
  return prefix.every((value, index) => path[index] === value);
}

function removeTreeItemAtPath(items: TreeItem[], path: number[]): { items: TreeItem[]; removed: TreeItem } {
  const [head, ...tail] = path;
  if (head === undefined) throw new Error("Invalid tree path");

  if (tail.length === 0) {
    const removed = items[head];
    return {
      removed,
      items: items.filter((_, index) => index !== head),
    };
  }

  const result = removeTreeItemAtPath(items[head].children ?? [], tail);
  return {
    removed: result.removed,
    items: items.map((item, index) => (index === head ? { ...item, children: result.items } : item)),
  };
}

function insertTreeItemAtPath(items: TreeItem[], parentPath: number[], index: number, itemToInsert: TreeItem): TreeItem[] {
  if (parentPath.length === 0) {
    return [
      ...items.slice(0, index),
      itemToInsert,
      ...items.slice(index),
    ];
  }

  const [head, ...tail] = parentPath;
  return items.map((item, itemIndex) => {
    if (itemIndex !== head) return item;
    return {
      ...item,
      children: insertTreeItemAtPath(item.children ?? [], tail, index, itemToInsert),
    };
  });
}

function getTreeItemAtPath(items: TreeItem[], path: number[]): TreeItem | null {
  let currentItems = items;
  let currentItem: TreeItem | null = null;
  for (const index of path) {
    currentItem = currentItems[index] ?? null;
    if (!currentItem) return null;
    currentItems = currentItem.children ?? [];
  }
  return currentItem;
}

function getTreeItemsAtPath(items: TreeItem[], parentPath: number[]): TreeItem[] {
  if (parentPath.length === 0) return items;
  return getTreeItemAtPath(items, parentPath)?.children ?? [];
}

function getSubtreeDepth(item: TreeItem): number {
  if (!item.children?.length) return 1;
  return 1 + Math.max(...item.children.map(getSubtreeDepth));
}

function makeTreeItemId(type: AddTreeItemType) {
  return `tree-${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function createTreeItem(type: AddTreeItemType, project: Project): TreeItem {
  if (type === "folder") {
    return {
      id: makeTreeItemId(type),
      type: "folder",
      icon: "📁",
      label: "新規フォルダ",
      children: [],
    };
  }

  if (type === "db") {
    return {
      id: makeTreeItemId(type),
      type: "db",
      label: "新規DB参照",
    };
  }

  return {
    id: makeTreeItemId(type),
    type,
    label: type === "screen" ? "新規画面参照" : "新規処理参照",
  };
}

function appendTreeItem(items: TreeItem[], parentId: string | null, itemToAppend: TreeItem): TreeItem[] {
  if (!parentId) return [...items, itemToAppend];

  return items.map((item) => {
    if (item.id === parentId && item.type === "folder") {
      return { ...item, children: [...(item.children ?? []), itemToAppend] };
    }
    if (item.children?.length) {
      return { ...item, children: appendTreeItem(item.children, parentId, itemToAppend) };
    }
    return item;
  });
}

function removeTreeItemById(items: TreeItem[], id: string): TreeItem[] {
  return items
    .filter((item) => item.id !== id)
    .map((item) => item.children?.length ? { ...item, children: removeTreeItemById(item.children, id) } : item);
}

function removeTreeItemsById(items: TreeItem[], ids: string[]): TreeItem[] {
  const idSet = new Set(ids);
  return items
    .filter((item) => !idSet.has(item.id))
    .map((item) => item.children?.length ? { ...item, children: removeTreeItemsById(item.children, ids) } : item);
}

function updateTreeItemById(items: TreeItem[], id: string, patch: Partial<TreeItem>): TreeItem[] {
  return items.map((item) => {
    if (item.id === id) return { ...item, ...patch };
    if (item.children?.length) return { ...item, children: updateTreeItemById(item.children, id, patch) };
    return item;
  });
}

function findTreeItem(items: TreeItem[], id: string): TreeItem | null {
  for (const item of items) {
    if (item.id === id) return item;
    const child = item.children?.length ? findTreeItem(item.children, id) : null;
    if (child) return child;
  }
  return null;
}

function buildTreeAddMessage(added: number, nonFolderFailures: number, depthFailures: number): TreeMessage | null {
  const failed = nonFolderFailures + depthFailures;
  if (!failed) return null;

  const reasons: string[] = [];
  if (nonFolderFailures) reasons.push("アイテムを入れられるのはフォルダアイテムだけです。");
  if (depthFailures) reasons.push("構成ツリーは5階層までです。");

  if (!added) {
    return {
      tone: "warning",
      text: reasons.join(" "),
    };
  }

  return {
    tone: "warning",
    text: `一部のアイテムを追加できませんでした。${reasons.join(" ")}`,
  };
}

function reorderTreeItems(
  items: TreeItem[],
  draggedId: string,
  targetId: string,
  position: DropPosition,
): TreeItem[] {
  const draggedPath = findTreePath(items, draggedId);
  const targetPath = findTreePath(items, targetId);
  if (!draggedPath || !targetPath || pathsEqual(draggedPath, targetPath)) return items;
  if (pathStartsWith(targetPath, draggedPath)) return items;

  const removed = removeTreeItemAtPath(items, draggedPath);
  const updatedTargetPath = findTreePath(removed.items, targetId);
  if (!updatedTargetPath) return items;

  const insertParentPath = position === "inside" ? updatedTargetPath : updatedTargetPath.slice(0, -1);
  const target = getTreeItemAtPath(removed.items, updatedTargetPath);
  if (position === "inside" && target?.type !== "folder") return items;

  const insertedRootDepth = insertParentPath.length + 1;
  if (insertedRootDepth + getSubtreeDepth(removed.removed) - 1 > 5) return items;

  const siblings = getTreeItemsAtPath(removed.items, insertParentPath);
  const insertIndex = position === "inside"
    ? siblings.length
    : updatedTargetPath[updatedTargetPath.length - 1] + (position === "after" ? 1 : 0);

  return insertTreeItemAtPath(removed.items, insertParentPath, insertIndex, removed.removed);
}

function Inspector({
  project,
  selectedNode,
  selectedEdge,
  tab,
  onTabChange,
  onUpdateNode,
  onUpdateEdge,
  onDeleteEdge,
  onUpdateRecord,
  onReorderTree,
  onAddTreeItem,
  onDeleteTreeItem,
  onUpdateTreeItem,
  onCreateReference,
  onCreateRecord,
  onJump,
  onOpenUiDesign,
  onOpenDatabase,
  penpotScreenUrls,
  onClearPenpotLink,
}: {
  project: Project;
  selectedNode?: ProjectNode;
  selectedEdge?: ProjectEdge;
  tab: string;
  onTabChange: (tab: string) => void;
  onUpdateNode: (id: string, patch: Partial<ProjectNode>) => void;
  onUpdateEdge: (id: string, patch: Partial<ProjectEdge>) => void;
  onDeleteEdge: (id: string) => void;
  onUpdateRecord: (dbId: string, recordId: string, field: string, value: string) => void;
  onReorderTree: (nodeId: string, draggedId: string, targetId: string, position: DropPosition) => void;
  onAddTreeItem: (nodeId: string, selectedItemIds: string[], type: AddTreeItemType) => TreeMessage | null;
  onDeleteTreeItem: (nodeId: string, itemIds: string[]) => void;
  onUpdateTreeItem: (nodeId: string, itemId: string, patch: Partial<TreeItem>) => void;
  onCreateReference: (nodeId: string, itemId: string, type: "screen" | "process" | "db") => void;
  onCreateRecord: (nodeId: string, itemId: string, dbId: string) => void;
  onJump: (id: string) => void;
  onOpenUiDesign: (id: string) => void;
  onOpenDatabase: (dbId: string) => void;
  penpotScreenUrls: Record<string, string>;
  onClearPenpotLink: (screenId: string) => void;
}) {
  const [selectedTreeItemIds, setSelectedTreeItemIds] = useState<string[]>([]);
  const [treeMessage, setTreeMessage] = useState<TreeMessage | null>(null);

  function selectTreeItem(id: string, additive: boolean) {
    setTreeMessage(null);
    setSelectedTreeItemIds((current) => {
      if (!additive) return [id];
      return current.includes(id) ? current.filter((itemId) => itemId !== id) : [...current, id];
    });
  }

  function addTreeItem(type: AddTreeItemType) {
    if (!selectedNode) return;
    setTreeMessage(onAddTreeItem(selectedNode.id, selectedTreeItemIds, type));
  }

  if (selectedEdge) {
    return (
      <aside className="inspector">
        <EdgeInspector
          edge={selectedEdge}
          project={project}
          onUpdateEdge={onUpdateEdge}
          onDeleteEdge={onDeleteEdge}
        />
      </aside>
    );
  }

  if (!selectedNode) {
    return (
      <aside className="inspector empty-state">
        <ClipboardList size={28} />
        <h2>ノードを選択してください</h2>
        <p>キャンバス上のノードを選択すると、ここに編集項目が表示されます。</p>
      </aside>
    );
  }

  if (isDbNode(selectedNode)) {
    return (
      <aside className="inspector db-inspector">
        <InspectorHeader node={selectedNode} onUpdateNode={onUpdateNode} />
        <DbEditor
          db={selectedNode}
          refs={collectDbReferences(project, selectedNode.id)}
          onUpdateRecord={onUpdateRecord}
          onOpenDatabase={onOpenDatabase}
        />
      </aside>
    );
  }

  return (
    <aside className="inspector">
      <InspectorHeader node={selectedNode} onUpdateNode={onUpdateNode} />
      <div className="tabs-inline">
        {tabLabels.map((label) => (
          <button
            key={label}
            className={tab === label ? "is-active" : ""}
            onClick={() => onTabChange(label)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "基本情報" ? (
        <BasicInfo
          node={selectedNode}
          onUpdateNode={onUpdateNode}
          onOpenUiDesign={onOpenUiDesign}
          onClearPenpotLink={onClearPenpotLink}
        />
      ) : null}
      {tab === "構成ツリー" ? (
        <section className="panel">
          <div className="panel-head tree-panel-head">
            <h3>構成ツリー</h3>
            <div className="tree-actions">
              <button className="tree-action tree-action-folder" onClick={() => addTreeItem("folder")}>📁＋</button>
              <button className="tree-action tree-action-screen" onClick={() => addTreeItem("screen")}>画面＋</button>
              <button className="tree-action tree-action-process" onClick={() => addTreeItem("process")}>処理＋</button>
              <button className="tree-action tree-action-db" onClick={() => addTreeItem("db")}>DB＋</button>
              <button
                className="tree-action tree-action-delete"
                disabled={!selectedTreeItemIds.length}
                onClick={() => {
                  if (!selectedTreeItemIds.length) return;
                  onDeleteTreeItem(selectedNode.id, selectedTreeItemIds);
                  setSelectedTreeItemIds([]);
                  setTreeMessage(null);
                }}
              >
                🗑️
              </button>
            </div>
          </div>
          {treeMessage ? <div className={`tree-message ${treeMessage.tone}`}>{treeMessage.text}</div> : null}
          <div
            className="tree-list"
            onClick={() => {
              setSelectedTreeItemIds([]);
              setTreeMessage(null);
            }}
          >
            {getTree(selectedNode).length ? (
              <TreeRows
                items={getTree(selectedNode)}
                project={project}
                onJump={onJump}
                onReorder={(draggedId, targetId, position) =>
                  onReorderTree(selectedNode.id, draggedId, targetId, position)
                }
                selectedItemIds={selectedTreeItemIds}
                onSelectItem={selectTreeItem}
                onUpdateItem={(itemId, patch) => onUpdateTreeItem(selectedNode.id, itemId, patch)}
                onCreateReference={(itemId, type) => onCreateReference(selectedNode.id, itemId, type)}
                onCreateRecord={(itemId, dbId) => onCreateRecord(selectedNode.id, itemId, dbId)}
                onMessage={setTreeMessage}
              />
            ) : (
              <div className="tree-empty">
                <p>構成ツリーは空です。</p>
                <p>右上のボタンからアイテムを追加できます。</p>
              </div>
            )}
          </div>
        </section>
      ) : null}
      {tab === "遷移" ? (
        <TransitionsTab node={selectedNode} project={project} onJump={onJump} />
      ) : null}
      {tab === "変更履歴" ? (
        <section className="panel">
          <div className="panel-head">
            <h3>変更履歴</h3>
            <span>コメントのみ編集想定</span>
          </div>
          <div className="history-list">
            {selectedNode.history.map((entry) => (
              <div className="history-item" key={entry.id}>
                <time>{entry.at}</time>
                <strong>{entry.label}</strong>
                <p>{entry.comment || "コメントなし"}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </aside>
  );
}

function InspectorHeader({
  node,
  onUpdateNode,
}: {
  node: ProjectNode;
  onUpdateNode: (id: string, patch: Partial<ProjectNode>) => void;
}) {
  const [editing, setEditing] = useState<"icon" | "name" | null>(null);
  const [draft, setDraft] = useState("");
  const iconInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!editing) return;
    const input = editing === "icon" ? iconInputRef.current : nameInputRef.current;
    const timer = window.setTimeout(() => {
      input?.focus();
      input?.select();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [editing]);

  function startEdit(field: "icon" | "name") {
    setEditing(field);
    setDraft(field === "icon" ? node.icon ?? "" : node.name);
  }

  function commitEdit() {
    if (!editing) return;
    const value = draft.trim();
    onUpdateNode(
      node.id,
      editing === "icon"
        ? ({ icon: value || undefined } as Partial<ProjectNode>)
        : ({ name: value || node.name } as Partial<ProjectNode>),
    );
    setEditing(null);
  }

  function selectIcon(icon: string) {
    onUpdateNode(node.id, { icon } as Partial<ProjectNode>);
    setEditing(null);
    setDraft("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      commitEdit();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setEditing(null);
    }
  }

  return (
    <div className={`inspector-head inspector-head-${node.type}`}>
      <div className="inspector-title-block">
        <h2 className="inspector-title">
          {editing === "icon" ? (
            <span className="inspector-icon-edit-wrap">
              <input
                ref={iconInputRef}
                className="inline-edit icon-edit"
                value={draft}
                onChange={(event) => setDraft(Array.from(event.target.value).slice(0, 1).join(""))}
                onBlur={commitEdit}
                onKeyDown={handleKeyDown}
              />
              <EmojiPicker className="inspector-emoji-picker" onSelect={selectIcon} />
            </span>
          ) : (
            <span
              className="inspector-title-icon"
              title="アイコンをダブルクリックで編集"
              onDoubleClick={() => startEdit("icon")}
            >
              {node.icon}
            </span>
          )}
          {editing === "name" ? (
            <input
              ref={nameInputRef}
              className="inline-edit name-edit"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={commitEdit}
              onKeyDown={handleKeyDown}
            />
          ) : (
            <span
              className="inspector-title-name"
              title="名前をダブルクリックで編集"
              onDoubleClick={() => startEdit("name")}
            >
              {node.name}
            </span>
          )}
        </h2>
      </div>
      <div className="inspector-meta">
        <span className="eyebrow">{nodeTypeLabel[node.type]}</span>
        <span className="node-id">{node.id}</span>
      </div>
    </div>
  );
}

function BasicInfo({
  node,
  onUpdateNode,
  onOpenUiDesign,
  onClearPenpotLink,
}: {
  node: ProjectNode;
  onUpdateNode: (id: string, patch: Partial<ProjectNode>) => void;
  onOpenUiDesign: (id: string) => void;
  onClearPenpotLink: (screenId: string) => void;
}) {
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false);
  const [imageNotice, setImageNotice] = useState<string | null>(null);
  const imageClickTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function clearImageClickTimer() {
    if (imageClickTimerRef.current === null) return;
    window.clearTimeout(imageClickTimerRef.current);
    imageClickTimerRef.current = null;
  }

  function openImageDialog() {
    if (!isScreenNode(node)) return;
    setImageDialogOpen(true);
  }

  function handleImageClick() {
    clearImageClickTimer();
    imageClickTimerRef.current = window.setTimeout(() => {
      openImageDialog();
      imageClickTimerRef.current = null;
    }, 180);
  }

  function handleImageDoubleClick() {
    clearImageClickTimer();
    if (isScreenNode(node) && node.image) {
      setImagePreviewOpen(true);
      return;
    }
    openImageDialog();
  }

  function handleFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !isScreenNode(node)) return;
    const reader = new FileReader();
    reader.onload = () => {
      onUpdateNode(node.id, { image: String(reader.result) } as Partial<ProjectNode>);
      setImageDialogOpen(false);
      event.target.value = "";
    };
    reader.readAsDataURL(file);
  }

  function readBlobAsDataUrl(blob: Blob) {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  async function readImageFromClipboardItems() {
    const clipboard = navigator.clipboard as unknown as {
      read?: () => Promise<Array<{ types: readonly string[]; getType: (type: string) => Promise<Blob> }>>;
    };

    if (!clipboard.read) return null;

    const items = await clipboard.read();
    for (const item of items) {
      const imageType = item.types.find((type) => type.startsWith("image/"));
      if (imageType) {
        return readBlobAsDataUrl(await item.getType(imageType));
      }

      if (item.types.includes("text/html")) {
        const html = await (await item.getType("text/html")).text();
        const match = html.match(/<img[^>]+src=["\'](data:image\/[^"\']+)["\']/i);
        if (match?.[1]) return match[1];
      }
    }

    return null;
  }

  async function readImageFromPasteData(data: DataTransfer | null) {
    if (!data) return null;
    const file = Array.from(data.files).find((candidate) => candidate.type.startsWith("image/"));
    if (file) return readBlobAsDataUrl(file);

    for (const item of Array.from(data.items)) {
      if (!item.type.startsWith("image/")) continue;
      const blob = item.getAsFile();
      if (blob) return readBlobAsDataUrl(blob);
    }

    const html = data.getData("text/html");
    const match = html.match(/<img[^>]+src=["\'](data:image\/[^"\']+)["\']/i);
    return match?.[1] ?? null;
  }

  function readImageViaPasteEvent() {
    return new Promise<string | null>((resolve) => {
      const target = document.createElement("div");
      let resolved = false;

      function cleanup(value: string | null) {
        if (resolved) return;
        resolved = true;
        target.removeEventListener("paste", handlePaste);
        target.remove();
        resolve(value);
      }

      async function handlePaste(event: ClipboardEvent) {
        event.preventDefault();
        cleanup(await readImageFromPasteData(event.clipboardData));
      }

      target.contentEditable = "true";
      target.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;";
      target.addEventListener("paste", handlePaste);
      document.body.appendChild(target);
      target.focus();
      document.execCommand("paste");
      window.setTimeout(() => cleanup(null), 250);
    });
  }

  async function pasteImageFromClipboard() {
    if (!isScreenNode(node)) return;
    const noClipboardImageMessage = "クリップボードに画像がありません";

    try {
      const dataUrl = (await readImageFromClipboardItems()) ?? (await readImageViaPasteEvent());
      if (dataUrl) {
        onUpdateNode(node.id, { image: dataUrl } as Partial<ProjectNode>);
        setImageDialogOpen(false);
        setImageNotice(null);
        return;
      }
      setImageNotice(noClipboardImageMessage);
    } catch {
      const dataUrl = await readImageViaPasteEvent();
      if (dataUrl) {
        onUpdateNode(node.id, { image: dataUrl } as Partial<ProjectNode>);
        setImageDialogOpen(false);
        setImageNotice(null);
        return;
      }
      setImageNotice(noClipboardImageMessage);
    }
  }

  return (
    <>
    <section className="panel form-panel">
      {isScreenNode(node) ? (
        <div className="ui-design-block">
          <div className="field-head">
            <span>UIデザイン</span>
            <div className="ui-design-actions">
              <button
                type="button"
                title="削除"
                onClick={() => {
                  onUpdateNode(node.id, { image: undefined } as Partial<ProjectNode>);
                  onClearPenpotLink(node.id);
                }}
              >
                <Trash2 size={17} />
                削除
              </button>
              <button type="button" title="貼付" onClick={pasteImageFromClipboard}>
                <Clipboard size={17} />
                貼付
              </button>
              <button type="button" title="編集" onClick={() => onOpenUiDesign(node.id)}>
                <Pencil size={17} />
                編集
              </button>
            </div>
          </div>
          <button
            type="button"
            className="ui-design-preview"
            style={{ aspectRatio: node.aspectRatio.replace(":", " / ") }}
            title={node.image ? "クリックで画像設定、ダブルクリックで拡大表示" : "クリックで画像を設定"}
            onClick={handleImageClick}
            onDoubleClick={handleImageDoubleClick}
          >
            {node.image ? (
              <img src={node.image} alt="" />
            ) : (
              <span>NO IMAGE</span>
            )}
          </button>
        </div>
      ) : null}
      {isScreenNode(node) ? (
        <label>
          <span>画面比率</span>
          <select
            value={node.aspectRatio}
            onChange={(event) =>
              onUpdateNode(node.id, { aspectRatio: event.target.value as AspectRatio } as Partial<ProjectNode>)
            }
          >
            {aspectRatioOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      ) : null}
      <label>
        <span>タグ</span>
        <input
          value={node.tags?.join(", ") ?? ""}
          onChange={(event) =>
            onUpdateNode(node.id, {
              tags: event.target.value
                .split(",")
                .map((tag) => tag.trim())
                .filter(Boolean),
            } as Partial<ProjectNode>)
          }
        />
      </label>
      <label>
        <span>メモ</span>
        <textarea
          value={node.memo ?? ""}
          onChange={(event) => onUpdateNode(node.id, { memo: event.target.value } as Partial<ProjectNode>)}
        />
      </label>
    </section>
    {isScreenNode(node) && imageDialogOpen ? (
      <div className="image-dialog-layer" onMouseDown={() => setImageDialogOpen(false)}>
        <div className="image-dialog" onMouseDown={(event) => event.stopPropagation()}>
          <div className="image-dialog-head">
            <h2>画像貼付</h2>
            <button type="button" className="icon-only-button" aria-label="閉じる" onClick={() => setImageDialogOpen(false)}>
              <X size={18} />
            </button>
          </div>
          <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={handleFileSelected} />
          <div className="image-source-options">
            <button type="button" onClick={() => fileInputRef.current?.click()}>
              <span>🖥️</span>
              <strong>ローカルファイル</strong>
            </button>
            <button type="button" onClick={pasteImageFromClipboard}>
              <span>📋</span>
              <strong>クリップボード</strong>
            </button>
          </div>
        </div>
      </div>
    ) : null}
    {imageNotice ? (
      <div className="image-dialog-layer" onMouseDown={() => setImageNotice(null)}>
        <div className="image-dialog" onMouseDown={(event) => event.stopPropagation()}>
          <div className="image-dialog-head">
            <h2>画像貼付</h2>
            <button type="button" className="icon-only-button" aria-label="閉じる" onClick={() => setImageNotice(null)}>
              <X size={18} />
            </button>
          </div>
          <p className="image-dialog-message">{imageNotice}</p>
          <div className="confirm-actions">
            <button type="button" onClick={() => setImageNotice(null)}>閉じる</button>
          </div>
        </div>
      </div>
    ) : null}
    {isScreenNode(node) && node.image && imagePreviewOpen ? (
      <div className="image-preview-layer">
        <div className="image-preview-topbar">
          <button type="button" className="image-preview-close" aria-label="閉じる" onClick={() => setImagePreviewOpen(false)}>
            <X size={24} />
          </button>
          <strong>{node.name}</strong>
        </div>
        <div className="image-preview-stage" onClick={() => setImagePreviewOpen(false)}>
          <img src={node.image} alt="" onClick={(event) => event.stopPropagation()} />
        </div>
      </div>
    ) : null}
    </>
  );

}

function EdgeInspector({
  edge,
  project,
  onUpdateEdge,
  onDeleteEdge,
}: {
  edge: ProjectEdge;
  project: Project;
  onUpdateEdge: (id: string, patch: Partial<ProjectEdge>) => void;
  onDeleteEdge: (id: string) => void;
}) {
  const source = findNode(project, edge.source);
  const target = findNode(project, edge.target);

  return (
    <>
      <div className="edge-inspector-head">
        <div>
          <span className="eyebrow">基本情報 矢印（エッジ）選択時</span>
          <h2>{edge.label || "接続"}</h2>
        </div>
        <button className="edge-delete" onClick={() => onDeleteEdge(edge.id)}>削除</button>
      </div>
      <section className="panel form-panel edge-form">
        <label>
          <span>接続</span>
          <div className="edge-connection-row">
            <select
              value={edge.source}
              onChange={(event) => onUpdateEdge(edge.id, { source: event.target.value })}
            >
              {project.nodes.map((node) => (
                <option key={node.id} value={node.id}>{formatNodeTitle(node)}</option>
              ))}
            </select>
            <span>テキスト</span>
            <select
              value={edge.target}
              onChange={(event) => onUpdateEdge(edge.id, { target: event.target.value })}
            >
              {project.nodes.map((node) => (
                <option key={node.id} value={node.id}>{formatNodeTitle(node)}</option>
              ))}
            </select>
          </div>
          <small>{source?.id} 遶奇ｿｽE{target?.id}</small>
        </label>
        <label>
          <span>線種</span>
          <textarea
            value={edge.label}
            onChange={(event) => onUpdateEdge(edge.id, { label: event.target.value })}
          />
        </label>
        <label>
          <span>開始点</span>
          <div className="edge-style-grid">
            {edgeLineStyles.map((style) => (
              <button
                key={style.value}
                type="button"
                className={edge.lineStyle === style.value ? "is-active" : ""}
                onClick={() => onUpdateEdge(edge.id, { lineStyle: style.value })}
              >
                <span className={`edge-style-sample ${style.value}`} />
                {style.label}
              </button>
            ))}
          </div>
        </label>
        <label>
          <span>memo</span>
          <select
            value={edge.startMarker}
            onChange={(event) => onUpdateEdge(edge.id, { startMarker: event.target.value as EdgeMarker })}
          >
            {edgeMarkers.map((marker) => (
              <option key={marker.value} value={marker.value}>{marker.label}</option>
            ))}
          </select>
        </label>
        <label>
          <span>終点</span>
          <select
            value={edge.endMarker}
            onChange={(event) => onUpdateEdge(edge.id, { endMarker: event.target.value as EdgeMarker })}
          >
            {edgeMarkers.map((marker) => (
              <option key={marker.value} value={marker.value}>{marker.label}</option>
            ))}
          </select>
        </label>
        <label>
          <span>memo</span>
          <textarea
            value={edge.memo ?? ""}
            onChange={(event) => onUpdateEdge(edge.id, { memo: event.target.value })}
          />
        </label>
      </section>
    </>
  );
}

function TransitionsTab({
  node,
  project,
  onJump,
}: {
  node: ProjectNode;
  project: Project;
  onJump: (id: string) => void;
}) {
  const screenTargets = isScreenNode(node) || isProcessNode(node)
    ? collectReferencedNodeIds(node, "screen")
    : [];
  const processTargets = isScreenNode(node) || isProcessNode(node)
    ? collectReferencedNodeIds(node, "process")
    : [];

  return (
    <section className="panel">
      <div className="panel-head">
        <h3>遷移</h3>
        <span>選択中ノードに関係する接続</span>
      </div>
      <div className="link-list">
        {[...screenTargets, ...processTargets].map((targetId) => {
          const target = findNode(project, targetId);
          if (!target) return null;
          return (
            <button key={targetId} onClick={() => onJump(targetId)}>
              <GitBranch size={15} />
              {formatNodeTitle(target)}
            </button>
          );
        })}
        {!screenTargets.length && !processTargets.length ? (
          <p className="muted">構成ツリー経由の遷移、DB参照、処理呼び出しをここで確認します。</p>
        ) : null}
      </div>
    </section>
  );
}

function DbEditor({
  db,
  refs,
  onUpdateRecord,
  onOpenDatabase,
}: {
  db: DbNode;
  refs: { screen: string; label: string; recordId: string }[];
  onUpdateRecord: (dbId: string, recordId: string, field: string, value: string) => void;
  onOpenDatabase: (dbId: string) => void;
}) {
  return (
    <section className="db-editor">
      <div className="db-editor-top">
        <div>
        <h3>DB参照</h3>
          <p>{db.records.length} records / {db.schema.length} fields</p>
        </div>
        <button type="button" title="DBの編集画面へ移動" onClick={() => onOpenDatabase(db.id)}>
          <Table2 size={16} />
          DBの編集画面へ移動
        </button>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              {db.schema.map((field) => (
                <th key={field.name}>
                  {field.name}
                  {field.required ? <span className="required">*</span> : null}
                  <small>{field.type}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {db.records.map((record) => (
              <tr key={record.id}>
                <th>{record.id}</th>
                {db.schema.map((field) => {
                  const value = record.fields[field.name];
                  const missing = field.required && String(value ?? "").trim() === "";
                  return (
                    <td key={field.name} className={missing ? "is-missing" : ""}>
                      <input
                        value={String(value ?? "")}
                        onChange={(event) => onUpdateRecord(db.id, record.id, field.name, event.target.value)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="db-ref-list">
        <h3>参照元画面</h3>
        {refs.length ? refs.map((ref) => (
          <div key={`${ref.screen}-${ref.label}-${ref.recordId}`}>
            <span>{ref.screen}</span>
            <strong>{ref.label}</strong>
            <code>{ref.recordId}</code>
          </div>
        )) : <p className="muted">参照しているDB項目はありません。</p>}
      </div>
    </section>
  );
}

const databaseFieldTypes: FieldType[] = [
  "text",
  "number",
  "boolean",
  "image",
  "audio",
  "video",
  "reference",
  "enum",
  "date",
];

function getDefaultValueForField(field: DbField): DbRecord["fields"][string] {
  if (field.default !== undefined) return field.default;
  if (field.type === "number") return null;
  if (field.type === "boolean") return false;
  return "";
}

function normalizeDbCellValue(field: DbField, value: string): DbRecord["fields"][string] {
  if (field.type === "number") {
    if (value.trim() === "") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (field.type === "boolean") return value === "true";
  return value;
}

function makeUniqueFieldName(db: DbNode) {
  const used = new Set(db.schema.map((field) => field.name));
  let index = db.schema.length + 1;
  let name = `列${index}`;
  while (used.has(name)) {
    index += 1;
    name = `列${index}`;
  }
  return name;
}

function collectDbRefs(project: Project, dbId: string) {
  const refs: { screen: string; label: string; recordId: string }[] = [];
  for (const node of project.nodes) {
    if (!isScreenNode(node) && !isProcessNode(node)) continue;
    walkTree(node.tree, (item) => {
      if (item.type !== "db" || item.ref?.db !== dbId || !item.ref.recordId) return;
      refs.push({ screen: node.name, label: item.label, recordId: item.ref.recordId });
    });
  }
  return refs;
}

function DatabaseWorkspace({
  project,
  selectedDbId,
  onSelectDb,
  onUpdateDb,
}: {
  project: Project;
  selectedDbId: string;
  onSelectDb: (id: string) => void;
  onUpdateDb: (id: string, patch: Partial<DbNode>) => void;
}) {
  const dbs = project.nodes.filter(isDbNode);
  const selectedDb = dbs.find((db) => db.id === selectedDbId) ?? dbs[0];
  const refs = selectedDb ? collectDbRefs(project, selectedDb.id) : [];
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  useEffect(() => {
    if (selectedDb && selectedDb.id !== selectedDbId) onSelectDb(selectedDb.id);
  }, [onSelectDb, selectedDb, selectedDbId]);

  if (!selectedDb) {
    return (
      <main className="database-workspace">
        <aside className="database-sidebar">
          <div className="database-sidebar-head">
            <span className="eyebrow">Database</span>
            <h2>テーブル</h2>
          </div>
        </aside>
        <section className="database-empty">DBノードがありません。</section>
      </main>
    );
  }

  function updateSchema(schema: DbField[], records = selectedDb.records) {
    onUpdateDb(selectedDb.id, { schema, records });
  }

  function updateFieldType(index: number, type: FieldType) {
    updateSchema(selectedDb.schema.map((field, fieldIndex) =>
      fieldIndex === index ? { ...field, type } : field,
    ));
  }

  function updateFieldRequired(index: number, required: boolean) {
    updateSchema(selectedDb.schema.map((field, fieldIndex) =>
      fieldIndex === index ? { ...field, required } : field,
    ));
  }

  function addField() {
    const field: DbField = {
      name: makeUniqueFieldName(selectedDb),
      type: "text",
      required: false,
    };
    updateSchema(
      [...selectedDb.schema, field],
      selectedDb.records.map((record) => ({
        ...record,
        fields: { ...record.fields, [field.name]: getDefaultValueForField(field) },
        meta: { ...record.meta, updatedAt: new Date().toISOString() },
      })),
    );
  }

  function deleteField(fieldName: string) {
    setConfirmDialog({
      title: "列を削除しますか？",
      message: `${fieldName}列を削除します。`,
      confirmLabel: "削除",
      cancelLabel: "キャンセル",
      danger: true,
      onConfirm: () => {
        updateSchema(
          selectedDb.schema.filter((field) => field.name !== fieldName),
          selectedDb.records.map((record) => {
            const fields = { ...record.fields };
            delete fields[fieldName];
            return {
              ...record,
              fields,
              meta: { ...record.meta, updatedAt: new Date().toISOString() },
            };
          }),
        );
      },
    });
  }

  function addRecord() {
    const record = createRecordForDb(selectedDb);
    onUpdateDb(selectedDb.id, { records: [...selectedDb.records, record] });
  }

  function deleteRecord(recordId: string) {
    setConfirmDialog({
      title: "行を削除しますか？",
      message: `${recordId}行を削除します。`,
      confirmLabel: "削除",
      cancelLabel: "キャンセル",
      danger: true,
      onConfirm: () => {
        onUpdateDb(selectedDb.id, {
          records: selectedDb.records.filter((record) => record.id !== recordId),
        });
      },
    });
  }

  function updateCell(recordId: string, field: DbField, value: string) {
    onUpdateDb(selectedDb.id, {
      records: selectedDb.records.map((record) =>
        record.id === recordId
          ? {
              ...record,
              fields: { ...record.fields, [field.name]: normalizeDbCellValue(field, value) },
              meta: { ...record.meta, updatedAt: new Date().toISOString() },
            }
          : record,
      ),
    });
  }

  function confirmDatabaseDialog() {
    const action = confirmDialog?.onConfirm;
    setConfirmDialog(null);
    action?.();
  }

  return (
    <main className="database-workspace">
      <aside className="database-sidebar">
        <div className="database-sidebar-head">
          <span className="eyebrow">Database</span>
          <h2>テーブル</h2>
        </div>
        <div className="database-table-list">
          {dbs.map((db) => (
            <button
              key={db.id}
              type="button"
              className={db.id === selectedDb.id ? "is-active" : ""}
              onClick={() => onSelectDb(db.id)}
            >
              <Table2 size={15} />
              <span>{db.icon ? `${db.icon} ` : ""}{db.name}</span>
              <small>{db.records.length}行 / {db.schema.length}列</small>
            </button>
          ))}
        </div>
      </aside>
      <section className="database-editor-pane">
        <div className="database-editor-head">
          <div>
            <span className="eyebrow">Table</span>
            <h2>{selectedDb.icon ? `${selectedDb.icon} ` : ""}{selectedDb.name}</h2>
            <p>{selectedDb.memo || "メモなし"}</p>
          </div>
          <div className="database-editor-actions">
            <button type="button" onClick={addField}>
              <Plus size={16} />
              列追加
            </button>
            <button type="button" onClick={addRecord}>
              <Plus size={16} />
              行追加
            </button>
          </div>
        </div>
        <div className="database-grid-wrap">
          <table className="database-grid">
            <thead>
              <tr>
                <th className="database-row-id">ID</th>
                {selectedDb.schema.map((field, index) => (
                  <th key={field.name}>
                    <div className="database-field-head">
                      <strong>
                        {field.name}
                        {field.required ? <span className="required">*</span> : null}
                      </strong>
                      <div>
                        <select
                          value={field.type}
                          onChange={(event) => updateFieldType(index, event.target.value as FieldType)}
                        >
                          {databaseFieldTypes.map((type) => (
                            <option key={type} value={type}>{type}</option>
                          ))}
                        </select>
                        <label>
                          <input
                            type="checkbox"
                            checked={field.required}
                            onChange={(event) => updateFieldRequired(index, event.target.checked)}
                          />
                          必須
                        </label>
                        <button type="button" title="列を削除" onClick={() => deleteField(field.name)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </th>
                ))}
                <th className="database-row-actions">操作</th>
              </tr>
            </thead>
            <tbody>
              {selectedDb.records.map((record) => (
                <tr key={record.id}>
                  <th className="database-row-id">{record.id}</th>
                  {selectedDb.schema.map((field) => {
                    const value = record.fields[field.name];
                    const missing = field.required && String(value ?? "").trim() === "";
                    return (
                      <td key={field.name} className={missing ? "is-missing" : ""}>
                        {field.type === "boolean" ? (
                          <select
                            value={value === true ? "true" : "false"}
                            onChange={(event) => updateCell(record.id, field, event.target.value)}
                          >
                            <option value="true">TRUE</option>
                            <option value="false">FALSE</option>
                          </select>
                        ) : (
                          <input
                            type={field.type === "number" ? "number" : "text"}
                            value={String(value ?? "")}
                            onChange={(event) => updateCell(record.id, field, event.target.value)}
                          />
                        )}
                      </td>
                    );
                  })}
                  <td className="database-row-actions">
                    <button type="button" title="行を削除" onClick={() => deleteRecord(record.id)}>
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="database-ref-panel">
          <h3>参照元</h3>
          {refs.length ? refs.map((ref) => (
            <div key={`${ref.screen}-${ref.label}-${ref.recordId}`}>
              <span>{ref.screen}</span>
              <strong>{ref.label}</strong>
              <code>{ref.recordId}</code>
            </div>
          )) : <p className="muted">参照しているDB項目はありません。</p>}
        </div>
      </section>
      <AppConfirmDialog
        dialog={confirmDialog}
        onConfirm={confirmDatabaseDialog}
        onCancel={() => setConfirmDialog(null)}
      />
    </main>
  );
}

function WorkspacePlaceholder({ title, description }: { title: string; description: string }) {
  return (
    <main className="workspace-placeholder">
      <div>
        <span className="eyebrow">Workspace</span>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
    </main>
  );
}

function findDocumentTreeNode(
  node: DocumentTreeNode,
  documentId: string,
  parent: DocumentTreeNode | null = null,
): { node: DocumentTreeNode; parent: DocumentTreeNode | null } | null {
  if (node.documentId === documentId) return { node, parent };
  for (const child of node.children ?? []) {
    const found = findDocumentTreeNode(child, documentId, node);
    if (found) return found;
  }
  return null;
}

function findDocumentTreeNodeById(
  node: DocumentTreeNode,
  nodeId: string,
  parent: DocumentTreeNode | null = null,
): { node: DocumentTreeNode; parent: DocumentTreeNode | null } | null {
  if (node.id === nodeId) return { node, parent };
  for (const child of node.children ?? []) {
    const found = findDocumentTreeNodeById(child, nodeId, node);
    if (found) return found;
  }
  return null;
}

function appendDocumentTreeNode(root: DocumentTreeNode, parentId: string, child: DocumentTreeNode): DocumentTreeNode {
  if (root.id === parentId) {
    return { ...root, children: [...(root.children ?? []), child] };
  }
  return {
    ...root,
    children: root.children?.map((node) => appendDocumentTreeNode(node, parentId, child)),
  };
}

function removeDocumentTreeNodeById(root: DocumentTreeNode, nodeId: string): DocumentTreeNode {
  return {
    ...root,
    children: root.children
      ?.filter((node) => node.id !== nodeId)
      .map((node) => removeDocumentTreeNodeById(node, nodeId)),
  };
}

function collectDocumentIds(node: DocumentTreeNode): string[] {
  return [
    ...(node.documentId ? [node.documentId] : []),
    ...(node.children ?? []).flatMap(collectDocumentIds),
  ];
}

function removeDocumentTreeNodeAtPath(
  items: DocumentTreeNode[],
  path: number[],
): { items: DocumentTreeNode[]; removed: DocumentTreeNode } {
  const [head, ...tail] = path;
  if (head === undefined) throw new Error("Invalid document tree path");
  if (tail.length === 0) {
    return {
      removed: items[head],
      items: items.filter((_, index) => index !== head),
    };
  }
  const result = removeDocumentTreeNodeAtPath(items[head].children ?? [], tail);
  return {
    removed: result.removed,
    items: items.map((item, index) => index === head ? { ...item, children: result.items } : item),
  };
}

function insertDocumentTreeNodeAtPath(
  items: DocumentTreeNode[],
  parentPath: number[],
  index: number,
  nodeToInsert: DocumentTreeNode,
): DocumentTreeNode[] {
  if (!parentPath.length) {
    return [...items.slice(0, index), nodeToInsert, ...items.slice(index)];
  }
  const [head, ...tail] = parentPath;
  return items.map((item, itemIndex) =>
    itemIndex === head
      ? { ...item, children: insertDocumentTreeNodeAtPath(item.children ?? [], tail, index, nodeToInsert) }
      : item,
  );
}

function findDocumentTreePath(items: DocumentTreeNode[], nodeId: string, path: number[] = []): number[] | null {
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const currentPath = [...path, index];
    if (item.id === nodeId) return currentPath;
    const childPath = findDocumentTreePath(item.children ?? [], nodeId, currentPath);
    if (childPath) return childPath;
  }
  return null;
}

function documentPathStartsWith(path: number[], prefix: number[]) {
  return prefix.every((value, index) => path[index] === value);
}

function reorderDocumentTree(
  root: DocumentTreeNode,
  draggedId: string,
  targetId: string,
  position: "before" | "after" | "inside",
): DocumentTreeNode {
  if (draggedId === root.id || draggedId === targetId) return root;
  const draggedPath = findDocumentTreePath(root.children ?? [], draggedId);
  const targetPath = findDocumentTreePath(root.children ?? [], targetId);
  if (!draggedPath || !targetPath || documentPathStartsWith(targetPath, draggedPath)) return root;

  const removal = removeDocumentTreeNodeAtPath(root.children ?? [], draggedPath);
  const adjustedTargetPath = findDocumentTreePath(removal.items, targetId);
  if (!adjustedTargetPath) return root;
  const target = findDocumentTreeNodeById({ ...root, children: removal.items }, targetId)?.node;
  const insertInside = position === "inside" && target?.type !== "document";
  const parentPath = insertInside ? adjustedTargetPath : adjustedTargetPath.slice(0, -1);
  const targetIndex = adjustedTargetPath[adjustedTargetPath.length - 1] ?? 0;
  const insertIndex = insertInside ? (target?.children?.length ?? 0) : position === "after" ? targetIndex + 1 : targetIndex;

  return {
    ...root,
    children: insertDocumentTreeNodeAtPath(removal.items, parentPath, insertIndex, removal.removed),
  };
}

function makeNewDocument(index: number): MarkdownDocument {
  const id = createId("document");
  return {
    id,
    title: `新規ドキュメント${index}`,
    slug: `new-document-${index}`,
    attachments: [],
    markdown: `# 新規ドキュメント${index}\n\n`,
  };
}

function DocumentWorkspace({
  documents,
  documentTreeRoot,
  selectedDocumentId,
  selectedTreeNodeId,
  openDocumentIds,
  onSelectDocument,
  onSelectTreeNode,
  onCloseDocument,
  onUpdateDocument,
  onUploadImage,
  onCreateFolder,
  onCreateDocument,
  onDeleteDocument,
  onReorderTree,
}: {
  documents: Record<string, MarkdownDocument>;
  documentTreeRoot: DocumentTreeNode;
  selectedDocumentId: string;
  selectedTreeNodeId: string;
  openDocumentIds: string[];
  onSelectDocument: (id: string) => void;
  onSelectTreeNode: (id: string) => void;
  onCloseDocument: (id: string) => void;
  onUpdateDocument: (id: string, markdown: string) => void;
  onUploadImage: (id: string, file: File) => Promise<string>;
  onCreateFolder: () => void;
  onCreateDocument: () => void;
  onDeleteDocument: () => void;
  onReorderTree: (draggedId: string, targetId: string, position: "before" | "after" | "inside") => void;
}) {
  const selectedDocument = documents[selectedDocumentId] ?? documents["project-overview"];
  const selectedTreeNode = findDocumentTreeNodeById(documentTreeRoot, selectedTreeNodeId)?.node ?? documentTreeRoot;
  const canDelete = selectedTreeNode.type !== "root";
  const plugins = useMemo(
    () => [
      headingsPlugin(),
      listsPlugin(),
      quotePlugin(),
      thematicBreakPlugin(),
      tablePlugin(),
      linkPlugin(),
      linkDialogPlugin(),
      imagePlugin({
        imageUploadHandler: (file) => onUploadImage(selectedDocument.id, file),
      }),
      toolbarPlugin({
        toolbarContents: () => (
          <>
            <UndoRedo />
            <Separator />
            <BlockTypeSelect />
            <BoldItalicUnderlineToggles />
            <ListsToggle options={["bullet", "number", "check"]} />
            <Separator />
            <CreateLink />
            <InsertImage />
            <InsertTable />
          </>
        ),
      }),
      markdownShortcutPlugin(),
    ],
    [onUploadImage, selectedDocument.id],
  );

  return (
    <main className="document-workspace">
      <aside className="document-sidebar">
        <div className="document-sidebar-head">
          <div>
            <span className="eyebrow">Documents</span>
            <h2>ドキュメント</h2>
          </div>
          <div className="document-sidebar-actions">
            <button type="button" title="フォルダを追加" onClick={onCreateFolder}>📁＋</button>
            <button type="button" title="ファイルを追加" onClick={onCreateDocument}>📄＋</button>
            <button type="button" disabled={!canDelete} onClick={onDeleteDocument}>🗑️</button>
          </div>
        </div>
        <div className="document-tree">
          <DocumentTreeBranch
            node={documentTreeRoot}
            level={0}
            selectedTreeNodeId={selectedTreeNodeId}
            selectedDocumentId={selectedDocument.id}
            onSelectDocument={onSelectDocument}
            onSelectTreeNode={onSelectTreeNode}
            onReorderTree={onReorderTree}
          />
        </div>
      </aside>
      <section className="document-editor-pane">
        <div className="document-tabs">
          {openDocumentIds.map((id) => {
            const doc = documents[id];
            if (!doc) return null;
            return (
              <button
                key={id}
                type="button"
                className={id === selectedDocument.id ? "is-active" : ""}
                onClick={() => onSelectDocument(id)}
              >
                <span>{doc.title}</span>
                <span
                  className="document-tab-close"
                  onClick={(event) => {
                    event.stopPropagation();
                    onCloseDocument(id);
                  }}
                >
                  ×</span>
              </button>
            );
          })}
        </div>
        <div className="document-editor-shell">
          <MDXEditor
            key={selectedDocument.id}
            markdown={selectedDocument.markdown}
            onChange={(markdown) => onUpdateDocument(selectedDocument.id, markdown)}
            plugins={plugins}
            className="document-mdx-editor"
            contentEditableClassName="document-mdx-content"
          />
        </div>
      </section>
    </main>
  );
}

function DocumentTreeBranch({
  node,
  level,
  selectedTreeNodeId,
  selectedDocumentId,
  onSelectDocument,
  onSelectTreeNode,
  onReorderTree,
}: {
  node: DocumentTreeNode;
  level: number;
  selectedTreeNodeId: string;
  selectedDocumentId: string;
  onSelectDocument: (id: string) => void;
  onSelectTreeNode: (id: string) => void;
  onReorderTree: (draggedId: string, targetId: string, position: "before" | "after" | "inside") => void;
}) {
  const selected = node.id === selectedTreeNodeId;
  const open = node.documentId === selectedDocumentId;
  return (
    <div className="document-tree-branch">
      <button
        type="button"
        className={`document-tree-row document-tree-row-${node.type} ${selected ? "is-selected" : ""} ${open ? "is-active" : ""}`}
        style={{ "--document-tree-level": level } as CSSProperties}
        draggable={node.type !== "root"}
        onClick={() => onSelectTreeNode(node.id)}
        onDoubleClick={() => {
          if (node.documentId) onSelectDocument(node.documentId);
        }}
        onDragStart={(event) => {
          if (node.type === "root") {
            event.preventDefault();
            return;
          }
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/document-tree-node-id", node.id);
        }}
        onDragOver={(event) => {
          if (node.type === "root") return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
        }}
        onDrop={(event) => {
          event.preventDefault();
          const draggedId = event.dataTransfer.getData("text/document-tree-node-id");
          if (!draggedId || draggedId === node.id || node.type === "root") return;
          const rect = event.currentTarget.getBoundingClientRect();
          const y = event.clientY - rect.top;
          const position = node.type !== "document" && y > rect.height * 0.34 && y < rect.height * 0.66
            ? "inside"
            : y < rect.height / 2
              ? "before"
              : "after";
          onReorderTree(draggedId, node.id, position);
        }}
        title={node.documentId ? "ダブルクリックで開く" : undefined}
      >
        <span className="document-tree-icon">{node.icon}</span>
        <span>{node.title}</span>
      </button>
      {node.children?.length ? (
        <div className="document-tree-children">
          {node.children.map((child) => (
            <DocumentTreeBranch
              key={child.id}
              node={child}
              level={level + 1}
              selectedTreeNodeId={selectedTreeNodeId}
              selectedDocumentId={selectedDocumentId}
              onSelectDocument={onSelectDocument}
              onSelectTreeNode={onSelectTreeNode}
              onReorderTree={onReorderTree}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
function AssetView({ project, onJump }: { project: Project; onJump: (id: string) => void }) {
  const assets = useMemo(() => calculateAssets(project), [project]);
  const missing = assets.filter((asset) => asset.missing).length;
  const screens = project.nodes.filter(isScreenNode);

  return (
    <main className="asset-view">
      <section className="asset-summary">
        <div>
          <span className="eyebrow">Asset Extraction</span>
          <h2>必要アセット</h2>
          <p>画面やDBから参照されている素材を確認します。</p>
        </div>
        <div className="metric-grid">
          <Metric label="画面" value={screens.length} />
          <Metric label="アセット" value={assets.length} />
          <Metric label="未設定" value={missing} tone={missing ? "danger" : "ok"} />
        </div>
      </section>
      <section className="asset-table-section">
        <div className="section-toolbar">
          <div className="search-box">
            <Search size={16} />
            <input placeholder="アセットを検索" />
          </div>
          <div className="segmented">
            <button className="is-active">概要</button>
            <button>CSV</button>
            <button>JSON</button>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>状態</th>
                <th>種類</th>
                <th>DB</th>
                <th>項目</th>
                <th>メモ</th>
                <th>?</th>
                <th>使用画面</th>
              </tr>
            </thead>
            <tbody>
              {assets.map((asset) => (
                <tr key={asset.key}>
                  <td>
                    <span className={`status-pill ${asset.missing ? "danger" : "ok"}`}>
                      {asset.missing ? "未設定" : "OK"}
                    </span>
                  </td>
                  <td>{asset.kind}</td>
                  <td>{asset.dbName}</td>
                  <td><code>{asset.recordId}</code></td>
                  <td>{asset.fieldName}</td>
                  <td className="asset-value">{asset.value || "-"}</td>
                  <td>
                    {asset.usedBy.map((screenName) => {
                      const screen = screens.find((candidate) => candidate.name === screenName);
                      return (
                        <button
                          className="inline-link"
                          key={screenName}
                          onClick={() => screen && onJump(screen.id)}
                        >
                          {screenName}
                        </button>
                      );
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

function Metric({ label, value, tone }: { label: string; value: number; tone?: "danger" | "ok" }) {
  return (
    <div className={`metric ${tone ?? ""}`}>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function UiDesignWorkspace({
  project,
  selectedNodeId,
  onSelectNode,
  useScreenLink,
  projectPenpotFile,
  penpotScreenUrls,
  lastPenpotUrl,
  onProjectPenpotFileReady,
  onSavePenpotLink,
  onClearPenpotLink,
  onRememberPenpotUrl,
  onSavePenpotPreview,
  onUpdateScreen,
  onShowToast,
}: {
  project: Project;
  selectedNodeId: string;
  onSelectNode: (id: string) => void;
  useScreenLink: boolean;
  projectPenpotFile?: PenpotFileBinding;
  penpotScreenUrls: Record<string, string>;
  lastPenpotUrl: string;
  onProjectPenpotFileReady: (penpotFile: PenpotFileBinding) => void;
  onSavePenpotLink: (screenId: string, rawUrl: string) => string | null;
  onClearPenpotLink: (screenId: string) => void;
  onRememberPenpotUrl: (url: string) => void;
  onSavePenpotPreview: (screenId: string, dataUrl: string) => void;
  onUpdateScreen: (screenId: string, patch: Partial<ScreenNode>) => void;
  onShowToast: (message: string) => void;
}) {
  const screens = project.nodes.filter(isScreenNode);
  const selectedScreen = screens.find((node) => node.id === selectedNodeId) ?? screens[0];
  const [linkInput, setLinkInput] = useState("");
  const [linkMessage, setLinkMessage] = useState("");
  const [penpotDebug, setPenpotDebug] = useState<PenpotDebugState>({
    status: "未実行",
    message: "保存ボタンを押すと、Penpot bridgeとexport APIの状態を表示します。",
    targetOrigin: PENPOT_ORIGIN,
    frameReady: false,
  });
  const penpotFrameRef = useRef<HTMLIFrameElement | null>(null);
  const pendingPenpotLinkRequestRef = useRef<{ requestId: string; timeoutId: number } | null>(null);
  const savedScreenUrl = selectedScreen && useScreenLink ? penpotScreenUrls[selectedScreen.id] : undefined;
  const registeredScreenUrl = selectedScreen ? penpotScreenUrls[selectedScreen.id] : undefined;
  const penpotUrl = savedScreenUrl ?? lastPenpotUrl ?? projectPenpotFile?.url ?? DEFAULT_PENPOT_WORKSPACE_URL;
  const penpotFrameUrl = `/api/planningtool/open-penpot?to=${encodeURIComponent(penpotUrl)}`;
  const [penpotSessionReady, setPenpotSessionReady] = useState(false);

  useEffect(() => {
    setLinkInput(registeredScreenUrl ?? "");
    setLinkMessage("");
    setPenpotDebug((current) => ({
      ...current,
      saveTargetScreenId: selectedScreen?.id,
      saveTargetScreenName: selectedScreen?.name,
      normalizedUrl: registeredScreenUrl ?? null,
      previewSaved: undefined,
    }));
  }, [registeredScreenUrl, selectedScreen?.id, selectedScreen?.name]);

  useEffect(() => {
    return () => {
      if (pendingPenpotLinkRequestRef.current) {
        window.clearTimeout(pendingPenpotLinkRequestRef.current.timeoutId);
        pendingPenpotLinkRequestRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setPenpotSessionReady(false);
    fetch(PENPOT_FILE_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        projectName: project.project.name,
        penpotFile: projectPenpotFile,
      }),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Penpotファイルを準備できませんでした: ${response.status}`);
        const data = await response.json() as { penpotFile?: PenpotFileBinding };
        if (!data.penpotFile) throw new Error("Penpotファイル情報を取得できませんでした。");
        if (!cancelled) {
          document.cookie = PENPOT_LOCAL_SESSION_COOKIE;
          onProjectPenpotFileReady(data.penpotFile);
          onRememberPenpotUrl(data.penpotFile.url);
          setPenpotSessionReady(true);
          setPenpotDebug((current) => ({ ...current, frameReady: false }));
        }
      })
      .catch((error) => {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : "Penpotファイルを準備できませんでした。";
        setLinkMessage(message);
        setPenpotDebug((current) => ({ ...current, status: "エラー", message, frameReady: false }));
      });
    return () => {
      cancelled = true;
    };
  }, [project.project.name, projectPenpotFile?.fileId]);

  useEffect(() => {
    async function handlePenpotMessage(event: MessageEvent) {
      if (event.origin !== PENPOT_ORIGIN) return;

      const data = event.data;
      if (!data || data.source !== "penpot" || data.type !== "penpot:current-link") return;

      const pending = pendingPenpotLinkRequestRef.current;
      if (!pending || data.requestId !== pending.requestId) return;

      window.clearTimeout(pending.timeoutId);
      pendingPenpotLinkRequestRef.current = null;

      if (!selectedScreen) return;

      const bridge = typeof data.debug === "object" && data.debug ? data.debug as PenpotBridgeDebug : undefined;
      const href = typeof data.href === "string" ? data.href : "";
      if (!href) {
        const message = typeof data.linkError === "string" ? data.linkError : "選択中オブジェクトのURLを取得できませんでした。";
        setLinkMessage(message);
        setPenpotDebug((current) => ({
          ...current,
          status: "応答あり",
          message,
          respondedAt: new Date().toLocaleTimeString(),
          bridge,
          previewSaved: false,
        }));
        return;
      }

      let previewDataUrl = typeof data.previewDataUrl === "string" ? data.previewDataUrl : "";
      if (!previewDataUrl.startsWith("data:image/")) {
        const detail = typeof data.previewError === "string" ? ` ${data.previewError}` : "";
        const message = `Penpot Export画像を取得できませんでした。画面ノードには登録していません。${detail}`;
        setLinkMessage(message);
        setPenpotDebug((current) => ({
          ...current,
          status: "応答あり",
          message,
          respondedAt: new Date().toLocaleTimeString(),
          bridge,
          previewSaved: false,
        }));
        return;
      }

      const normalized = onSavePenpotLink(selectedScreen.id, href);
      if (!normalized) {
        const message = "画像は取得しましたが、取得したURLを画面ノードに登録できませんでした。";
        setLinkMessage(message);
        setPenpotDebug((current) => ({
          ...current,
          status: "応答あり",
          message,
          respondedAt: new Date().toLocaleTimeString(),
          normalizedUrl: null,
          bridge,
          previewSaved: false,
        }));
        return;
      }

      setLinkInput(normalized);
      onRememberPenpotUrl(normalized);
      onSavePenpotPreview(selectedScreen.id, previewDataUrl);
      const message = "Penpot Board URLとExport画像を画面ノードに登録しました。";
      setLinkMessage(message);
      onShowToast(message);
      setPenpotDebug((current) => ({
        ...current,
        status: "応答あり",
        message,
        respondedAt: new Date().toLocaleTimeString(),
        normalizedUrl: normalized,
        bridge,
        previewSaved: true,
      }));
    }

    window.addEventListener("message", handlePenpotMessage);
    return () => window.removeEventListener("message", handlePenpotMessage);
  }, [onRememberPenpotUrl, onSavePenpotLink, onSavePenpotPreview, selectedScreen]);

  if (!selectedScreen) {
    return (
      <main className="ui-design-workspace">
        <p className="ui-design-empty">UIデザインを編集する画面ノードを作成してください。</p>
      </main>
    );
  }

  function requestCurrentPenpotLink() {
    const frameWindow = penpotFrameRef.current?.contentWindow;
    if (!penpotSessionReady || !frameWindow) {
      const message = "Penpotを読み込み中です。";
      setLinkMessage(message);
      setPenpotDebug((current) => ({
        ...current,
        status: "エラー",
        message,
        requestedAt: new Date().toLocaleTimeString(),
        requestId: undefined,
        frameReady: false,
        saveTargetScreenId: selectedScreen.id,
        saveTargetScreenName: selectedScreen.name,
        bridge: undefined,
        previewSaved: false,
      }));
      return;
    }

    if (pendingPenpotLinkRequestRef.current) {
      window.clearTimeout(pendingPenpotLinkRequestRef.current.timeoutId);
      pendingPenpotLinkRequestRef.current = null;
    }

    const requestId = `penpot-link-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const timeoutId = window.setTimeout(() => {
      const pending = pendingPenpotLinkRequestRef.current;
      if (!pending || pending.requestId !== requestId) return;
      pendingPenpotLinkRequestRef.current = null;
      const message = "Penpotから選択中オブジェクトのURL取得、またはExport起動の応答を受け取れませんでした。";
      setLinkMessage(message);
      setPenpotDebug((current) => ({
        ...current,
        status: "タイムアウト",
        message,
        respondedAt: new Date().toLocaleTimeString(),
        frameReady: true,
        previewSaved: false,
      }));
    }, PENPOT_LINK_REQUEST_TIMEOUT_MS);

    pendingPenpotLinkRequestRef.current = { requestId, timeoutId };
    const message = "Penpotから選択中オブジェクトのURLと画像を取得しています。";
    setLinkMessage(message);
    setPenpotDebug({
      status: "確認中",
      message,
      requestedAt: new Date().toLocaleTimeString(),
      requestId,
      targetOrigin: PENPOT_ORIGIN,
      frameReady: true,
      saveTargetScreenId: selectedScreen.id,
      saveTargetScreenName: selectedScreen.name,
      normalizedUrl: registeredScreenUrl ?? null,
      previewSaved: undefined,
    });
    frameWindow.postMessage(
      { source: "planning-tool", type: "penpot:get-current-link", requestId },
      PENPOT_ORIGIN,
    );
  }

  function jumpToRegisteredPenpotLink() {
    if (!registeredScreenUrl) return;
    onRememberPenpotUrl(registeredScreenUrl);
    setLinkInput(registeredScreenUrl);
    setPenpotDebug((current) => ({ ...current, frameReady: false, normalizedUrl: registeredScreenUrl }));
  }

  return (
    <main className="ui-design-workspace">
      <header className="ui-design-mode-head">
        <div className="ui-design-screen-block">
          {selectedScreen.image ? (
            <button type="button" className="ui-design-current-image" aria-label="現在の画像を表示">
              <img src={selectedScreen.image} alt="" />
              <span className="ui-design-current-image-popover">
                <img src={selectedScreen.image} alt="" />
              </span>
            </button>
          ) : (
            <div className="ui-design-current-image is-empty" aria-hidden="true">
              <span>No Image</span>
            </div>
          )}
          <div className="ui-design-screen-fields">
            <label className="ui-design-screen-select">
              <span>編集中の画面</span>
              <select value={selectedScreen.id} onChange={(event) => onSelectNode(event.target.value)}>
                {screens.map((screen) => (
                  <option key={screen.id} value={screen.id}>{screen.icon} {screen.name}</option>
                ))}
              </select>
            </label>
            <label className="ui-design-aspect-select">
              <span>画面比率</span>
              <select
                value={selectedScreen.aspectRatio}
                onChange={(event) =>
                  onUpdateScreen(selectedScreen.id, { aspectRatio: event.target.value as AspectRatio })
                }
              >
                {aspectRatioOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <div className="penpot-link-panel">
          <label>
            <span>Penpotリンク</span>
            <input
              value={linkInput}
              placeholder="Penpotで選択中のリンクを保存"
              readOnly
            />
          </label>
          <div className="penpot-link-actions">
            <button type="button" onClick={requestCurrentPenpotLink}>保存</button>
            {registeredScreenUrl ? (
              <button type="button" onClick={jumpToRegisteredPenpotLink}>ジャンプ</button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                onClearPenpotLink(selectedScreen.id);
                setLinkInput("");
                setLinkMessage("この画面ノードのPenpotリンクを解除しました。");
                setPenpotDebug((current) => ({
                  ...current,
                  message: "この画面ノードのPenpotリンクを解除しました。",
                  saveTargetScreenId: selectedScreen.id,
                  saveTargetScreenName: selectedScreen.name,
                  normalizedUrl: null,
                  previewSaved: undefined,
                }));
              }}
              disabled={!registeredScreenUrl}
            >
              解除
            </button>
          </div>
        </div>
      </header>
      <section className="penpot-mode-shell">
        {penpotSessionReady ? (
          <iframe
            ref={penpotFrameRef}
            key={`${penpotUrl}:${PENPOT_BRIDGE_VERSION}`}
            className="penpot-mode-frame"
            title={`Penpot - ${selectedScreen.name}`}
            src={penpotFrameUrl}
            allow="clipboard-read *; clipboard-write *; fullscreen *"
            onLoad={() => {
              onRememberPenpotUrl(penpotUrl);
              setPenpotDebug((current) => ({ ...current, frameReady: true }));
            }}
          />
        ) : (
          <div className="penpot-loading">Penpotを準備しています。</div>
        )}
      </section>
    </main>
  );
}

type AddableNodeType = "screen" | "process" | "db" | "group";

type AddDialogState = {
  screenX: number;
  screenY: number;
  flowX: number;
  flowY: number;
};

type ConfirmDialogState = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
};

function addHistory(node: ProjectNode, label: string): ProjectNode {
  return {
    ...node,
    history: [
      {
        id: `h-${Date.now()}`,
        at: new Intl.DateTimeFormat("ja-JP", {
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date()),
        label,
      },
      ...node.history,
    ],
  } as ProjectNode;
}

function makeNodeId(type: AddableNodeType) {
  return `${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function createScreenNode(index: number, x: number, y: number, aspectRatio: AspectRatio): ScreenNode {
  return {
    id: makeNodeId("screen"),
    type: "screen",
    name: `新規画面 ${index}`,
    icon: "🖼️",
    image: "",
    aspectRatio,
    memo: "",
    tags: ["draft"],
    x,
    y,
    width: DEFAULT_NODE_SIZES.screen.width,
    height: DEFAULT_NODE_SIZES.screen.height,
    history: [{ id: `h-new-${index}`, at: "now", label: "画面ノードを作成" }],
    tree: [],
  };
}

function createProcessNode(index: number, x: number, y: number): ProcessNode {
  return {
    id: makeNodeId("process"),
    type: "process",
    name: `新規処理 ${index}`,
    icon: "⚙️",
    memo: "",
    tags: ["draft"],
    x,
    y,
    width: DEFAULT_NODE_SIZES.process.width,
    height: DEFAULT_NODE_SIZES.process.height,
    history: [{ id: `h-process-${index}`, at: "now", label: "処理ノードを作成" }],
    tree: [
      { id: `input-${index}`, type: "folder", icon: "📥", label: "Input", children: [] },
      { id: `process-${index}`, type: "folder", icon: "⚙️", label: "Process", children: [] },
      { id: `output-${index}`, type: "folder", icon: "📤", label: "Output", children: [] },
    ],
  };
}

function createDbNode(index: number, x: number, y: number): DbNode {
  return {
    id: makeNodeId("db"),
    type: "db",
    name: `新規DB ${index}`,
    icon: "🗄️",
    memo: "",
    tags: ["draft", "db"],
    x,
    y,
    width: DEFAULT_NODE_SIZES.db.width,
    height: DEFAULT_NODE_SIZES.db.height,
    history: [{ id: `h-db-${index}`, at: "now", label: "DBノードを作成" }],
    schema: [
      { name: "名前", type: "text", required: true },
      { name: "値", type: "text", required: false },
    ],
    records: [
      {
        id: "record_001",
        fields: { "名前": "", "値": "" },
        meta: { createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      },
    ],
  };
}

function createGroupNode(index: number, x: number, y: number): ProjectNode {
  return {
    id: makeNodeId("group"),
    type: "group",
    name: `新規セクション ${index}`,
    icon: "📁",
    memo: "",
    tags: ["section"],
    x,
    y,
    width: DEFAULT_NODE_SIZES.group.width,
    height: DEFAULT_NODE_SIZES.group.height,
    color: "#f3f0ea",
    children: [],
    history: [{ id: `h-group-${index}`, at: "now", label: "セクションを作成" }],
  };
}

function createRecordForDb(db: DbNode): DbRecord {
  const id = `record_${String(db.records.length + 1).padStart(3, "0")}`;
  return {
    id,
    fields: Object.fromEntries(
      db.schema.map((field) => [field.name, field.default ?? ""]),
    ),
    meta: { createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  };
}

function NodeAddPopover({
  dialog,
  onCreate,
  onClose,
}: {
  dialog: AddDialogState;
  onCreate: (type: AddableNodeType) => void;
  onClose: () => void;
}) {
  return (
    <div className="node-add-layer" onMouseDown={onClose}>
      <div
        className="node-add-popover"
        style={{ left: dialog.screenX, top: dialog.screenY }}
        onMouseDown={(event) => {
          if (!(event.target as HTMLElement).closest("button")) onClose();
          event.stopPropagation();
        }}
        onMouseLeave={onClose}
      >
        <button className="add-group" onClick={() => onCreate("group")}>
          📁 セクション
        </button>
        <button className="add-screen" onClick={() => onCreate("screen")}>
          🖼️画面
        </button>
        <button className="add-process" onClick={() => onCreate("process")}>
          ⚙️処理
        </button>
        <button className="add-db" onClick={() => onCreate("db")}>
          🗄️DB
        </button>
      </div>
    </div>
  );
}

function AppConfirmDialog({
  dialog,
  onConfirm,
  onCancel,
}: {
  dialog: ConfirmDialogState | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!dialog) return null;

  return (
    <div className="confirm-layer" onMouseDown={onCancel}>
      <div className="confirm-dialog" onMouseDown={(event) => event.stopPropagation()}>
        <h2>{dialog.title}</h2>
        <p>{dialog.message}</p>
        <div className="confirm-actions">
          <button type="button" className={dialog.danger ? "danger" : undefined} onClick={onConfirm}>
            {dialog.confirmLabel ?? "OK"}
          </button>
          <button type="button" onClick={onCancel}>{dialog.cancelLabel ?? "キャンセル"}</button>
        </div>
      </div>
    </div>
  );
}

function DeleteConfirmDialog({
  node,
  onConfirm,
  onCancel,
}: {
  node?: ProjectNode;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <AppConfirmDialog
      dialog={node ? {
        title: "削除しますか？",
        message: formatNodeTitle(node),
        confirmLabel: "削除",
        cancelLabel: "キャンセル",
        danger: true,
        onConfirm,
      } : null}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}

function ProjectFileDialog({
  mode,
  projectName,
  projectFileId,
  projects,
  newProjectName,
  selectedLoadProjectId,
  onNewProjectNameChange,
  onSelectedLoadProjectIdChange,
  onCreate,
  onSave,
  onLoad,
  onClose,
}: {
  mode: "new" | "save" | "load";
  projectName: string;
  projectFileId: string;
  projects: ProjectFileSummary[];
  newProjectName: string;
  selectedLoadProjectId: string;
  onNewProjectNameChange: (value: string) => void;
  onSelectedLoadProjectIdChange: (value: string) => void;
  onCreate: () => void;
  onSave: () => void;
  onLoad: () => void;
  onClose: () => void;
}) {
  const title = mode === "new" ? "プロジェクト作成" : mode === "save" ? "プロジェクト保存" : "プロジェクト読込";

  return (
    <div className="project-dialog-layer" onMouseDown={onClose}>
      <div className="project-dialog" onMouseDown={(event) => event.stopPropagation()}>
        <div className="project-dialog-head">
          <h2>{title}</h2>
          <button type="button" onClick={onClose}>×</button>
        </div>
        {mode === "new" ? (
          <div className="project-dialog-body">
            <label>
              <span>プロジェクト名</span>
              <input value={newProjectName} onChange={(event) => onNewProjectNameChange(event.target.value)} />
            </label>
            <button type="button" onClick={onCreate} disabled={!newProjectName.trim()}>作成</button>
          </div>
        ) : null}
        {mode === "save" ? (
          <div className="project-dialog-body">
            <dl>
              <dt>プロジェクト</dt>
              <dd>{projectName}</dd>
              <dt>ファイルID</dt>
              <dd><code>{projectFileId}</code></dd>
            </dl>
            <button type="button" onClick={onSave}>保存</button>
          </div>
        ) : null}
        {mode === "load" ? (
          <div className="project-dialog-body">
            <div className="project-file-list">
              {projects.map((projectFile) => (
                <button
                  key={projectFile.id}
                  type="button"
                  className={projectFile.id === selectedLoadProjectId ? "is-active" : ""}
                  onClick={() => onSelectedLoadProjectIdChange(projectFile.id)}
                >
                  <span>{projectFile.name}</span>
                  <code>{projectFile.id}</code>
                </button>
              ))}
              {!projects.length ? <p className="muted">保存済みプロジェクトがありません。</p> : null}
            </div>
            <button type="button" onClick={onLoad} disabled={!selectedLoadProjectId}>読込</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function App() {
  const [initialProjectFileId] = useState(readLastProjectFileId);
  const [storedPlanningProject] = useState(() => readStoredPlanningProject(initialProjectFileId));
  const [currentProjectFileId, setCurrentProjectFileId] = useState(initialProjectFileId);
  const [project, setProject] = useState<Project>(storedPlanningProject.project);
  const [documents, setDocuments] = useState<Record<string, MarkdownDocument>>(storedPlanningProject.documents);
  const [documentTreeRoot, setDocumentTreeRoot] = useState<DocumentTreeNode>(storedPlanningProject.documentTreeRoot);
  const [selectedDocumentId, setSelectedDocumentId] = useState(storedPlanningProject.selectedDocumentId ?? "project-overview");
  const [selectedDocumentTreeNodeId, setSelectedDocumentTreeNodeId] = useState(storedPlanningProject.selectedDocumentTreeNodeId ?? "doc-project-overview");
  const [openDocumentIds, setOpenDocumentIds] = useState<string[]>(storedPlanningProject.openDocumentIds ?? ["project-overview"]);
  const [selectedNodeId, setSelectedNodeId] = useState(storedPlanningProject.selectedNodeId ?? "screen-title");
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>(storedPlanningProject.selectedNodeIds ?? ["screen-title"]);
  const [workspace, setWorkspace] = useState<WorkspaceName>(storedPlanningProject.workspace ?? "board");
  const [tab, setTab] = useState<string>(storedPlanningProject.tab ?? "構成ツリー");
  const [savedState, setSavedState] = useState<"saved" | "saving" | "error">("saved");
  const [selectedDatabaseId, setSelectedDatabaseId] = useState(storedPlanningProject.selectedDatabaseId ?? "db-assets");
  const [flowInstance, setFlowInstance] = useState<ReactFlowInstance<Node<BoardNodeData>, FlowEdge> | null>(null);
  const [addDialog, setAddDialog] = useState<AddDialogState | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(storedPlanningProject.selectedEdgeId ?? null);
  const [penpotScreenUrls, setPenpotScreenUrls] = useState<Record<string, string>>(
    storedPlanningProject.penpotScreenUrls ?? readStoredPenpotScreenUrls(),
  );
  const [lastPenpotUrl, setLastPenpotUrl] = useState(
    storedPlanningProject.lastPenpotUrl ?? getProjectPenpotUrl(storedPlanningProject.project) ?? readStoredPenpotLastUrl(),
  );
  const [uiDesignLinkMode, setUiDesignLinkMode] = useState<"last" | "screen">("last");
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [projectDialogMode, setProjectDialogMode] = useState<"new" | "save" | "load" | null>(null);
  const [projectFiles, setProjectFiles] = useState<ProjectFileSummary[]>([]);
  const [newProjectName, setNewProjectName] = useState("新規プロジェクト");
  const [selectedLoadProjectId, setSelectedLoadProjectId] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  const projectMenuRef = useRef<HTMLDivElement | null>(null);
  const projectSaveMountedRef = useRef(false);
  const latestStoredPlanningProjectRef = useRef<StoredPlanningProject>(storedPlanningProject);

  const flowNodes = useMemo(
    () => makeFlowNodes(project, selectedNodeIds, requestDeleteNode, updateNode, resizeNode),
    [project, selectedNodeIds],
  );
  const flowEdges = useMemo(() => makeFlowEdges(project, selectedEdgeId), [project, selectedEdgeId]);
  const selectedNode = findNode(project, selectedNodeId);
  const selectedEdge = selectedEdgeId ? project.edges.find((edge) => edge.id === selectedEdgeId) : undefined;
  const deleteTargetNode = deleteTargetId ? findNode(project, deleteTargetId) : undefined;

  useEffect(() => {
    if (!toastMessage) return undefined;
    const timeoutId = window.setTimeout(() => setToastMessage(""), 3200);
    return () => window.clearTimeout(timeoutId);
  }, [toastMessage]);

  useEffect(() => {
    window.localStorage.setItem(PENPOT_SCREEN_URLS_STORAGE_KEY, JSON.stringify(penpotScreenUrls));
  }, [penpotScreenUrls]);

  useEffect(() => {
    window.localStorage.setItem(PENPOT_LAST_URL_STORAGE_KEY, lastPenpotUrl);
  }, [lastPenpotUrl]);

  function buildStoredPlanningProject(): StoredPlanningProject {
    return {
      version: 1,
      project: {
        ...project,
        project: { ...project.project, id: currentProjectFileId },
      },
      documents,
      documentTreeRoot,
      penpotScreenUrls,
      lastPenpotUrl,
      selectedDocumentId,
      selectedDocumentTreeNodeId,
      openDocumentIds,
      selectedNodeId,
      selectedNodeIds,
      selectedEdgeId,
      workspace,
      tab,
      selectedDatabaseId,
    };
  }

  function applyStoredPlanningProject(state: StoredPlanningProject) {
    setProject(state.project);
    setDocuments(state.documents);
    setDocumentTreeRoot(state.documentTreeRoot);
    setSelectedDocumentId(state.selectedDocumentId ?? "project-overview");
    setSelectedDocumentTreeNodeId(state.selectedDocumentTreeNodeId ?? "doc-project-overview");
    setOpenDocumentIds(state.openDocumentIds ?? ["project-overview"]);
    setSelectedNodeId(state.selectedNodeId ?? "screen-title");
    setSelectedNodeIds(state.selectedNodeIds ?? ["screen-title"]);
    setSelectedEdgeId(state.selectedEdgeId ?? null);
    setPenpotScreenUrls(state.penpotScreenUrls ?? {});
    setLastPenpotUrl(state.lastPenpotUrl ?? getProjectPenpotUrl(state.project));
    setWorkspace(state.workspace ?? "board");
    setTab(state.tab ?? "構成ツリー");
    setSelectedDatabaseId(state.selectedDatabaseId ?? getDefaultDatabaseId(state.project));
  }

  function rememberProjectFileId(projectFileId: string) {
    setCurrentProjectFileId(projectFileId);
    window.localStorage.setItem(LAST_PROJECT_FILE_ID_STORAGE_KEY, projectFileId);
  }

  function confirmAppDialog() {
    const action = confirmDialog?.onConfirm;
    setConfirmDialog(null);
    action?.();
  }

  function saveProjectState(state = buildStoredPlanningProject(), projectFileId = currentProjectFileId) {
    const normalized = normalizeStoredPlanningProject({
      ...state,
      project: {
        ...state.project,
        project: { ...state.project.project, id: projectFileId },
      },
    });
    latestStoredPlanningProjectRef.current = normalized;
    const body = JSON.stringify(normalized);
    window.localStorage.setItem(getPlanningProjectStorageKey(projectFileId), body);
    return fetch(getPlanningProjectFileEndpoint(projectFileId), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    }).then((response) => {
      if (!response.ok) throw new Error(`project_state_save_failed:${response.status}`);
      setSavedState("saved");
      return normalized;
    });
  }

  function refreshProjectFiles() {
    fetch(PROJECT_FILES_ENDPOINT, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`project_files_failed:${response.status}`);
        const data = await response.json() as { projects?: ProjectFileSummary[] };
        const nextProjects = [...(data.projects ?? [])].sort((a, b) => a.name.localeCompare(b.name, "ja"));
        setProjectFiles(nextProjects);
        setSelectedLoadProjectId((current) => current || nextProjects[0]?.id || "");
      })
      .catch(() => setProjectFiles([]));
  }

  function openProjectDialog(mode: "new" | "save" | "load") {
    setProjectMenuOpen(false);
    setProjectDialogMode(mode);
    if (mode === "load") refreshProjectFiles();
    if (mode === "new") setNewProjectName("新規プロジェクト");
  }

  function switchWorkspace(nextWorkspace: WorkspaceName) {
    setProjectMenuOpen(false);
    setAddDialog(null);
    setWorkspace(nextWorkspace);
  }

  function createProjectFile() {
    const name = newProjectName.trim();
    if (!name) return;
    const projectFileId = createProjectFileId(name);
    const state = createInitialStoredPlanningProject(name, projectFileId);
    rememberProjectFileId(projectFileId);
    applyStoredPlanningProject(state);
    setProjectDialogMode(null);
    setSavedState("saving");
    saveProjectState(state, projectFileId).catch(() => setSavedState("error"));
  }

  function saveCurrentProjectFile() {
    setProjectDialogMode(null);
    setSavedState("saving");
    saveProjectState().catch(() => setSavedState("error"));
  }

  function loadProjectFile() {
    if (!selectedLoadProjectId) return;
    fetch(getPlanningProjectFileEndpoint(selectedLoadProjectId), { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`project_state_load_failed:${response.status}`);
        return await response.json() as unknown;
      })
      .then((data) => {
        if (!isStoredPlanningProject(data)) throw new Error("invalid_project_state");
        const state = normalizeStoredPlanningProject(data);
        rememberProjectFileId(selectedLoadProjectId);
        latestStoredPlanningProjectRef.current = state;
        applyStoredPlanningProject(state);
        window.localStorage.setItem(getPlanningProjectStorageKey(selectedLoadProjectId), JSON.stringify(state));
        setProjectDialogMode(null);
        setSavedState("saved");
      })
      .catch(() => setSavedState("error"));
  }

  useEffect(() => {
    latestStoredPlanningProjectRef.current = buildStoredPlanningProject();
  });

  useEffect(() => {
    let cancelled = false;
    fetch(getPlanningProjectFileEndpoint(currentProjectFileId), { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 404) return null;
        if (!response.ok) throw new Error(`project_state_load_failed:${response.status}`);
        return await response.json() as unknown;
      })
      .then((data) => {
        if (cancelled || !data || !isStoredPlanningProject(data)) return;
        const state = normalizeStoredPlanningProject(data);
        latestStoredPlanningProjectRef.current = state;
        rememberProjectFileId(currentProjectFileId);
        applyStoredPlanningProject(state);
        window.localStorage.setItem(getPlanningProjectStorageKey(currentProjectFileId), JSON.stringify(state));
        setSavedState("saved");
      })
      .catch(() => {
        const state = readStoredPlanningProject();
        latestStoredPlanningProjectRef.current = state;
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!projectSaveMountedRef.current) {
      projectSaveMountedRef.current = true;
      return;
    }

    const timeoutId = window.setTimeout(() => {
      try {
        saveProjectState().catch(() => setSavedState("error"));
      } catch {
        setSavedState("error");
      }
    }, 250);

    return () => window.clearTimeout(timeoutId);
  }, [
    documentTreeRoot,
    documents,
    currentProjectFileId,
    lastPenpotUrl,
    openDocumentIds,
    penpotScreenUrls,
    project,
    selectedDatabaseId,
    selectedDocumentId,
    selectedDocumentTreeNodeId,
    selectedEdgeId,
    selectedNodeId,
    selectedNodeIds,
    tab,
    workspace,
  ]);

  useEffect(() => {
    if (!projectMenuOpen) return;

    function closeProjectMenu() {
      setProjectMenuOpen(false);
    }

    function closeProjectMenuOnOutsidePointer(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && projectMenuRef.current?.contains(target)) return;
      closeProjectMenu();
    }

    document.addEventListener("pointerdown", closeProjectMenuOnOutsidePointer);
    window.addEventListener("blur", closeProjectMenu);
    return () => {
      document.removeEventListener("pointerdown", closeProjectMenuOnOutsidePointer);
      window.removeEventListener("blur", closeProjectMenu);
    };
  }, [projectMenuOpen]);

  function markDirty() {
    setSavedState("saving");
  }

  useEffect(() => {
    function flushProjectState() {
      try {
        const body = JSON.stringify(latestStoredPlanningProjectRef.current);
        window.localStorage.setItem(getPlanningProjectStorageKey(currentProjectFileId), body);
        const blob = new Blob([body], { type: "application/json" });
        navigator.sendBeacon?.(getPlanningProjectFileEndpoint(currentProjectFileId), blob);
      } catch {
        // Closing the browser should not block on UI state updates.
      }
    }

    window.addEventListener("pagehide", flushProjectState);
    window.addEventListener("beforeunload", flushProjectState);
    return () => {
      window.removeEventListener("pagehide", flushProjectState);
      window.removeEventListener("beforeunload", flushProjectState);
    };
  }, [currentProjectFileId]);

  function openDocument(id: string) {
    if (!documents[id]) return;
    setSelectedDocumentId(id);
    const treeNode = findDocumentTreeNode(documentTreeRoot, id);
    if (treeNode) setSelectedDocumentTreeNodeId(treeNode.node.id);
    setOpenDocumentIds((current) => current.includes(id) ? current : [...current, id]);
  }

  function closeDocument(id: string) {
    setOpenDocumentIds((current) => {
      const next = current.filter((documentId) => documentId !== id);
      if (selectedDocumentId === id) {
        const fallback = next[next.length - 1] ?? "getting-started";
        setSelectedDocumentId(fallback);
        const treeNode = findDocumentTreeNode(documentTreeRoot, fallback);
        if (treeNode) setSelectedDocumentTreeNodeId(treeNode.node.id);
      }
      return next.length ? next : ["getting-started"];
    });
  }

  function selectDocumentTreeNode(id: string) {
    setSelectedDocumentTreeNodeId(id);
  }

  function getDocumentInsertParent() {
    const selectedInfo = findDocumentTreeNodeById(documentTreeRoot, selectedDocumentTreeNodeId);
    const selected = selectedInfo?.node ?? documentTreeRoot;
    if (selected.type === "root" || selected.type === "folder") return selected;
    return selectedInfo?.parent ?? documentTreeRoot;
  }

  function createDocumentFolder() {
    const index = Date.now().toString(36).slice(-4);
    const parent = getDocumentInsertParent();
    const folderDocument: MarkdownDocument = {
      id: `folder-doc-${index}`,
      title: "・ｽV・ｽK・ｽt・ｽH・ｽ・ｽ・ｽ_",
      slug: `new-folder-${index}`,
      attachments: [],
      markdown: "# ・ｽV・ｽK・ｽt・ｽH・ｽ・ｽ・ｽ_\n\n・ｽ・ｽ・ｽﾌフ・ｽH・ｽ・ｽ・ｽ_・ｽﾉ難ｿｽ・ｽ・ｽ・ｽh・ｽL・ｽ・ｽ・ｽ・ｽ・ｽ・ｽ・ｽg・ｽﾌ目的・ｽ・ｽ・ｽ・ｽ・ｽ・ｽﾜゑｿｽ・ｽB\n",
    };
    const folderNode: DocumentTreeNode = {
      id: `folder-${index}`,
      type: "folder",
      icon: "📁",
      title: "・ｽV・ｽK・ｽt・ｽH・ｽ・ｽ・ｽ_",
      documentId: folderDocument.id,
      children: [],
    };
    setDocuments((current) => ({ ...current, [folderDocument.id]: folderDocument }));
    setDocumentTreeRoot((current) => appendDocumentTreeNode(current, parent.id, folderNode));
    setSelectedDocumentTreeNodeId(folderNode.id);
    setSelectedDocumentId(folderDocument.id);
    setOpenDocumentIds((current) => current.includes(folderDocument.id) ? current : [...current, folderDocument.id]);
    markDirty();
  }

  function createDocument() {
    const index = Object.keys(documents).filter((id) => id.startsWith("document-")).length + 1;
    const document = makeNewDocument(index);
    const parentNode = getDocumentInsertParent();
    const treeNode: DocumentTreeNode = {
      id: `doc-${document.id}`,
      type: "document",
      icon: "📄",
      title: document.title,
      documentId: document.id,
    };
    setDocuments((current) => ({ ...current, [document.id]: document }));
    setDocumentTreeRoot((current) => appendDocumentTreeNode(current, parentNode.id, treeNode));
    setOpenDocumentIds((current) => [...current, document.id]);
    setSelectedDocumentId(document.id);
    setSelectedDocumentTreeNodeId(treeNode.id);
    markDirty();
  }

  function deleteDocument() {
    const currentTreeNode = findDocumentTreeNodeById(documentTreeRoot, selectedDocumentTreeNodeId);
    if (!currentTreeNode || currentTreeNode.node.type === "root") return;
    setConfirmDialog({
      title: "ドキュメントを削除しますか？",
      message: `${currentTreeNode.node.title}を削除します。`,
      confirmLabel: "削除",
      cancelLabel: "キャンセル",
      danger: true,
      onConfirm: () => {
        const deletingIds = collectDocumentIds(currentTreeNode.node);
        setDocuments((current) => {
          const next = { ...current };
          deletingIds.forEach((id) => delete next[id]);
          return next;
        });
        setDocumentTreeRoot((current) => removeDocumentTreeNodeById(current, currentTreeNode.node.id));
        setOpenDocumentIds((current) => {
          const next = current.filter((id) => !deletingIds.includes(id));
          const fallback = next[next.length - 1] ?? "getting-started";
          setSelectedDocumentId(fallback);
          const fallbackNode = findDocumentTreeNode(documentTreeRoot, fallback);
          setSelectedDocumentTreeNodeId(fallbackNode?.node.id ?? "doc-getting-started");
          return next.length ? next : [fallback];
        });
        markDirty();
      },
    });
  }

  function reorderDocumentTreeNodes(draggedId: string, targetId: string, position: "before" | "after" | "inside") {
    setDocumentTreeRoot((current) => reorderDocumentTree(current, draggedId, targetId, position));
    setSelectedDocumentTreeNodeId(draggedId);
    markDirty();
  }
  function updateDocumentMarkdown(id: string, markdown: string) {
    setDocuments((current) => ({
      ...current,
      [id]: {
        ...current[id],
        markdown,
      },
    }));
    markDirty();
  }

  function uploadDocumentImage(id: string, file: File) {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result);
        const extension = file.name.split(".").pop()?.toLowerCase() || "png";
        const attachment: DocumentAttachment = {
          id: createId("doc-image"),
          fileName: `${Date.now().toString(36)}.${extension}`,
          dataUrl,
          mimeType: file.type || "image/png",
        };
        setDocuments((current) => ({
          ...current,
          [id]: {
            ...current[id],
            attachments: [...(current[id]?.attachments ?? []), attachment],
          },
        }));
        markDirty();
        resolve(dataUrl);
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  function updateNode(id: string, patch: Partial<ProjectNode>) {
    setProject((current) => ({
      ...current,
      project: { ...current.project, updatedAt: new Date().toISOString() },
      nodes: current.nodes.map((node) =>
        node.id === id ? addHistory({ ...node, ...patch } as ProjectNode, "基本情報を更新") : node,
      ),
    }));
    markDirty();
  }

  function resizeNode(id: string, width: number, height: number, x: number, y: number, commit: boolean) {
    const nextWidth = Math.max(NODE_COLLAPSED_WIDTH, Math.round(width));
    const nextHeight = Math.max(NODE_COLLAPSED_HEIGHT, Math.round(height));
    const nextX = Math.round(x);
    const nextY = Math.round(y);
    setProject((current) => ({
      ...current,
      project: commit ? { ...current.project, updatedAt: new Date().toISOString() } : current.project,
      nodes: current.nodes.map((node) =>
        node.id === id
          ? { ...node, x: nextX, y: nextY, width: nextWidth, height: nextHeight } as ProjectNode
          : node,
      ),
    }));
    if (commit) markDirty();
  }

  function selectDatabaseTable(id: string) {
    setSelectedDatabaseId(id);
    setSelectedNodeId(id);
    setSelectedNodeIds([id]);
  }

  function openDatabaseForNode(id: string) {
    selectDatabaseTable(id);
    setSelectedEdgeId(null);
    setProjectMenuOpen(false);
    setAddDialog(null);
    setWorkspace("database");
  }

  function createManualEdge(connection: Connection) {
    if (!connection.source || !connection.target) return;
    const edge: ProjectEdge = {
      id: `edge-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      source: connection.source,
      target: connection.target,
      sourceHandle: connection.sourceHandle ?? null,
      targetHandle: connection.targetHandle ?? null,
      label: "",
      lineStyle: "normal",
      startMarker: "none",
      endMarker: "arrow",
      memo: "",
    };
    setProject((current) => ({
      ...current,
      edges: [...current.edges, edge],
      project: { ...current.project, updatedAt: new Date().toISOString() },
    }));
    setSelectedEdgeId(edge.id);
    markDirty();
  }

  function updateEdge(id: string, patch: Partial<ProjectEdge>) {
    setProject((current) => ({
      ...current,
      edges: current.edges.map((edge) => edge.id === id ? { ...edge, ...patch } : edge),
      project: { ...current.project, updatedAt: new Date().toISOString() },
    }));
    markDirty();
  }

  function deleteEdge(id: string) {
    setProject((current) => ({
      ...current,
      edges: current.edges.filter((edge) => edge.id !== id),
      project: { ...current.project, updatedAt: new Date().toISOString() },
    }));
    setSelectedEdgeId(null);
    markDirty();
  }

  function updateRecord(dbId: string, recordId: string, field: string, value: string) {
    setProject((current) => ({
      ...current,
      project: { ...current.project, updatedAt: new Date().toISOString() },
      nodes: current.nodes.map((node) => {
        if (!isDbNode(node) || node.id !== dbId) return node;
        const records: DbRecord[] = node.records.map((record) =>
          record.id === recordId
            ? {
                ...record,
                fields: { ...record.fields, [field]: value },
                meta: { ...record.meta, updatedAt: new Date().toISOString() },
              }
            : record,
        );
        return addHistory({ ...node, records }, `${recordId}.${field} 隴厄ｽｴ隴・・ｽ・ｽ`);
      }),
    }));
    markDirty();
  }

  function reorderNodeTree(nodeId: string, draggedId: string, targetId: string, position: DropPosition) {
    setProject((current) => ({
      ...current,
      project: { ...current.project, updatedAt: new Date().toISOString() },
      nodes: current.nodes.map((node) => {
        if (node.id !== nodeId || !(isScreenNode(node) || isProcessNode(node))) return node;
        return addHistory(
          {
            ...node,
            tree: reorderTreeItems(node.tree, draggedId, targetId, position),
          },
          "構成ツリーに追加",
        );
      }),
    }));
    markDirty();
  }

  function addNodeTreeItem(nodeId: string, selectedItemIds: string[], type: AddTreeItemType): TreeMessage | null {
    const node = project.nodes.find((candidate) => candidate.id === nodeId);
    if (!node || !(isScreenNode(node) || isProcessNode(node))) return null;

    const selectedFolders = selectedItemIds
      .map((id) => findTreeItem(node.tree, id))
      .filter((item): item is TreeItem => item?.type === "folder");
    const nonFolderFailures = selectedItemIds.length - selectedFolders.length;
    const targets = selectedItemIds.length ? selectedFolders.map((item) => item.id) : [null];

    let nextTree = node.tree;
    let added = 0;
    let depthFailures = 0;

    for (const parentId of targets) {
      if (parentId) {
        const parentPath = findTreePath(nextTree, parentId);
        if (!parentPath || parentPath.length >= 5) {
          depthFailures += 1;
          continue;
        }
      }
      nextTree = appendTreeItem(nextTree, parentId, createTreeItem(type, project));
      added += 1;
    }

    if (!added) {
      return buildTreeAddMessage(added, nonFolderFailures, depthFailures);
    }

    setProject((current) => ({
      ...current,
      project: { ...current.project, updatedAt: new Date().toISOString() },
      nodes: current.nodes.map((currentNode) =>
        currentNode.id === nodeId && (isScreenNode(currentNode) || isProcessNode(currentNode))
          ? addHistory({ ...currentNode, tree: nextTree }, "構成ツリーを並べ替え")
          : currentNode,
      ),
    }));
    markDirty();

    return buildTreeAddMessage(added, nonFolderFailures, depthFailures);
  }

  function deleteNodeTreeItem(nodeId: string, itemIds: string[]) {
    setProject((current) => ({
      ...current,
      project: { ...current.project, updatedAt: new Date().toISOString() },
      nodes: current.nodes.map((node) => {
        if (node.id !== nodeId || !(isScreenNode(node) || isProcessNode(node))) return node;
        return addHistory(
          {
            ...node,
            tree: removeTreeItemsById(node.tree, itemIds),
          },
          "構成ツリーから削除",
        );
      }),
    }));
    markDirty();
  }

  function updateNodeTreeItem(nodeId: string, itemId: string, patch: Partial<TreeItem>) {
    setProject((current) => ({
      ...current,
      project: { ...current.project, updatedAt: new Date().toISOString() },
      nodes: current.nodes.map((node) => {
        if (node.id !== nodeId || !(isScreenNode(node) || isProcessNode(node))) return node;
        return addHistory(
          {
            ...node,
            tree: updateTreeItemById(node.tree, itemId, patch),
          },
          "構成ツリーを更新",
        );
      }),
    }));
    markDirty();
  }

  function createReferenceForTreeItem(nodeId: string, itemId: string, type: "screen" | "process" | "db") {
    const counts = {
      screen: project.nodes.filter(isScreenNode).length + 1,
      process: project.nodes.filter(isProcessNode).length + 1,
      db: project.nodes.filter(isDbNode).length + 1,
    };
    const baseNode = project.nodes.find((node) => node.id === nodeId);
    const x = (baseNode?.x ?? 160) + 260;
    const y = (baseNode?.y ?? 160) + 80 + counts[type] * 16;
    const createdNode =
      type === "screen"
        ? createScreenNode(counts.screen, x, y, project.project.aspectRatio)
        : type === "process"
          ? createProcessNode(counts.process, x, y)
          : createDbNode(counts.db, x, y);
    const patch: Partial<TreeItem> =
      type === "db"
        ? { ref: { db: createdNode.id, recordId: "record_001" } }
        : { ref: { node: createdNode.id } };

    setProject((current) => ({
      ...current,
      project: { ...current.project, updatedAt: new Date().toISOString() },
      nodes: [
        ...current.nodes.map((node) => {
          if (node.id !== nodeId || !(isScreenNode(node) || isProcessNode(node))) return node;
          return addHistory(
            {
              ...node,
              tree: updateTreeItemById(node.tree, itemId, patch),
            },
            "構成ツリー参照を作成",
          );
        }),
        createdNode,
      ],
    }));
    markDirty();
  }

  function createRecordForTreeItem(nodeId: string, itemId: string, dbId: string) {
    const db = project.nodes.find((node): node is DbNode => isDbNode(node) && node.id === dbId);
    if (!db) return;
    const record = createRecordForDb(db);

    setProject((current) => ({
      ...current,
      project: { ...current.project, updatedAt: new Date().toISOString() },
      nodes: current.nodes.map((node) => {
        if (isDbNode(node) && node.id === dbId) {
          return addHistory({ ...node, records: [...node.records, record] }, "データを作成");
        }
        if (node.id === nodeId && (isScreenNode(node) || isProcessNode(node))) {
          return addHistory(
            {
              ...node,
              tree: updateTreeItemById(node.tree, itemId, { ref: { db: dbId, recordId: record.id } }),
            },
            "構成ツリー参照を作成",
          );
        }
        return node;
      }),
    }));
    markDirty();
  }

  function jumpToNode(id: string) {
    setSelectedNodeId(id);
    setSelectedNodeIds([id]);
    setSelectedEdgeId(null);
    setWorkspace("board");
    setTab("基本情報");
  }

  function selectUiDesignScreen(id: string) {
    setSelectedNodeId(id);
    setSelectedNodeIds([id]);
    setSelectedEdgeId(null);
    setUiDesignLinkMode("last");
  }

  function openUiDesignForNode(id: string) {
    const savedUrl = penpotScreenUrls[id];
    if (savedUrl) setLastPenpotUrl(savedUrl);
    else setLastPenpotUrl(getProjectPenpotUrl(project));
    setUiDesignLinkMode("last");
    setSelectedNodeId(id);
    setSelectedNodeIds([id]);
    setSelectedEdgeId(null);
    setWorkspace("uiDesign");
  }

  function savePenpotLinkForScreen(screenId: string, rawUrl: string) {
    const normalized = normalizePenpotWorkspaceUrl(rawUrl);
    if (!normalized) return null;

    setPenpotScreenUrls((current) => ({ ...current, [screenId]: normalized }));
    setLastPenpotUrl(normalized);
    markDirty();
    return normalized;
  }

  function clearPenpotLinkForScreen(screenId: string) {
    setPenpotScreenUrls((current) => {
      const next = { ...current };
      delete next[screenId];
      return next;
    });
    markDirty();
  }

  function rememberPenpotUrl(url: string) {
    const normalized = normalizePenpotWorkspaceUrl(url);
    if (normalized) setLastPenpotUrl(normalized);
  }

  function saveProjectPenpotFile(penpotFile: PenpotFileBinding) {
    const changed = project.project.penpotFile?.fileId !== penpotFile.fileId;
    setProject((current) => {
      if (current.project.penpotFile?.fileId === penpotFile.fileId) return current;
      return {
        ...current,
        project: {
          ...current.project,
          penpotFile,
          updatedAt: new Date().toISOString(),
        },
      };
    });
    setLastPenpotUrl(penpotFile.url);
    if (changed) markDirty();
  }

  function createNode(type: AddableNodeType, x: number, y: number) {
    const counts = {
      screen: project.nodes.filter(isScreenNode).length + 1,
      process: project.nodes.filter(isProcessNode).length + 1,
      db: project.nodes.filter(isDbNode).length + 1,
      group: project.nodes.filter((node) => node.type === "group").length + 1,
    };
    const node =
      type === "screen"
        ? createScreenNode(counts.screen, x, y, project.project.aspectRatio)
        : type === "process"
          ? createProcessNode(counts.process, x, y)
          : type === "db"
            ? createDbNode(counts.db, x, y)
            : createGroupNode(counts.group, x, y);

    setProject((current) => ({
      ...current,
      nodes: [...current.nodes, node],
      project: { ...current.project, updatedAt: new Date().toISOString() },
    }));
    setSelectedNodeId(node.id);
    setSelectedNodeIds([node.id]);
    setTab("基本情報");
    markDirty();
  }

  function createNodeFromToolbar(type: AddableNodeType) {
    const anchor = selectedNode ?? project.nodes[0];
    const countOffset = project.nodes.length * 8;
    createNode(type, (anchor?.x ?? 120) + 80 + countOffset, (anchor?.y ?? 120) + 60 + countOffset);
  }

  function createNodeFromDialog(type: AddableNodeType) {
    if (!addDialog) return;
    createNode(type, addDialog.flowX, addDialog.flowY);
    setAddDialog(null);
  }

  function requestDeleteNode(id: string) {
    setDeleteTargetId(id);
  }

  function confirmDeleteNode() {
    if (!deleteTargetId) return;
    setProject((current) => {
      const nodes = current.nodes.filter((node) => node.id !== deleteTargetId);
      return {
        ...current,
        nodes,
        edges: current.edges.filter((edge) => edge.source !== deleteTargetId && edge.target !== deleteTargetId),
        project: { ...current.project, updatedAt: new Date().toISOString() },
      };
    });
    setSelectedNodeId((currentId) => {
      if (currentId !== deleteTargetId) return currentId;
      const fallback = project.nodes.find((node) => node.id !== deleteTargetId);
      return fallback?.id ?? "";
    });
    setSelectedNodeIds((current) => current.filter((id) => id !== deleteTargetId));
    setDeleteTargetId(null);
    markDirty();
  }

  function deleteSelectedNodes() {
    if (!selectedNodeIds.length) return;
    const targetIds = [...selectedNodeIds];
    setConfirmDialog({
      title: "選択中のノードを削除しますか？",
      message: `${targetIds.length}件のノードを削除します。`,
      confirmLabel: "削除",
      cancelLabel: "キャンセル",
      danger: true,
      onConfirm: () => {
        const deleteIds = new Set(targetIds);
        setProject((current) => ({
          ...current,
          nodes: current.nodes.filter((node) => !deleteIds.has(node.id)),
          edges: current.edges.filter((edge) => !deleteIds.has(edge.source) && !deleteIds.has(edge.target)),
          project: { ...current.project, updatedAt: new Date().toISOString() },
        }));
        const fallback = project.nodes.find((node) => !deleteIds.has(node.id));
        setSelectedNodeId(fallback?.id ?? "");
        setSelectedNodeIds(fallback ? [fallback.id] : []);
        setSelectedEdgeId(null);
        markDirty();
      },
    });
  }

  function moveNode(id: string, x: number, y: number) {
    setProject((current) => ({
      ...current,
      nodes: current.nodes.map((node) => (node.id === id ? { ...node, x, y } as ProjectNode : node)),
      project: { ...current.project, updatedAt: new Date().toISOString() },
    }));
    markDirty();
  }

  function moveNodeLive(id: string, x: number, y: number) {
    setProject((current) => ({
      ...current,
      nodes: current.nodes.map((node) => (node.id === id ? { ...node, x, y } as ProjectNode : node)),
    }));
  }

  function openAddDialog(event: MouseEvent<HTMLDivElement>) {
    if (!flowInstance) return;
    const target = event.target as HTMLElement;
    if (target.closest(".react-flow__node") || target.closest("button")) return;
    const position = flowInstance.screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    });
    setAddDialog({
      screenX: event.clientX,
      screenY: event.clientY,
      flowX: position.x,
      flowY: position.y,
    });
  }

  function suppressMiddleClick(event: MouseEvent<HTMLDivElement>) {
    if (event.button !== 1) return;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="project-menu-wrap" ref={projectMenuRef}>
            <button
              type="button"
              className="project-menu-button"
              title="プロジェクトメニュー"
              onClick={() => setProjectMenuOpen((open) => !open)}
            >
              <Menu size={20} />
            </button>
            {projectMenuOpen ? (
              <div className="project-menu">
                <button type="button" onClick={() => openProjectDialog("new")}>
                  <Plus size={15} />
                  新規作成
                </button>
                <button type="button" onClick={() => openProjectDialog("save")}>
                  <Save size={15} />
                  保存
                </button>
                <button type="button" onClick={() => openProjectDialog("load")}>
                  <FolderOpen size={15} />
                  読込
                </button>
              </div>
            ) : null}
          </div>
          <div>
            <h1>{project.project.name}</h1>
            <p>{project.project.aspectRatio} / {project.project.defaultLang} / {currentProjectFileId}</p>
          </div>
        </div>
        <nav className="main-nav">
          <button className={workspace === "document" ? "is-active" : ""} onClick={() => switchWorkspace("document")}>
            <FileText size={16} />
            ドキュメント
          </button>
          <button className={workspace === "board" ? "is-active" : ""} onClick={() => switchWorkspace("board")}>
            <GitBranch size={16} />
            ノードグラフ
          </button>
          <button
            className={workspace === "uiDesign" ? "is-active" : ""}
            onClick={() => {
              setUiDesignLinkMode("last");
              switchWorkspace("uiDesign");
            }}
          >
            <Palette size={16} />
            UIデザイン
          </button>
          <button className={workspace === "database" ? "is-active" : ""} onClick={() => switchWorkspace("database")}>
            <Database size={16} />
            データベース
          </button>
        </nav>
        <div className="top-actions">
          <button title="JSONを表示">
            <FileJson size={16} />
            JSON
          </button>
          <span className={`save-state ${savedState}`}>
            <Save size={15} />
            {savedState === "saved" ? "保存済み" : savedState === "saving" ? "保存中..." : "保存失敗"}
          </span>
        </div>
      </header>

      {projectDialogMode ? (
        <ProjectFileDialog
          mode={projectDialogMode}
          projectName={project.project.name}
          projectFileId={currentProjectFileId}
          projects={projectFiles}
          newProjectName={newProjectName}
          selectedLoadProjectId={selectedLoadProjectId}
          onNewProjectNameChange={setNewProjectName}
          onSelectedLoadProjectIdChange={setSelectedLoadProjectId}
          onCreate={createProjectFile}
          onSave={saveCurrentProjectFile}
          onLoad={loadProjectFile}
          onClose={() => setProjectDialogMode(null)}
        />
      ) : null}

      {workspace === "document" ? (
        <DocumentWorkspace
          documents={documents}
          documentTreeRoot={documentTreeRoot}
          selectedDocumentId={selectedDocumentId}
          selectedTreeNodeId={selectedDocumentTreeNodeId}
          openDocumentIds={openDocumentIds}
          onSelectDocument={openDocument}
          onSelectTreeNode={selectDocumentTreeNode}
          onCloseDocument={closeDocument}
          onUpdateDocument={updateDocumentMarkdown}
          onUploadImage={uploadDocumentImage}
          onCreateFolder={createDocumentFolder}
          onCreateDocument={createDocument}
          onDeleteDocument={deleteDocument}
          onReorderTree={reorderDocumentTreeNodes}
        />
      ) : workspace === "database" ? (
        <DatabaseWorkspace
          project={project}
          selectedDbId={selectedDatabaseId}
          onSelectDb={selectDatabaseTable}
          onUpdateDb={updateNode}
        />
      ) : workspace === "uiDesign" ? (
        <UiDesignWorkspace
          project={project}
          selectedNodeId={selectedNodeId}
          onSelectNode={selectUiDesignScreen}
          useScreenLink={uiDesignLinkMode === "screen"}
          projectPenpotFile={project.project.penpotFile}
          penpotScreenUrls={penpotScreenUrls}
          lastPenpotUrl={lastPenpotUrl}
          onProjectPenpotFileReady={saveProjectPenpotFile}
          onSavePenpotLink={savePenpotLinkForScreen}
          onClearPenpotLink={clearPenpotLinkForScreen}
          onRememberPenpotUrl={rememberPenpotUrl}
          onSavePenpotPreview={(screenId, dataUrl) => updateNode(screenId, { image: dataUrl } as Partial<ProjectNode>)}
          onUpdateScreen={(screenId, patch) => updateNode(screenId, patch as Partial<ProjectNode>)}
          onShowToast={setToastMessage}
        />
      ) : (
        <div className="board-layout">
          <main className="canvas-wrap">
            <div className="canvas-toolbar">
              <div>
                <span className="eyebrow">Canvas</span>
                <strong>画面遷移 / DB参照 / 処理呼び出し</strong>
              </div>
              <div className="canvas-actions">
                <button className="canvas-action canvas-action-group" onClick={() => createNodeFromToolbar("group")}>📁＋</button>
                <button className="canvas-action canvas-action-screen" onClick={() => createNodeFromToolbar("screen")}>画面＋</button>
                <button className="canvas-action canvas-action-process" onClick={() => createNodeFromToolbar("process")}>処理＋</button>
                <button className="canvas-action canvas-action-db" onClick={() => createNodeFromToolbar("db")}>DB＋</button>
                <button className="canvas-action canvas-action-delete" disabled={!selectedNodeIds.length} onClick={deleteSelectedNodes}>🗑️</button>
              </div>
            </div>
            <div
              className="flow-area"
              onDoubleClick={openAddDialog}
              onMouseDownCapture={suppressMiddleClick}
              onAuxClick={suppressMiddleClick}
            >
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                nodeTypes={nodeTypes}
                connectionMode={ConnectionMode.Loose}
                fitView
                fitViewOptions={{ padding: 0.18 }}
                onInit={setFlowInstance}
                onNodeClick={(event, node) => {
                  setAddDialog(null);
                  setSelectedEdgeId(null);
                  setSelectedNodeId(node.id);
                  setSelectedNodeIds((current) => {
                    if (event.ctrlKey || event.metaKey || event.shiftKey) {
                      return current.includes(node.id)
                        ? current.filter((id) => id !== node.id)
                        : [...current, node.id];
                    }
                    return [node.id];
                  });
                }}
                onNodeDoubleClick={(_, node) => {
                  setSelectedEdgeId(null);
                  setSelectedNodeId(node.id);
                  setSelectedNodeIds([node.id]);
                  setTab("基本情報");
                }}
                onConnect={createManualEdge}
                onEdgeClick={(_, edge) => {
                  const manualEdge = project.edges.find((candidate) => candidate.id === edge.id);
                  if (!manualEdge) return;
                  setSelectedEdgeId(edge.id);
                  setAddDialog(null);
                }}
                onNodeDrag={(_, node) => {
                  moveNodeLive(node.id, node.position.x, node.position.y);
                }}
                onNodeDragStop={(_, node) => {
                  moveNode(node.id, node.position.x, node.position.y);
                }}
                onPaneClick={() => {
                  setAddDialog(null);
                  setSelectedEdgeId(null);
                  setSelectedNodeIds([]);
                }}
                zoomOnDoubleClick={false}
                panOnDrag={[0]}
                minZoom={0.35}
                maxZoom={1.5}
              >
                <Background gap={28} color="#d5d8d2" />
                <Controls />
                <MiniMap pannable zoomable nodeStrokeWidth={3} />
              </ReactFlow>
            </div>
            {addDialog ? (
              <NodeAddPopover
                dialog={addDialog}
                onCreate={createNodeFromDialog}
                onClose={() => setAddDialog(null)}
              />
            ) : null}
          </main>
          <Inspector
            project={project}
            selectedNode={selectedNode}
            selectedEdge={selectedEdge}
            tab={tab}
            onTabChange={setTab}
            onUpdateNode={updateNode}
            onUpdateEdge={updateEdge}
            onDeleteEdge={deleteEdge}
            onUpdateRecord={updateRecord}
            onReorderTree={reorderNodeTree}
            onAddTreeItem={addNodeTreeItem}
            onDeleteTreeItem={deleteNodeTreeItem}
            onUpdateTreeItem={updateNodeTreeItem}
            onCreateReference={createReferenceForTreeItem}
            onCreateRecord={createRecordForTreeItem}
            onJump={jumpToNode}
            onOpenUiDesign={openUiDesignForNode}
            onOpenDatabase={openDatabaseForNode}
            penpotScreenUrls={penpotScreenUrls}
            onClearPenpotLink={clearPenpotLinkForScreen}
          />
        </div>
      )}
      <DeleteConfirmDialog
        node={deleteTargetNode}
        onConfirm={confirmDeleteNode}
        onCancel={() => setDeleteTargetId(null)}
      />
      <AppConfirmDialog
        dialog={confirmDialog}
        onConfirm={confirmAppDialog}
        onCancel={() => setConfirmDialog(null)}
      />
      {toastMessage ? <div className="app-toast">{toastMessage}</div> : null}
    </div>
  );
}
