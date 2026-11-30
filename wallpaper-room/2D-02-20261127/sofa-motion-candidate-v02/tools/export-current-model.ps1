$ErrorActionPreference='Stop'
$ui=Join-Path $PSScriptRoot 'editor-control.ps1'
function Find-Modal([string]$title){
 for($attempt=0;$attempt -lt 15;$attempt++){
  $line=(& (Join-Path $PSScriptRoot 'editor-windows.ps1'))|Where-Object {$_ -match ('\|SunAwtDialog\|'+[regex]::Escape($title)+'$')}|Select-Object -First 1
  if($line){return [long]($line.Split('|')[0])};Start-Sleep -Milliseconds 200
 };throw "Expected Cubism modal missing: $title"
}
$h=Find-Modal '导出设置'
& $ui -AppId 35180 -Window $h -Mode click -X 134 -Y 670
$h=Find-Modal '保存'
& $ui -AppId 35180 -Window $h -Mode field -X 490 -Y 664 -Text 'E:\dhs提示词\wallpaper-room\2D-02-20261127\sofa-motion-candidate-v02\model\runtime\GuQingHe-Sofa-Body-v02.moc3'
$h=Find-Modal '确定'
& $ui -AppId 35180 -Window $h -Mode click -X 740 -Y 199
$h=Find-Modal '确定'
Start-Sleep -Seconds 1
& $ui -AppId 35180 -Window $h -Mode click -X 340 -Y 153
