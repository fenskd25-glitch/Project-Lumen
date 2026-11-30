param([string]$Output,[string]$StopFile,[string]$ReadyFile)
$ErrorActionPreference='Stop'
$libraries='C:/Users/10790/AppData/Local/Programs/Lively Wallpaper'
foreach($name in @('NAudio.Core.dll','NAudio.Wasapi.dll','NAudio.WinMM.dll')){[Reflection.Assembly]::LoadFrom((Join-Path $libraries $name))|Out-Null}
$capture=[NAudio.Wave.WasapiLoopbackCapture]::new()
$writer=[NAudio.Wave.WaveFileWriter]::new($Output,$capture.WaveFormat)
$job=Register-ObjectEvent -InputObject $capture -EventName DataAvailable -MessageData $writer -Action {$Event.MessageData.Write($EventArgs.Buffer,0,$EventArgs.BytesRecorded)}
try{
 $capture.StartRecording();'ready'|Set-Content -LiteralPath $ReadyFile
 $deadline=(Get-Date).AddSeconds(150)
 while(!(Test-Path -LiteralPath $StopFile) -and (Get-Date) -lt $deadline){Start-Sleep -Milliseconds 100}
 $capture.StopRecording();Start-Sleep -Milliseconds 300
}finally{Unregister-Event -SourceIdentifier $job.Name -ErrorAction SilentlyContinue;Remove-Job -Job $job -Force -ErrorAction SilentlyContinue;$writer.Dispose();$capture.Dispose()}
Get-Item -LiteralPath $Output | Select-Object Name,Length | ConvertTo-Json
