param([string]$ControlName,[string]$ControlId,[string]$DeformerId,[int]$ParentY,[int]$ExistingParameterY=0)
$ErrorActionPreference='Stop'
$ui=Join-Path $PSScriptRoot 'editor-control.ps1'
$enum=Join-Path $PSScriptRoot 'editor-windows.ps1'
function Invoke-Ui([long]$h,[string]$mode,[int]$x=0,[int]$y=0,[string]$value=''){
 & $ui -AppId 35180 -Window $h -Mode $mode -X $x -Y $y -Text $value
}
function Modal([string]$title){
 $windows=& $enum
 $match=$windows|Where-Object {$_ -match ('\|SunAwtDialog\|'+[regex]::Escape($title)+'$')}|Select-Object -First 1
 if(-not $match){throw "Missing actual modal: $title"}
 return [long]($match.Split('|')[0])
}
$main=7538728
if($ParentY -gt 0){Invoke-Ui $main click 180 $ParentY}
Invoke-Ui $main click 920 94
$dialog=Modal '创建弯曲变形器'
Invoke-Ui $dialog fill 235 127 $ControlName
Invoke-Ui $dialog fill 244 357 '4'
Invoke-Ui $dialog fill 315 357 '6'
Invoke-Ui $dialog click 339 500
Invoke-Ui $main field 549 282 $DeformerId
if($ExistingParameterY){
 Invoke-Ui $main click 390 $ExistingParameterY
 Invoke-Ui $main click 395 722
 Invoke-Ui $main click 585 $ExistingParameterY
 & $ui -AppId 35180 -Window $main -Mode capture -Name ($DeformerId+'-ready.png')
 return
}
Invoke-Ui $main click 587 930
$dialog=Modal '新参数'
Invoke-Ui $dialog fill 288 64 $ControlName
Invoke-Ui $dialog fill 285 103 $ControlId
Invoke-Ui $dialog fill 190 165 '0'
Invoke-Ui $dialog fill 427 165 '1'
Invoke-Ui $dialog click 194 375
Invoke-Ui $main click 390 897
Invoke-Ui $main click 395 722
Invoke-Ui $main click 585 897
& $ui -AppId 35180 -Window $main -Mode capture -Name ($ControlId+'-ready.png')


