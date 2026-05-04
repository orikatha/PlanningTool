import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { execFile } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const penpotLocalProfileId = "81482da1-39ca-8019-8007-f47424dbd0a2";
const penpotLocalSessionId = "planningtool-local-penpot-session";
const penpotPublicOrigin = "http://localhost:9001";
const projectStateDir = path.resolve(process.cwd(), ".planningtool", "projects");

type PenpotFileBinding = {
  teamId: string;
  projectId: string;
  fileId: string;
  pageId: string;
  url: string;
};

function getProjectStatePath(projectId: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(projectId)) return null;
  return path.join(projectStateDir, `${projectId}.json`);
}

async function readRequestBody(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

function makePenpotSessionCookie() {
  return `auth-token=${penpotLocalSessionId}; Path=/; Max-Age=604800; SameSite=Lax`;
}

function makePenpotWorkspaceUrl(binding: Omit<PenpotFileBinding, "url">) {
  const params = new URLSearchParams({
    "team-id": binding.teamId,
    "file-id": binding.fileId,
    "page-id": binding.pageId,
    layout: "layers",
  });
  return `${penpotPublicOrigin}/#/workspace?${params.toString()}`;
}

function parsePenpotCreateFileResponse(raw: string): PenpotFileBinding | null {
  const teamId = raw.match(/"~:team-id","~u([0-9a-fA-F-]{36})"/)?.[1];
  const projectId = raw.match(/"~:project-id","~u([0-9a-fA-F-]{36})"/)?.[1];
  const fileId = raw.match(/"~:id","~u([0-9a-fA-F-]{36})"/)?.[1];
  const pageId = raw.match(/"~:pages",\["~u([0-9a-fA-F-]{36})"/)?.[1];
  if (!teamId || !projectId || !fileId || !pageId) return null;
  return { teamId, projectId, fileId, pageId, url: makePenpotWorkspaceUrl({ teamId, projectId, fileId, pageId }) };
}

function isPenpotFileBinding(value: unknown): value is PenpotFileBinding {
  if (!value || typeof value !== "object") return false;
  const binding = value as Partial<PenpotFileBinding>;
  return [binding.teamId, binding.projectId, binding.fileId, binding.pageId, binding.url].every(
    (part) => typeof part === "string" && part.length > 0,
  );
}

async function runPenpotSql(sql: string) {
  const { stdout } = await execFileAsync("docker", [
    "exec",
    "planningtool-penpot-penpot-postgres-1",
    "psql",
    "-U",
    "penpot",
    "-d",
    "penpot",
    "-v",
    "ON_ERROR_STOP=1",
    "-t",
    "-A",
    "-c",
    sql,
  ]);
  return stdout.trim();
}

async function ensureLocalPenpotSession() {
  const sql = `
insert into http_session (id, profile_id, user_agent, updated_at)
values ('${penpotLocalSessionId}', '${penpotLocalProfileId}', 'PlanningTool local session', clock_timestamp())
on conflict (id)
do update set profile_id = excluded.profile_id, user_agent = excluded.user_agent, updated_at = clock_timestamp();

insert into team_profile_rel (team_id, profile_id, is_admin, is_owner, can_edit)
select profile.default_team_id, profile.id, true, true, true
from profile
where profile.id = '${penpotLocalProfileId}'
  and profile.default_team_id is not null
on conflict (team_id, profile_id)
do update set is_admin = true, is_owner = true, can_edit = true, modified_at = clock_timestamp();

insert into project_profile_rel (project_id, profile_id, is_admin, is_owner, can_edit)
select profile.default_project_id, profile.id, true, true, true
from profile
where profile.id = '${penpotLocalProfileId}'
  and profile.default_project_id is not null
on conflict (project_id, profile_id)
do update set is_admin = true, is_owner = true, can_edit = true, modified_at = clock_timestamp();
`;
  await runPenpotSql(sql);
}

async function getPenpotDefaultProjectId() {
  const output = await runPenpotSql(
    `select default_project_id from profile where id = '${penpotLocalProfileId}' and deleted_at is null;`,
  );
  const projectId = output.split(/\r?\n/).find(Boolean);
  if (!projectId) throw new Error("penpot_default_project_not_found");
  return projectId;
}

async function getExistingPenpotFileBinding(fileId: string) {
  if (!/^[0-9a-fA-F-]{36}$/.test(fileId)) return null;
  const output = await runPenpotSql(`
select concat(p.team_id, '|', f.project_id, '|', f.id)
from file as f
inner join project as p on p.id = f.project_id
inner join team_profile_rel as tpr on tpr.team_id = p.team_id
  and tpr.profile_id = '${penpotLocalProfileId}'
  and coalesce(tpr.can_edit, false) = true
inner join project_profile_rel as ppr on ppr.project_id = f.project_id
  and ppr.profile_id = '${penpotLocalProfileId}'
  and coalesce(ppr.can_edit, false) = true
where f.id = '${fileId}'
  and f.deleted_at is null
limit 1;
`);
  const [teamId, projectId, existingFileId] = output.split("|");
  if (!teamId || !projectId || !existingFileId) return null;

  return {
    teamId,
    projectId,
    fileId: existingFileId,
  };
}

async function createPenpotFile(name: string) {
  await ensureLocalPenpotSession();
  const projectId = await getPenpotDefaultProjectId();
  const response = await fetch(`${penpotPublicOrigin}/api/main/methods/create-file`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-client": "planningtool",
      cookie: `auth-token=${penpotLocalSessionId}`,
    },
    body: JSON.stringify({ name, projectId, isShared: false }),
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(`penpot_create_file_failed:${response.status}:${raw}`);
  const binding = parsePenpotCreateFileResponse(raw);
  if (!binding) throw new Error("penpot_create_file_parse_failed");
  return binding;
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: "planningtool-local-penpot-session",
      configureServer(server) {
        server.middlewares.use((_req, res, next) => {
          res.setHeader(
            "Permissions-Policy",
            'clipboard-read=(self "http://localhost:9001"), clipboard-write=(self "http://localhost:9001")',
          );
          next();
        });

        server.middlewares.use("/api/planningtool/project-files", async (_req, res) => {
          try {
            await mkdir(projectStateDir, { recursive: true });
            const files = await readdir(projectStateDir);
            const projects = await Promise.all(
              files
                .filter((file) => file.endsWith(".json"))
                .map(async (file) => {
                  const id = file.replace(/\.json$/, "");
                  try {
                    const data = JSON.parse(await readFile(path.join(projectStateDir, file), "utf8"));
                    return {
                      id,
                      name: data?.project?.project?.name ?? id,
                      updatedAt: data?.project?.project?.updatedAt ?? "",
                    };
                  } catch {
                    return { id, name: id, updatedAt: "" };
                  }
                }),
            );
            res.statusCode = 200;
            res.setHeader("content-type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ projects }));
          } catch (error) {
            res.statusCode = 500;
            res.setHeader("content-type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ error: error instanceof Error ? error.message : "unknown_error" }));
          }
        });

        server.middlewares.use("/api/planningtool/project-state", async (req, res) => {
          try {
            const requestUrl = new URL(req.url ?? "", "http://localhost");
            const projectId = requestUrl.pathname.split("/").filter(Boolean)[0] ?? "";
            const filePath = getProjectStatePath(projectId);
            if (!filePath) {
              res.statusCode = 400;
              res.setHeader("content-type", "application/json; charset=utf-8");
              res.end(JSON.stringify({ error: "invalid_project_id" }));
              return;
            }

            if (req.method === "GET") {
              try {
                const data = await readFile(filePath, "utf8");
                res.statusCode = 200;
                res.setHeader("content-type", "application/json; charset=utf-8");
                res.end(data);
              } catch {
                res.statusCode = 404;
                res.setHeader("content-type", "application/json; charset=utf-8");
                res.end(JSON.stringify({ error: "project_state_not_found" }));
              }
              return;
            }

            if (req.method === "PUT" || req.method === "POST") {
              const body = await readRequestBody(req);
              JSON.parse(body);
              await mkdir(projectStateDir, { recursive: true });
              await writeFile(filePath, body, "utf8");
              res.statusCode = 204;
              res.end();
              return;
            }

            res.statusCode = 405;
            res.setHeader("allow", "GET, PUT, POST");
            res.end();
          } catch (error) {
            res.statusCode = 500;
            res.setHeader("content-type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ error: error instanceof Error ? error.message : "unknown_error" }));
          }
        });

        server.middlewares.use("/api/planningtool/open-penpot", async (req, res) => {
          try {
            const requestUrl = new URL(req.url ?? "", "http://localhost");
            const target = new URL(requestUrl.searchParams.get("to") ?? "", penpotPublicOrigin);
            if (target.origin !== penpotPublicOrigin || !target.hash.startsWith("#/workspace")) {
              res.statusCode = 400;
              res.setHeader("content-type", "application/json; charset=utf-8");
              res.end(JSON.stringify({ error: "invalid_penpot_url" }));
              return;
            }

            await ensureLocalPenpotSession();
            res.statusCode = 302;
            res.setHeader("Set-Cookie", makePenpotSessionCookie());
            res.setHeader("Location", target.href);
            res.end();
          } catch (error) {
            res.statusCode = 500;
            res.setHeader("content-type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ error: error instanceof Error ? error.message : "unknown_error" }));
          }
        });

        server.middlewares.use("/api/planningtool/penpot-file", async (req, res) => {
          try {
            if (req.method !== "POST") {
              res.statusCode = 405;
              res.setHeader("allow", "POST");
              res.end();
              return;
            }

            const body = JSON.parse(await readRequestBody(req)) as {
              projectName?: unknown;
              penpotFile?: unknown;
            };

            await ensureLocalPenpotSession();

            if (isPenpotFileBinding(body.penpotFile)) {
              const existing = await getExistingPenpotFileBinding(body.penpotFile.fileId);
              if (existing) {
                const binding = {
                  ...existing,
                  pageId: body.penpotFile.pageId,
                  url: makePenpotWorkspaceUrl({ ...existing, pageId: body.penpotFile.pageId }),
                };
                res.statusCode = 200;
                res.setHeader("content-type", "application/json; charset=utf-8");
                res.setHeader("Set-Cookie", makePenpotSessionCookie());
                res.end(JSON.stringify({ penpotFile: binding }));
                return;
              }
            }

            const projectName = typeof body.projectName === "string" && body.projectName.trim()
              ? body.projectName.trim()
              : "PlanningTool Project";
            const binding = await createPenpotFile(`${projectName} UI`);
            res.statusCode = 201;
            res.setHeader("content-type", "application/json; charset=utf-8");
            res.setHeader("Set-Cookie", makePenpotSessionCookie());
            res.end(JSON.stringify({ penpotFile: binding }));
          } catch (error) {
            res.statusCode = 500;
            res.setHeader("content-type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ error: error instanceof Error ? error.message : "unknown_error" }));
          }
        });

        server.middlewares.use("/api/planningtool/penpot-session", async (_req, res) => {
          try {
            await ensureLocalPenpotSession();
            res.statusCode = 204;
            res.setHeader("Set-Cookie", makePenpotSessionCookie());
            res.end();
          } catch (error) {
            res.statusCode = 500;
            res.setHeader("content-type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ error: error instanceof Error ? error.message : "unknown_error" }));
          }
        });
      },
    },
  ],
});
