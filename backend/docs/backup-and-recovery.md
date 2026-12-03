# Local PostgreSQL 18 recovery drill

Use pgAdmin to create a NEW empty database named priyasaman_restore_test, owned by postgres. Never restore over development, QA or production. Store backups outside the repository with restricted filesystem permissions. Use the backup role for development backup, and an authorized administrator for the isolated restore. Use interactive password prompts, not passwords in command arguments.

PowerShell:

    $bin = 'C:\Program Files\PostgreSQL\18\bin'
    $dir = Join-Path $env:LOCALAPPDATA 'PriyasamanBackups'
    New-Item -ItemType Directory -Force $dir | Out-Null
    $dump = Join-Path $dir ("dev-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".dump")
    & "$bin\pg_dump.exe" -h localhost -p 5432 -U priyasaman_backup -W -Fc -f $dump priyasaman_dev
    if ($LASTEXITCODE -ne 0) { throw 'Backup failed' }
    Get-FileHash $dump -Algorithm SHA256
    & "$bin\pg_restore.exe" --list $dump
    if ($LASTEXITCODE -ne 0) { throw 'Archive inspection failed' }
    & "$bin\pg_restore.exe" -h localhost -p 5432 -U postgres -W --exit-on-error --single-transaction --no-owner --no-privileges -d priyasaman_restore_test $dump
    if ($LASTEXITCODE -ne 0) { throw 'Restore failed' }

Run prisma/recovery-check.sql in pgAdmin on the restored database. Compare business code, table counts and migration history with source. Restore intentionally excludes original ACLs and ownership; this is a data recovery drill, not a production cutover. Reapply and verify role grants before any real recovery deployment. Backups contain sensitive data; encrypt at rest and retain off-device copies. Record actual elapsed time, hash, verification results and recovery date. No recovery success is claimed until the drill runs. File hashes alone do not prove restoreability.
