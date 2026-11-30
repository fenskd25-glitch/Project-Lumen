$ErrorActionPreference='Stop'
$ui=Join-Path $PSScriptRoot 'editor-control.ps1'
function Find-Modal([string]$title){
 for($attempt=0;$attempt -lt 20;$attempt++){
  $line=(& (Join-Path $PSScriptRoot 'editor-windows.ps1'))|Where-Object {$_ -match ('\|SunAwtDialog\|'+[regex]::Escape($title)+'$')}|Select-Object -First 1
  if($line){return [long]($line.Split('|')[0])};Start-Sleep -Milliseconds 200
 };throw "Expected Cubism modal missing: $title"
}
& $ui -AppId 35180 -Window 7538728 -Mode click -X 1014 -Y 140
& $ui -AppId 35180 -Window 7538728 -Mode keys -Key CtrlS
& $ui -AppId 35180 -Window 7538728 -Mode click -X 34 -Y 53
& $ui -AppId 35180 -Window 7538728 -Mode click -X 176 -Y 379
& $ui -AppId 35180 -Window 7538728 -Mode click -X 437 -Y 447
$h=Find-Modal '确定'
& $ui -AppId 35180 -Window $h -Mode click -X 177 -Y 333
$h=Find-Modal '动态数据设置'
& $ui -AppId 35180 -Window $h -Mode click -X 249 -Y 657
$h=Find-Modal '保存'
& $ui -AppId 35180 -Window $h -Mode field -X 490 -Y 664 -Text 'E:\dhs提示词\wallpaper-room\2D-02-20261127\sofa-motion-candidate-v02\animation\SofaGreeting-v02-final.motion3.json'
