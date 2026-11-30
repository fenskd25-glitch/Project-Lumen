$ErrorActionPreference='Stop'
$ui=Join-Path $PSScriptRoot 'editor-control.ps1'
function Find-Dialog([string]$title){
 for($i=0;$i -lt 20;$i++){
  $line=& (Join-Path $PSScriptRoot 'editor-windows.ps1') | Where-Object {$_ -match ('\|SunAwtDialog\|'+[regex]::Escape($title)+'$')} | Select-Object -First 1
  if($line){return [long]$line.Split('|')[0]};Start-Sleep -Milliseconds 200
 };throw "Missing dialog: $title"
}
$h=Find-Dialog '保存'
& $ui -AppId 35180 -Window $h -Mode field -X 490 -Y 664 -Text 'E:\dhs提示词\wallpaper-room\2D-02-20261127\sofa-structure-candidate-v03\exports\native-compat\GuQingHe-Sofa-Structure-v03.moc3'
$h=Find-Dialog '确定'
& $ui -AppId 35180 -Window $h -Mode click -X 740 -Y 199
Start-Sleep -Seconds 1
$h=Find-Dialog '确定'
& $ui -AppId 35180 -Window $h -Mode click -X 340 -Y 153
Start-Sleep -Seconds 3
