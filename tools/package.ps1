param([Parameter(Mandatory=$true)][string]$OutputPath)
$ErrorActionPreference='Stop'
$sourceRoot=Split-Path -Parent $PSScriptRoot
if(-not $env:LUMEN_PRIVATE_POLICY){throw 'External local policy is required'}
& node "$PSScriptRoot/release-audit.mjs" --policy $env:LUMEN_PRIVATE_POLICY --root $sourceRoot
if($LASTEXITCODE -ne 0){throw 'Source audit failed'}
$outputFull=[IO.Path]::GetFullPath($OutputPath)
if($outputFull.StartsWith([IO.Path]::GetFullPath($sourceRoot)+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Write the archive outside the public source tree'}
if(Test-Path -LiteralPath $outputFull){throw 'Existing archive retained; choose a new output path'}
$manifest=Get-Content -Raw -LiteralPath "$sourceRoot/release-manifest.json" | ConvertFrom-Json
$names=@($manifest.files.path)+@('release-manifest.json')
Add-Type -AssemblyName System.IO.Compression.FileSystem
$stream=[IO.File]::Open($outputFull,[IO.FileMode]::CreateNew)
$zip=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create,$false)
try{foreach($name in $names){$entry=$zip.CreateEntry($name,[IO.Compression.CompressionLevel]::Optimal);$entry.LastWriteTime=[DateTimeOffset]::new(2000,1,1,0,0,0,[TimeSpan]::Zero);$inputFile=[IO.File]::OpenRead((Join-Path $sourceRoot $name));$destination=$entry.Open();try{$inputFile.CopyTo($destination)}finally{$inputFile.Dispose();$destination.Dispose()}}}finally{$zip.Dispose();$stream.Dispose()}
$verifyRoot=Join-Path ([IO.Path]::GetTempPath()) ('lumen-archive-check-'+[Guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($verifyRoot) | Out-Null
try{
 $archive=[IO.Compression.ZipFile]::OpenRead($outputFull)
 try{$actual=@($archive.Entries.FullName);if(@(Compare-Object ($names|Sort-Object) ($actual|Sort-Object)).Count){throw 'Archive list mismatch'}}finally{$archive.Dispose()}
 [IO.Compression.ZipFile]::ExtractToDirectory($outputFull,$verifyRoot)
 & node "$PSScriptRoot/release-audit.mjs" --policy $env:LUMEN_PRIVATE_POLICY --root $verifyRoot
 if($LASTEXITCODE -ne 0){throw 'Extracted archive audit failed'}
 [pscustomobject]@{passed=$true;entries=$names.Count;archiveSha256=(Get-FileHash -LiteralPath $outputFull -Algorithm SHA256).Hash} | ConvertTo-Json -Compress
}finally{
 $resolved=[IO.Path]::GetFullPath($verifyRoot);$tempBase=[IO.Path]::GetFullPath([IO.Path]::GetTempPath())
 if(-not $resolved.StartsWith($tempBase,[StringComparison]::OrdinalIgnoreCase)){throw 'Unexpected verification location'}
 Remove-Item -LiteralPath $resolved -Recurse -Force
}
