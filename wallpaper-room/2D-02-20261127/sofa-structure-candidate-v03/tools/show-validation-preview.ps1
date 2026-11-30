$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public class V03PreviewFront {
 [DllImport("user32.dll")]public static extern IntPtr GetAncestor(IntPtr h,uint f);
 [DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);
 [DllImport("user32.dll")]public static extern bool SetWindowPos(IntPtr h,IntPtr z,int x,int y,int w,int t,uint f);
 [DllImport("user32.dll")]public static extern bool SetCursorPos(int x,int y);
 [DllImport("user32.dll")]public static extern void mouse_event(uint f,uint x,uint y,uint d,UIntPtr e);
 [DllImport("user32.dll")]public static extern bool SetProcessDPIAware();
 [DllImport("user32.dll")]public static extern int GetWindowLong(IntPtr h,int i);
 [DllImport("user32.dll")]public static extern int SetWindowLong(IntPtr h,int i,int v);
}
'@
$root=Split-Path -Parent $PSScriptRoot
$runtime=Get-Content -LiteralPath (Join-Path $root 'run/runtime.json') -Raw | ConvertFrom-Json
$h=[V03PreviewFront]::GetAncestor([IntPtr]$runtime.window,2)
[V03PreviewFront]::SetProcessDPIAware()|Out-Null
$style=[V03PreviewFront]::GetWindowLong($h,-16)
[V03PreviewFront]::SetWindowLong($h,-16,($style -bor 0x00CF0000))|Out-Null
$extended=[V03PreviewFront]::GetWindowLong($h,-20)
[V03PreviewFront]::SetWindowLong($h,-20,(($extended -band (-bnot 0x08000080)) -bor 0x00040000))|Out-Null
[V03PreviewFront]::ShowWindow($h,9)|Out-Null
[V03PreviewFront]::SetWindowPos($h,[IntPtr](-1),140,55,1500,950,0x60)|Out-Null
[V03PreviewFront]::SetCursorPos(380,73)|Out-Null
[V03PreviewFront]::mouse_event(2,0,0,0,[UIntPtr]::Zero)
[V03PreviewFront]::mouse_event(4,0,0,0,[UIntPtr]::Zero)
Start-Sleep -Milliseconds 1200
$b=New-Object Drawing.Bitmap 1500,950
$g=[Drawing.Graphics]::FromImage($b)
$g.CopyFromScreen(140,55,0,0,$b.Size)
$b.Save((Join-Path $root 'evidence/04-native-preview.png'),[Drawing.Imaging.ImageFormat]::Png)
$g.Dispose();$b.Dispose()
[V03PreviewFront]::SetWindowPos($h,[IntPtr](-2),0,0,0,0,0x13)|Out-Null
