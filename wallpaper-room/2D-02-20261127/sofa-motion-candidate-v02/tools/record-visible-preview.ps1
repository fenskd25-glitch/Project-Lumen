param([switch]$PreviewOnly)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public class SofaVisiblePreview {
 [DllImport("user32.dll")]public static extern bool SetProcessDPIAware();
 [DllImport("user32.dll")]public static extern IntPtr GetAncestor(IntPtr h,uint f);
 [DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);
 [DllImport("user32.dll")]public static extern bool SetWindowPos(IntPtr h,IntPtr z,int x,int y,int w,int t,uint f);
 [DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")]public static extern bool SetCursorPos(int x,int y);
 [DllImport("user32.dll")]public static extern void mouse_event(uint f,uint x,uint y,uint d,UIntPtr e);
}
'@
$root=Split-Path -Parent $PSScriptRoot
$runtime=Get-Content -LiteralPath (Join-Path $root 'run/runtime.json') -Raw|ConvertFrom-Json
$h=[SofaVisiblePreview]::GetAncestor([IntPtr]$runtime.window,2)
[SofaVisiblePreview]::SetProcessDPIAware()|Out-Null
[SofaVisiblePreview]::ShowWindow($h,9)|Out-Null
[SofaVisiblePreview]::SetWindowPos($h,[IntPtr](-1),140,55,1640,950,0x40)|Out-Null
[SofaVisiblePreview]::SetForegroundWindow($h)|Out-Null
try {
 Invoke-RestMethod -Uri 'http://127.0.0.1:58140/_preview/command' -Method Post -ContentType 'application/json' -Body '{"Type":18,"Name":"greetingReload","Value":true}'|Out-Null
 Start-Sleep -Seconds 3
 [SofaVisiblePreview]::SetWindowPos($h,[IntPtr](-1),140,55,1640,950,0x40)|Out-Null
 [SofaVisiblePreview]::SetCursorPos(380,73)|Out-Null
 [SofaVisiblePreview]::mouse_event(2,0,0,0,[UIntPtr]::Zero)
 [SofaVisiblePreview]::mouse_event(4,0,0,0,[UIntPtr]::Zero)
 Start-Sleep -Milliseconds 500
 $b=New-Object Drawing.Bitmap 1640,950
 $g=[Drawing.Graphics]::FromImage($b)
 $g.CopyFromScreen(140,55,0,0,$b.Size)
 $b.Save((Join-Path $root 'evidence/foreground-before-record.png'),[Drawing.Imaging.ImageFormat]::Png)
 $g.Dispose();$b.Dispose()
 if(-not $PreviewOnly){
  node (Join-Path $PSScriptRoot 'record-preview.cjs')
  node (Join-Path $PSScriptRoot 'make-review-comparison.cjs')
 }
}finally{
 [SofaVisiblePreview]::SetWindowPos($h,[IntPtr](-2),0,0,0,0,0x13)|Out-Null
}
