export type DatabaseFieldType =
  | "text"
  | "number"
  | "boolean"
  | "image"
  | "audio"
  | "video"
  | "reference"
  | "enum"
  | "date"
  | "json";

export type AssetType = "image" | "audio" | "video" | "file";

export type NodeDatabaseBindingRole = "record" | "field" | "asset";

export type AppDatabase = {
  id: string;
  planningProjectId: string;
  name: string;
  description: string;
  icon: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type DatabaseField = {
  id: string;
  databaseId: string;
  name: string;
  fieldType: DatabaseFieldType;
  isRequired: boolean;
  isUnique: boolean;
  refDatabaseId: string | null;
  enumOptionsJson: string | null;
  defaultValueJson: string | null;
  description: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type DatabaseRecord = {
  id: string;
  databaseId: string;
  displayName: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type DatabaseAsset = {
  id: string;
  planningProjectId: string;
  assetType: AssetType;
  originalName: string;
  mimeType: string;
  relativePath: string;
  byteSize: number | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  checksum: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DatabaseCellValue = {
  recordId: string;
  fieldId: string;
  valueText: string | null;
  valueNumber: number | null;
  valueBoolean: boolean | null;
  valueAssetId: string | null;
  valueRefRecordId: string | null;
  valueJson: string | null;
  updatedAt: string;
};

export type DatabaseRecordLink = {
  id: string;
  sourceRecordId: string;
  fieldId: string;
  targetRecordId: string;
  sortOrder: number;
  createdAt: string;
};

export type NodeDatabaseBinding = {
  id: string;
  planningProjectId: string;
  nodeId: string;
  treeItemId: string | null;
  databaseId: string;
  recordId: string | null;
  fieldId: string | null;
  bindingRole: NodeDatabaseBindingRole;
  createdAt: string;
  updatedAt: string;
};

export type DatabaseSnapshot = {
  databases: AppDatabase[];
  fields: DatabaseField[];
  records: DatabaseRecord[];
  assets: DatabaseAsset[];
  cellValues: DatabaseCellValue[];
  recordLinks: DatabaseRecordLink[];
  nodeBindings: NodeDatabaseBinding[];
};
