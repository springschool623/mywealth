param(
    [string]$OutputDir = "backups",
    [string]$DbUser = $env:POSTGRES_USER,
    [string]$DbName = $env:POSTGRES_DB
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($DbUser)) { $DbUser = "mywealth" }
if ([string]::IsNullOrWhiteSpace($DbName)) { $DbName = "mywealth" }

if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

$Timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$BackupFile = Join-Path $OutputDir "mywealth-$Timestamp.dump"
$ContainerTmp = "/tmp/mywealth-$Timestamp.dump"

if (Get-Command docker -ErrorAction SilentlyContinue) {
    Write-Host "Creating backup via Docker Compose postgres container -> $BackupFile"
    docker compose exec -T postgres pg_dump -U $DbUser -d $DbName -Fc -f $ContainerTmp
    if ($LASTEXITCODE -ne 0) {
        throw "pg_dump via docker compose failed with exit code $LASTEXITCODE"
    }
    try {
        docker compose cp "postgres:$ContainerTmp" $BackupFile
        if ($LASTEXITCODE -ne 0) {
            Remove-Item -Path $BackupFile -ErrorAction SilentlyContinue
            throw "docker compose cp failed with exit code $LASTEXITCODE"
        }
    } finally {
        docker compose exec -T postgres rm -f $ContainerTmp | Out-Null
    }
} elseif (Get-Command pg_dump -ErrorAction SilentlyContinue) {
    if ([string]::IsNullOrWhiteSpace($env:DATABASE_URL)) {
        throw "DATABASE_URL must be set when using local pg_dump."
    }
    Write-Host "Creating backup via local pg_dump -> $BackupFile"
    pg_dump "$env:DATABASE_URL" -Fc -f $BackupFile
    if ($LASTEXITCODE -ne 0) {
        Remove-Item -Path $BackupFile -ErrorAction SilentlyContinue
        throw "local pg_dump failed with exit code $LASTEXITCODE"
    }
} else {
    throw "Neither 'docker' nor 'pg_dump' is installed or available in PATH."
}

Write-Host "Backup completed successfully: $BackupFile"
