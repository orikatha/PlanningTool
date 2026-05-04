$ErrorActionPreference = "Stop"

$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path.Replace("\", "/")
$penpotDir = Join-Path $root "research/penpot"
$penpotCommit = "8f03b5ed9c707c7022a5bfad444074227c9cb50c"

if (-not (Test-Path $penpotDir)) {
  git clone --filter=blob:none https://github.com/penpot/penpot.git $penpotDir
}

git -C $penpotDir fetch --depth 1 origin $penpotCommit
git -C $penpotDir checkout $penpotCommit

$env:PLANNINGTOOL_ROOT = $root

docker compose `
  -f "$penpotDir/docker/images/docker-compose.yaml" `
  -f "$root/research/penpot-local/docker-compose.iframe.yaml" `
  -p planningtool-penpot `
  up -d
