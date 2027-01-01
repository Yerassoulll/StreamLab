$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
    $compiler="$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
    $files=@('desktop.cjs','extract.cjs','reclaim.cjs','sparse9.exe','engine13.cjs','tree11.cjs','record.cjs','arc10.cjs',
             'common.cjs','compat13.cjs','journal9.cjs','record.exe','src/c/LICENSE',
             'ui/app.js','ui/archive.js','ui/desktop.js','ui/index.html','ui/style.css','ui/logo.svg')
    $resources=@()
    foreach($file in $files){
        $id=$file.Replace('/','__').Replace('src__c__LICENSE','Loly-LICENSE.txt')
        $tmp=Join-Path $env:TEMP ([guid]::NewGuid().ToString()+'.gz')
        $data=[IO.File]::ReadAllBytes((Resolve-Path $file).Path)
        $gzip=[IO.Compression.GZipStream]::new([IO.File]::Open($tmp,[IO.FileMode]::CreateNew),[IO.Compression.CompressionMode]::Compress)
        try{$gzip.Write($data,0,$data.Length)}finally{$gzip.Dispose()}
        $resources+="/resource:$tmp,$id"
    }
    New-Item -ItemType Directory -Force dist/win-x64|Out-Null
    & $compiler /nologo /optimize+ /target:winexe /platform:x64 /out:dist\win-x64\StreamLab.exe /reference:System.Windows.Forms.dll /reference:System.Drawing.dll @resources StreamLab.cs
    if($LASTEXITCODE){throw 'Windows build failed'}
    Get-FileHash dist\win-x64\StreamLab.exe | Select-Object -ExpandProperty Hash
} finally {
    foreach($arg in $resources){Remove-Item -LiteralPath ($arg.Substring(10).Split(',')[0])}
    Pop-Location
}
