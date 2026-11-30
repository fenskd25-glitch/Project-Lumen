param([long]$ChildWindow)
Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;
public class GreetingPreviewWindow {
 [DllImport("user32.dll")]public static extern IntPtr GetAncestor(IntPtr h,uint f);
 [DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);
 [DllImport("user32.dll")]public static extern bool SetWindowPos(IntPtr h,IntPtr z,int x,int y,int w,int t,uint f);
 [DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);
}
'@
$window=[GreetingPreviewWindow]::GetAncestor([IntPtr]$ChildWindow,2)
[GreetingPreviewWindow]::ShowWindow($window,9)|Out-Null
[GreetingPreviewWindow]::SetWindowPos($window,[IntPtr]0,140,55,1640,950,0x0040)|Out-Null
[GreetingPreviewWindow]::SetForegroundWindow($window)|Out-Null
