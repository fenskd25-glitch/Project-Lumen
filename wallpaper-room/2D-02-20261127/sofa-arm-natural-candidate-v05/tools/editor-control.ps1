param([int]$AppId=11856,[long]$Window=4722246,[string]$Mode='capture',[string]$Name='current.png',[int]$X=0,[int]$Y=0,[string]$Text='',[string]$Key='',[int]$Delta=-360,[string]$Modifier='',[int]$EndX=-1,[int]$EndY=-1)
$ErrorActionPreference='Stop';$out=Join-Path (Split-Path -Parent $PSScriptRoot) 'evidence'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public class BlinkUI { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
 [StructLayout(LayoutKind.Sequential)]public struct RECT{public int L,T,R,B;}
 [StructLayout(LayoutKind.Sequential)]public struct POINT{public int X,Y;}
 [StructLayout(LayoutKind.Sequential)]public struct MOUSEINPUT{public int dx,dy;public uint mouseData,dwFlags,time;public UIntPtr dwExtraInfo;}
 [StructLayout(LayoutKind.Sequential)]public struct KEYBDINPUT{public ushort wVk,wScan;public uint dwFlags,time;public UIntPtr dwExtraInfo;}
 [StructLayout(LayoutKind.Explicit)]public struct UNION{[FieldOffset(0)]public MOUSEINPUT mi;[FieldOffset(0)]public KEYBDINPUT ki;}
 [StructLayout(LayoutKind.Sequential)]public struct INPUT{public uint type;public UNION u;}
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
 [DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);
 [DllImport("user32.dll")]public static extern bool SetWindowPos(IntPtr h,IntPtr z,int x,int y,int w,int a,uint f);
 [DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out RECT r);
 [DllImport("user32.dll")]public static extern bool PrintWindow(IntPtr h,IntPtr dc,uint f);
 [DllImport("user32.dll")]public static extern bool SetCursorPos(int x,int y);
 [DllImport("user32.dll")]public static extern IntPtr WindowFromPoint(POINT p);
 [DllImport("user32.dll")]public static extern void mouse_event(uint f,uint x,uint y,uint d,UIntPtr e);
 [DllImport("user32.dll")]public static extern uint SendInput(uint n,INPUT[] a,int s);
 [DllImport("user32.dll")]public static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);
 public static void Vk(ushort k,bool up){var a=new INPUT[1];a[0].type=1;a[0].u.ki.wVk=k;a[0].u.ki.dwFlags=up?2u:0u;SendInput(1,a,Marshal.SizeOf(typeof(INPUT)));}
 public static void Type(string s){foreach(char c in s){var a=new INPUT[2];for(int j=0;j<2;j++){a[j].type=1;a[j].u.ki.wScan=c;a[j].u.ki.dwFlags=j==0?4u:6u;}SendInput(2,a,Marshal.SizeOf(typeof(INPUT)));}}
 public static void Wheel(int d){mouse_event(0x800,0,0,unchecked((uint)d),UIntPtr.Zero);}
}
'@
[BlinkUI]::SetProcessDPIAware()|Out-Null; $h=[IntPtr]$Window;[uint32]$owner=0;[BlinkUI]::GetWindowThreadProcessId($h,[ref]$owner)|Out-Null
if($owner -ne $AppId){throw 'Not the recorded Cubism Editor process'}
[BlinkUI]::ShowWindow($h,9)|Out-Null; $taskShell=New-Object -ComObject WScript.Shell; $taskShell.AppActivate($AppId)|Out-Null
if($Window -eq 11734828){[BlinkUI]::SetWindowPos($h,[IntPtr]0,0,0,1800,1000,0x44)|Out-Null}
[BlinkUI]::SetWindowPos($h,[IntPtr](-1),0,0,0,0,0x43)|Out-Null
[BlinkUI]::SetForegroundWindow($h)|Out-Null;Start-Sleep -Milliseconds 900
$r=New-Object BlinkUI+RECT;[BlinkUI]::GetWindowRect($h,[ref]$r)|Out-Null
try{
 if($Mode -in @('click','doubleclick','rightclick','wheel','field','fill','drag','contextclick')){
  if($X -lt 0 -or $Y -lt 0 -or $X -ge $r.R-$r.L -or $Y -ge $r.B-$r.T){throw 'Outside target window'}
  $p=New-Object BlinkUI+POINT;$p.X=$r.L+$X;$p.Y=$r.T+$Y;[uint32]$hit=0
  [BlinkUI]::GetWindowThreadProcessId([BlinkUI]::WindowFromPoint($p),[ref]$hit)|Out-Null
  if($hit -ne $AppId){throw "Own editor covered at $($p.X),$($p.Y), owner=$hit, foreground=$([BlinkUI]::GetForegroundWindow())"}
  [BlinkUI]::SetCursorPos($p.X,$p.Y)|Out-Null
  Start-Sleep -Milliseconds 75
  $mods=@();foreach($m in ($Modifier -split '\+')){if($m){$v=@{Ctrl=17;Shift=16;Alt=18;B=66;Space=32}[$m];if(-not $v){throw 'Unknown modifier'};$mods+=$v;[BlinkUI]::Vk($v,$false)}}
  try{
   if($Mode -eq 'contextclick'){
 [BlinkUI]::mouse_event(2,0,0,0,[UIntPtr]::Zero);[BlinkUI]::mouse_event(4,0,0,0,[UIntPtr]::Zero);Start-Sleep -Milliseconds 400
 [BlinkUI]::mouse_event(8,0,0,0,[UIntPtr]::Zero);[BlinkUI]::mouse_event(16,0,0,0,[UIntPtr]::Zero)
 Start-Sleep -Milliseconds 800
 [BlinkUI]::SetCursorPos($r.L+$EndX,$r.T+$EndY)|Out-Null
 [BlinkUI]::mouse_event(2,0,0,0,[UIntPtr]::Zero);[BlinkUI]::mouse_event(4,0,0,0,[UIntPtr]::Zero)
}elseif($Mode -eq 'doubleclick'){[BlinkUI]::mouse_event(2,0,0,0,[UIntPtr]::Zero);[BlinkUI]::mouse_event(4,0,0,0,[UIntPtr]::Zero);Start-Sleep -Milliseconds 80;[BlinkUI]::mouse_event(2,0,0,0,[UIntPtr]::Zero);[BlinkUI]::mouse_event(4,0,0,0,[UIntPtr]::Zero)}elseif($Mode -eq 'rightclick'){[BlinkUI]::mouse_event(8,0,0,0,[UIntPtr]::Zero);[BlinkUI]::mouse_event(16,0,0,0,[UIntPtr]::Zero)}elseif($Mode -eq 'wheel'){[BlinkUI]::Wheel($Delta)}else{
    [BlinkUI]::mouse_event(2,0,0,0,[UIntPtr]::Zero)
    if($Mode -eq 'drag'){
     if($EndX -lt 0 -or $EndY -lt 0 -or $EndX -ge $r.R-$r.L -or $EndY -ge $r.B-$r.T){throw 'Drag endpoint outside editor'}
     for($i=1;$i -le 16;$i++){[BlinkUI]::SetCursorPos([int]($r.L+$X+($EndX-$X)*$i/16),[int]($r.T+$Y+($EndY-$Y)*$i/16))|Out-Null;Start-Sleep -Milliseconds 20}
    }
    [BlinkUI]::mouse_event(4,0,0,0,[UIntPtr]::Zero)
   }
  }finally{foreach($v in $mods){[BlinkUI]::Vk($v,$true)}}
  if($Mode -in @('field','fill')){
   Start-Sleep -Milliseconds 100;[BlinkUI]::Vk(17,$false);[BlinkUI]::Vk(65,$false);[BlinkUI]::Vk(65,$true);[BlinkUI]::Vk(17,$true)
   if($Text.Length -eq 0){[BlinkUI]::Vk(8,$false);[BlinkUI]::Vk(8,$true)}else{[BlinkUI]::Type($Text)};if($Mode -eq 'field'){[BlinkUI]::Vk(13,$false);[BlinkUI]::Vk(13,$true)}
  }
 }elseif($Mode -eq 'keys' -or $Mode -eq 'text'){
  [uint32]$focus=0;[BlinkUI]::GetWindowThreadProcessId([BlinkUI]::GetForegroundWindow(),[ref]$focus)|Out-Null
  if($focus -ne $AppId){
   # Java sometimes refuses SetForegroundWindow; a normal title-bar click
   # activates this editor while keeping its existing text-field focus.
   $a=New-Object BlinkUI+POINT;$a.X=$r.L+100;$a.Y=$r.T+15;[uint32]$hit=0
   [BlinkUI]::GetWindowThreadProcessId([BlinkUI]::WindowFromPoint($a),[ref]$hit)|Out-Null
   if($hit -eq $AppId){[BlinkUI]::SetCursorPos($a.X,$a.Y)|Out-Null;[BlinkUI]::mouse_event(2,0,0,0,[UIntPtr]::Zero);[BlinkUI]::mouse_event(4,0,0,0,[UIntPtr]::Zero);Start-Sleep -Milliseconds 900}
   [BlinkUI]::GetWindowThreadProcessId([BlinkUI]::GetForegroundWindow(),[ref]$focus)|Out-Null
  }
  if($focus -ne $AppId){throw 'Editor has no focus; no keyboard input'}
  if($Mode -eq 'text'){[BlinkUI]::Type($Text)}else{
   $map=@{CtrlH=72;CtrlT=84;CtrlO=79;CtrlW=87;T=84;CtrlS=83;CtrlC=67;CtrlShiftC=67;CtrlShiftV=86;CtrlV=86;CtrlA=65;CtrlShiftA=65;CtrlShiftS=83;CtrlZ=90;Ctrl1=49;F=70;Enter=13;Escape=27;Tab=9;Space=32;Up=38;Down=40;Right=39;Left=37;ShiftF10=121;F2=113;Delete=46;Home=36;End=35}
   $vk=$map[$Key];if(-not $vk){throw 'Unknown shortcut'}
   if($Key.StartsWith('Ctrl')){[BlinkUI]::Vk(17,$false)}
   if($Key.Contains('Shift')){[BlinkUI]::Vk(16,$false)}
   [BlinkUI]::Vk($vk,$false);[BlinkUI]::Vk($vk,$true)
   if($Key.Contains('Shift')){[BlinkUI]::Vk(16,$true)}
   if($Key.StartsWith('Ctrl')){[BlinkUI]::Vk(17,$true)}
  }
 }elseif($Mode -eq 'close'){[BlinkUI]::PostMessage($h,0x10,[IntPtr]0,[IntPtr]0)|Out-Null}
 Start-Sleep -Milliseconds 350
 if($Mode -eq 'capture' -or $Name -ne 'current.png'){
  [BlinkUI]::GetWindowRect($h,[ref]$r)|Out-Null
  if($r.R-$r.L -lt 200 -or $r.B-$r.T -lt 100){throw 'Not a full window capture'}
  $b=New-Object Drawing.Bitmap ($r.R-$r.L),($r.B-$r.T);$g=[Drawing.Graphics]::FromImage($b);$dc=$g.GetHdc()
  $g.ReleaseHdc($dc);$g.CopyFromScreen($r.L,$r.T,0,0,$b.Size);$ok=$true
  if(-not $ok){throw 'Capture failed'};$b.Save((Join-Path $out $Name),[Drawing.Imaging.ImageFormat]::Png);$g.Dispose();$b.Dispose()
 }
}finally{[BlinkUI]::SetWindowPos($h,[IntPtr](-2),0,0,0,0,0x13)|Out-Null}
[pscustomobject]@{at=(Get-Date).ToString('o');window=$Window;mode=$Mode;key=$Key;x=$X;y=$Y;name=$Name;text=$Text}|ConvertTo-Json -Compress|Add-Content -LiteralPath "$out\ui-actions.jsonl" -Encoding UTF8
























