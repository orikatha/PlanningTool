import type {
  AssetKind,
  AssetRow,
  DbNode,
  FieldType,
  ProcessNode,
  Project,
  ProjectNode,
  ScreenNode,
  TreeItem,
} from "./types";
import { virtualDbNames } from "./sampleProject";

export function isScreenNode(node: ProjectNode): node is ScreenNode {
  return node.type === "screen";
}

export function isProcessNode(node: ProjectNode): node is ProcessNode {
  return node.type === "process";
}

export function isDbNode(node: ProjectNode): node is DbNode {
  return node.type === "db";
}

export function findNode(project: Project, id: string) {
  return project.nodes.find((node) => node.id === id);
}

export function walkTree(items: TreeItem[], visit: (item: TreeItem, depth: number) => void, depth = 1) {
  for (const item of items) {
    visit(item, depth);
    if (item.children?.length) {
      walkTree(item.children, visit, depth + 1);
    }
  }
}

export function getTree(projectNode: ProjectNode) {
  if (projectNode.type === "screen" || projectNode.type === "process") {
    return projectNode.tree;
  }
  return [];
}

export function collectReferencedNodeIds(source: ScreenNode | ProcessNode, type: "screen" | "process") {
  const ids = new Set<string>();
  walkTree(source.tree, (item) => {
    if (item.type === type && item.ref?.node) {
      ids.add(item.ref.node);
    }
  });
  return [...ids];
}

export function summarizeTree(projectNode: ProjectNode) {
  const summary = { db: 0, screen: 0, process: 0, folder: 0 };
  walkTree(getTree(projectNode), (item) => {
    summary[item.type] += 1;
  });
  return summary;
}

export function fieldTypeToAssetKind(type: FieldType): AssetKind {
  if (type === "image" || type === "audio" || type === "video") return type;
  if (type === "text") return "text";
  if (type === "number") return "number";
  return "other";
}

export function calculateAssets(project: Project): AssetRow[] {
  const dbs = project.nodes.filter(isDbNode);
  const rows = new Map<string, AssetRow>();

  for (const screen of project.nodes.filter(isScreenNode)) {
    walkTree(screen.tree, (item) => {
      const dbId = item.ref?.db;
      const recordId = item.ref?.recordId;
      if (item.type !== "db" || !dbId || !recordId || virtualDbNames[dbId]) return;

      const db = dbs.find((candidate) => candidate.id === dbId);
      const record = db?.records.find((candidate) => candidate.id === recordId);
      if (!db || !record) return;

      for (const field of db.schema) {
        const rawValue = record.fields[field.name];
        const value = rawValue == null ? "" : String(rawValue);
        const missing = field.required && value.trim() === "";
        const kind = fieldTypeToAssetKind(field.type);

        if (kind === "other" && !missing) continue;

        const key = `${db.id}:${record.id}:${field.name}`;
        const current = rows.get(key);
        if (current) {
          if (!current.usedBy.includes(screen.name)) current.usedBy.push(screen.name);
          current.missing = current.missing || missing;
          continue;
        }

        rows.set(key, {
          key,
          dbName: db.name,
          recordId: record.id,
          fieldName: field.name,
          kind,
          value,
          usedBy: [screen.name],
          missing,
        });
      }
    });
  }

  return [...rows.values()].sort((a, b) => {
    if (a.missing !== b.missing) return a.missing ? -1 : 1;
    return `${a.dbName}:${a.recordId}:${a.fieldName}`.localeCompare(
      `${b.dbName}:${b.recordId}:${b.fieldName}`,
      "ja",
    );
  });
}

export function formatNodeTitle(node?: ProjectNode) {
  if (!node) return "未選択";
  return `${node.icon ? `${node.icon} ` : ""}${node.name}`;
}
