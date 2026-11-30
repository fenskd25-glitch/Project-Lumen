param([object[]]$Actions=@(),[string]$OutputName='native-current.png',[switch]$KeepModal)
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'editor-control.ps1') -AppId 35180 -Window 7538728 -Mode capture
$nr=New-Object BlinkUI+RECT;[BlinkUI]::GetWindowRect([IntPtr]7538728,[ref]$nr)|Out-Null
[BlinkUI]::SetWindowPos([IntPtr]7538728,[IntPtr](-1),0,0,0,0,0x43)|Out-Null
[BlinkUI]::SetCursorPos($nr.L+100,$nr.T+15)|Out-Null;[BlinkUI]::mouse_event(2,0,0,0,[UIntPtr]::Zero);[BlinkUI]::mouse_event(4,0,0,0,[UIntPtr]::Zero);Start-Sleep -Milliseconds 150
if(-not $KeepModal){[BlinkUI]::Vk(27,$false);[BlinkUI]::Vk(27,$true)}
foreach($step in $Actions){
 if($step.op -in @('click','right','move','double','field','drag')){
  [BlinkUI]::SetCursorPos($nr.L+[int]$step.x,$nr.T+[int]$step.y)|Out-Null
  if($step.op -ne 'move'){
   if($step.modifier -eq 'Shift'){[BlinkUI]::Vk(16,$false)}
   $down=2;$up=4;if($step.op -eq 'right'){$down=8;$up=16}
   [BlinkUI]::mouse_event($down,0,0,0,[UIntPtr]::Zero)
   if($step.op -eq 'drag'){Start-Sleep -Milliseconds 250;for($i=1;$i -le 20;$i++){[BlinkUI]::SetCursorPos([int]($nr.L+$step.x+($step.endX-$step.x)*$i/20),[int]($nr.T+$step.y+($step.endY-$step.y)*$i/20))|Out-Null;Start-Sleep -Milliseconds 35}}
   [BlinkUI]::mouse_event($up,0,0,0,[UIntPtr]::Zero)
   if($step.op -eq 'double'){Start-Sleep -Milliseconds 80;[BlinkUI]::mouse_event(2,0,0,0,[UIntPtr]::Zero);[BlinkUI]::mouse_event(4,0,0,0,[UIntPtr]::Zero)}
   if($step.modifier -eq 'Shift'){[BlinkUI]::Vk(16,$true)}
   if($step.op -eq 'field'){Start-Sleep -Milliseconds 100;[BlinkUI]::Vk(17,$false);[BlinkUI]::Vk(65,$false);[BlinkUI]::Vk(65,$true);[BlinkUI]::Vk(17,$true);[BlinkUI]::Type([string]$step.text);if($step.enter){[BlinkUI]::Vk(13,$false);[BlinkUI]::Vk(13,$true)}}
  }
 }elseif($step.op -eq 'key'){
  $parts=$step.key -split '\+';$keyCode=@{Enter=13;Escape=27;Tab=9;Space=32;Delete=46;Home=36;End=35;Right=39;Left=37;Up=38;Down=40}[$parts[-1]]
  if(-not $keyCode){$keyCode=[int][char]$parts[-1]}
  if($parts -contains 'Ctrl'){[BlinkUI]::Vk(17,$false)};if($parts -contains 'Shift'){[BlinkUI]::Vk(16,$false)};if($parts -contains 'Alt'){[BlinkUI]::Vk(18,$false)}
  [BlinkUI]::Vk($keyCode,$false);[BlinkUI]::Vk($keyCode,$true)
  if($parts -contains 'Alt'){[BlinkUI]::Vk(18,$true)};if($parts -contains 'Shift'){[BlinkUI]::Vk(16,$true)};if($parts -contains 'Ctrl'){[BlinkUI]::Vk(17,$true)}
 }elseif($step.op -eq 'text'){[BlinkUI]::Type([string]$step.text)}
 elseif($step.op -eq 'wheel'){[BlinkUI]::SetCursorPos($nr.L+[int]$step.x,$nr.T+[int]$step.y)|Out-Null;[BlinkUI]::Wheel([int]$step.delta)}
 Start-Sleep -Milliseconds $(if($step.ms){[int]$step.ms}else{250})
}
Start-Sleep -Milliseconds 350
$b=New-Object Drawing.Bitmap ($nr.R-$nr.L),($nr.B-$nr.T);$g=[Drawing.Graphics]::FromImage($b);$g.CopyFromScreen($nr.L,$nr.T,0,0,$b.Size);$b.Save((Join-Path (Split-Path $PSScriptRoot -Parent) "evidence\$OutputName"),[Drawing.Imaging.ImageFormat]::Png);$g.Dispose();$b.Dispose()
[BlinkUI]::SetWindowPos([IntPtr]7538728,[IntPtr](-2),0,0,0,0,0x13)|Out-Null
