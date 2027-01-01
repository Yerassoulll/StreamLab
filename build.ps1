param([string]$Zig = 'zig')
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    & $Zig cc -O2 -Isrc/c -include io.h -include fcntl.h record.c src/c/lolz_common.c src/c/lolz_models.c src/c/lolz_tables.c src/c/lolz_rans.c src/c/lolz_framing.c src/c/lolz_ldmf.c -o record.exe
    if ($LASTEXITCODE) { throw 'record build failed' }
    & $Zig cc -O2 sparse9.c -o sparse9.exe
    if ($LASTEXITCODE) { throw 'sparse build failed' }
} finally { Pop-Location }
