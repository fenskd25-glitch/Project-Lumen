$ErrorActionPreference='Stop'
$sceneRoot=Split-Path -Parent $PSScriptRoot
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;using System.Runtime.InteropServices;using System.Text;
public static class WeatherDesktop {
 public delegate bool EnumProc(IntPtr h,IntPtr p);
 [DllImport("user32.dll")]public static extern bool SetProcessDPIAware();
 [DllImport("user32.dll")]public static extern int GetSystemMetrics(int index);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern IntPtr FindWindow(string cls,string title);
 [DllImport("user32.dll")]public static extern bool EnumChildWindows(IntPtr h,EnumProc callback,IntPtr p);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetClassName(IntPtr h,StringBuilder text,int size);
 [DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);
}
'@
[WeatherDesktop]::SetProcessDPIAware()|Out-Null
$iconWindows=[Collections.Generic.List[object]]::new()
$callback=[WeatherDesktop+EnumProc]{param($handle,$unused)
 $class=[Text.StringBuilder]::new(256);[WeatherDesktop]::GetClassName($handle,$class,256)|Out-Null
 if($class.ToString() -eq 'SysListView32'){$iconWindows.Add([pscustomobject]@{handle=$handle.ToInt64();visible=[WeatherDesktop]::IsWindowVisible($handle)})}
 return $true
}
[WeatherDesktop]::EnumChildWindows([WeatherDesktop]::FindWindow('Progman',$null),$callback,[IntPtr]::Zero)|Out-Null
$info=[pscustomobject]@{hideIcons=(Get-ItemProperty -LiteralPath 'HKCU:/Software/Microsoft/Windows/CurrentVersion/Explorer/Advanced' -Name HideIcons).HideIcons;iconWindows=@($iconWindows.ToArray());checkedAt=(Get-Date).ToString('o')}
$info|ConvertTo-Json -Depth 4|Set-Content -LiteralPath (Join-Path $sceneRoot 'weather/evidence/desktop-icons-after.json') -Encoding utf8
(New-Object -ComObject Shell.Application).MinimizeAll()
Start-Sleep -Milliseconds 1100
$bitmap=[Drawing.Bitmap]::new([WeatherDesktop]::GetSystemMetrics(0),[WeatherDesktop]::GetSystemMetrics(1))
$graphics=[Drawing.Graphics]::FromImage($bitmap)
try{$graphics.CopyFromScreen(0,0,0,0,$bitmap.Size);$bitmap.Save((Join-Path $sceneRoot 'weather/evidence/04-formal-desktop-current.png'),[Drawing.Imaging.ImageFormat]::Png)}finally{$graphics.Dispose();$bitmap.Dispose()}
$info|ConvertTo-Json -Depth 4
