$ErrorActionPreference='Stop'
$ui=Join-Path $PSScriptRoot 'editor-control.ps1'
function Dialog([string]$title){
 for($i=0;$i -lt 30;$i++){
  $line=& (Join-Path $PSScriptRoot 'editor-windows.ps1') | Where-Object {$_ -match ('\|SunAwtDialog\|'+[regex]::Escape($title)+'$')}|Select-Object -First 1
  if($line){return [long]$line.Split('|')[0]};Start-Sleep -Milliseconds 250
 };throw "Missing $title"
}
& $ui -AppId 35180 -Window 7538728 -Mode keys -Key CtrlO
$h=Dialog '打开'
& $ui -AppId 35180 -Window $h -Mode field -X 490 -Y 664 -Text 'E:\dhs提示词\wallpaper-room\2D-02-20261127\sofa-structure-candidate-v03\baseline\GuQingHe-Sofa-Body-v02.cmo3'
Start-Sleep -Seconds 2
& $ui -AppId 35180 -Window 7538728 -Mode click -X 34 -Y 53
& $ui -AppId 35180 -Window 7538728 -Mode click -X 176 -Y 379
& $ui -AppId 35180 -Window 7538728 -Mode click -X 430 -Y 379
$h=Dialog '导出设置'
& $ui -AppId 35180 -Window $h -Mode capture -Name source-export-settings.png
