export type NodeType = "screen" | "process" | "db" | "group";
export type TreeItemType = "folder" | "db" | "screen" | "process";
export type NodeShape = "pill" | "rectangle" | "hexagon" | "octagon";
export type AspectRatio = "9:16" | "16:9" | "4:3" | "1:1";
export type EdgeLineStyle = "normal" | "bold" | "dotted";
export type EdgeMarker = "none" | "arrow";
export type FieldType =
  | "text"
  | "number"
  | "boolean"
  | "image"
  | "audio"
  | "video"
  | "reference"
  | "enum"
  | "date";

export type HistoryEntry = {
  id: string;
  at: string;
  label: string;
  comment?: string;
};

export type BaseNode = {
  id: string;
  type: NodeType;
  name: string;
  icon?: string;
  memo?: string;
  tags?: string[];
  shape?: NodeShape;
  x: number;
  y: number;
  width?: number;
  height?: number;
  history: HistoryEntry[];
};

export type ScreenNode = BaseNode & {
  type: "screen";
  image?: string;
  aspectRatio: AspectRatio;
  tree: TreeItem[];
};

export type ProcessNode = BaseNode & {
  type: "process";
  tree: TreeItem[];
};

export type DbField = {
  name: string;
  type: FieldType;
  required: boolean;
  ref?: string | null;
  enum?: string[] | null;
  default?: string | number | boolean | null;
  description?: string;
};

export type DbRecord = {
  id: string;
  fields: Record<string, string | number | boolean | null>;
  meta: {
    createdAt: string;
    updatedAt: string;
  };
};

export type DbNode = BaseNode & {
  type: "db";
  schema: DbField[];
  records: DbRecord[];
};

export type GroupNode = BaseNode & {
  type: "group";
  color: string;
  children: string[];
};

export type ProjectNode = ScreenNode | ProcessNode | DbNode | GroupNode;

export type ProjectEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  label: string;
  lineStyle: EdgeLineStyle;
  startMarker: EdgeMarker;
  endMarker: EdgeMarker;
  memo?: string;
};

export type TreeItem = {
  id: string;
  type: TreeItemType;
  icon?: string;
  label: string;
  ref?: {
    db?: string;
    recordId?: string;
    node?: string;
  };
  children?: TreeItem[];
};

export type Project = {
  project: {
    id: string;
    name: string;
    aspectRatio: AspectRatio;
    defaultLang: "ja" | "en";
    updatedAt: string;
    penpotFile?: {
      teamId: string;
      projectId: string;
      fileId: string;
      pageId: string;
      url: string;
    };
  };
  nodes: ProjectNode[];
  edges: ProjectEdge[];
};

export type AssetKind = "image" | "audio" | "video" | "text" | "number" | "other";

export type AssetRow = {
  key: string;
  dbName: string;
  recordId: string;
  fieldName: string;
  kind: AssetKind;
  value: string;
  usedBy: string[];
  missing: boolean;
};
