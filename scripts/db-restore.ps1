param(
    [Parameter(Mandatory = $true)]
    [string]$BackupFile,
    [string]$DbUser = $env:POSTGRES_USER,
    [string]$DbName = $env:POSTGRES_DB
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $BackupFile)) {
    throw "Backup file not found: $BackupFile"
}

if ([string]::IsNullOrWhiteSpace($DbUser)) { $DbUser = "mywealth" }
if ([string]::IsNullOrWhiteSpace($DbName)) { $DbName = "mywealth" }

if (Get-Command docker -ErrorAction SilentlyContinue) {
    $ContainerTmp = "/tmp/mywealth-restore-$(Get-Date -Format 'yyyyMMdd-HHmmss').dump"
    Write-Host "Restoring backup via Docker Compose postgres container <- $BackupFile"
    docker compose cp $BackupFile "postgres:$ContainerTmp"
    if ($LASTEXITCODE -ne 0) {
        throw "docker compose cp failed with exit code $LASTEXITCODE"
    }
    try {
        docker compose exec -T postgres pg_restore -U $DbUser -d $DbName --clean --if-exists --no-owner $ContainerTmp
        if ($LASTEXITCODE -ne 0) {
            throw "pg_restore via docker compose failed with exit code $LASTEXITCODE"
        }
    } finally {
        docker compose exec -T postgres rm -f $ContainerTmp | Out-Null
    }
} elseif (Get-Command pg_restore -ErrorAction SilentlyContinue) {
    if ([string]::IsNullOrWhiteSpace($env:DATABASE_URL)) {
        throw "DATABASE_URL must be set when using local pg_restore."
    }
    Write-Host "Restoring backup via local pg_restore <- $BackupFile"
    pg_restore -d "$env:DATABASE_URL" --clean --if-exists --no-owner $BackupFile
    if ($LASTEXITCODE -ne 0) {
        throw "local pg_restore failed with exit code $LASTEXITCODE"
    }
} else {
    throw "Neither 'docker' nor 'pg_restore' is installed or available in PATH."
}

Write-Host "Restore completed successfully from: $BackupFile"
