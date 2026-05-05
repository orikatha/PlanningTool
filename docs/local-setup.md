# Local setup

## PlanningTool

```powershell
git clone https://github.com/orikatha/PlanningTool.git
cd PlanningTool
npm install
npm run dev
```

## Local tools

Use the project-local ripgrep copy when searching from Codex/PowerShell:

```powershell
.\.tools\rg.exe --files
```

Do not call plain `rg` in this environment. It resolves to Codex's bundled executable under `WindowsApps`, and PowerShell cannot launch that path directly (`Access is denied`).

## Penpot

Penpot itself is not committed to this repository.
Use the checked commit below, then apply the local overlay in `research/penpot-local`.

```powershell
.\scripts\setup-penpot.ps1
```

The setup script uses:

- Penpot repository: `https://github.com/penpot/penpot.git`
- Penpot commit: `8f03b5ed9c707c7022a5bfad444074227c9cb50c`
- Local overlay: `research/penpot-local/docker-compose.iframe.yaml`

## Not included

The following local data is not pushed:

- `.planningtool/`
- `node_modules/`
- `dist/`
- `.npm-cache/`
- `.tools/`
- `penpot-cookies.txt`
- `.env`

PlanningTool project save data in `.planningtool/` needs a separate export or copy when moving the current local state to another PC.
