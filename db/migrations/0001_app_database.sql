-- PlanningTool local application database schema.
-- Target runtime: SQLite via Tauri.
-- Scope: in-app databases, records, dynamic fields, assets, and record relationships.

pragma foreign_keys = on;

create table if not exists app_databases (
  id text primary key,
  planning_project_id text not null,
  name text not null,
  description text not null default '',
  icon text,
  sort_order integer not null default 0,
  created_at text not null,
  updated_at text not null,
  unique (planning_project_id, name)
);

create table if not exists db_fields (
  id text primary key,
  database_id text not null references app_databases(id) on delete cascade,
  name text not null,
  field_type text not null check (
    field_type in (
      'text',
      'number',
      'boolean',
      'image',
      'audio',
      'video',
      'reference',
      'enum',
      'date',
      'json'
    )
  ),
  is_required integer not null default 0 check (is_required in (0, 1)),
  is_unique integer not null default 0 check (is_unique in (0, 1)),
  ref_database_id text references app_databases(id) on delete restrict,
  enum_options_json text,
  default_value_json text,
  description text not null default '',
  sort_order integer not null default 0,
  created_at text not null,
  updated_at text not null,
  unique (database_id, name)
);

create table if not exists db_records (
  id text primary key,
  database_id text not null references app_databases(id) on delete cascade,
  display_name text not null default '',
  sort_order integer not null default 0,
  created_at text not null,
  updated_at text not null
);

create table if not exists assets (
  id text primary key,
  planning_project_id text not null,
  asset_type text not null check (asset_type in ('image', 'audio', 'video', 'file')),
  original_name text not null,
  mime_type text not null,
  relative_path text not null,
  byte_size integer,
  width integer,
  height integer,
  duration_ms integer,
  checksum text,
  created_at text not null,
  updated_at text not null,
  unique (planning_project_id, relative_path)
);

create table if not exists db_cell_values (
  record_id text not null references db_records(id) on delete cascade,
  field_id text not null references db_fields(id) on delete cascade,
  value_text text,
  value_number real,
  value_boolean integer check (value_boolean in (0, 1)),
  value_asset_id text references assets(id) on delete set null,
  value_ref_record_id text references db_records(id) on delete set null,
  value_json text,
  updated_at text not null,
  primary key (record_id, field_id)
);

create table if not exists db_record_links (
  id text primary key,
  source_record_id text not null references db_records(id) on delete cascade,
  field_id text not null references db_fields(id) on delete cascade,
  target_record_id text not null references db_records(id) on delete cascade,
  sort_order integer not null default 0,
  created_at text not null,
  unique (source_record_id, field_id, target_record_id)
);

create table if not exists node_db_bindings (
  id text primary key,
  planning_project_id text not null,
  node_id text not null,
  tree_item_id text,
  database_id text not null references app_databases(id) on delete cascade,
  record_id text references db_records(id) on delete set null,
  field_id text references db_fields(id) on delete set null,
  binding_role text not null check (binding_role in ('record', 'field', 'asset')),
  created_at text not null,
  updated_at text not null
);

create index if not exists idx_app_databases_project
  on app_databases(planning_project_id, sort_order);

create index if not exists idx_db_fields_database
  on db_fields(database_id, sort_order);

create index if not exists idx_db_records_database
  on db_records(database_id, sort_order);

create index if not exists idx_assets_project_type
  on assets(planning_project_id, asset_type);

create index if not exists idx_db_cell_values_field
  on db_cell_values(field_id);

create index if not exists idx_db_cell_values_asset
  on db_cell_values(value_asset_id);

create index if not exists idx_db_cell_values_ref_record
  on db_cell_values(value_ref_record_id);

create index if not exists idx_db_record_links_source
  on db_record_links(source_record_id, field_id, sort_order);

create index if not exists idx_db_record_links_target
  on db_record_links(target_record_id);

create index if not exists idx_node_db_bindings_node
  on node_db_bindings(planning_project_id, node_id, tree_item_id);
