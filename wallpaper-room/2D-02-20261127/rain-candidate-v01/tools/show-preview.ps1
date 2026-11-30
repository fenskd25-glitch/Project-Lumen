param([long]$ChildWindow)
Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public class RainPreviewWindow {
 [DllImport("user32.dll")]public static extern bool SetProcessDPIAware();
 [DllImport("user32.dll")]public static extern IntPtr GetAncestor(IntPtr h,uint f);
 [DllImport("user32.dll")]public static extern int GetWindowLong(IntPtr h,int i);
 [DllImport("user32.dll")]public static extern int SetWindowLong(IntPtr h,int i,int v);
 [DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);
 [DllImport("user32.dll")]public static extern bool SetWindowPos(IntPtr h,IntPtr z,int x,int y,int w,int t,uint f);
}
'@
[RainPreviewWindow]::SetProcessDPIAware()|Out-Null
$window=[RainPreviewWindow]::GetAncestor([IntPtr]$ChildWindow,2)
$style=[RainPreviewWindow]::GetWindowLong($window,-16)
[RainPreviewWindow]::SetWindowLong($window,-16,($style -bor 0x00CF0000))|Out-Null
$extended=[RainPreviewWindow]::GetWindowLong($window,-20)
[RainPreviewWindow]::SetWindowLong($window,-20,(($extended -band (-bnot 0x08000080)) -bor 0x00040000))|Out-Null
[RainPreviewWindow]::ShowWindow($window,9)|Out-Null
[RainPreviewWindow]::SetWindowPos($window,[IntPtr]0,140,55,1640,950,0x0060)|Out-Null
Write-Output $window.ToInt64()
