param([int]$TargetAppId=9408)
Add-Type -TypeDefinition 'using System;using System.Text;using System.Runtime.InteropServices; public class HeheWindows { public delegate bool CB(IntPtr h,IntPtr p); [DllImport("user32.dll")]public static extern bool EnumWindows(CB c,IntPtr p);[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);[DllImport("user32.dll")]public static extern int GetWindowText(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);}'
$rows=New-Object Collections.Generic.List[string]
[HeheWindows]::EnumWindows({param($h,$p) [uint32]$ownerId=0;[HeheWindows]::GetWindowThreadProcessId($h,[ref]$ownerId)|Out-Null;if($ownerId -eq $TargetAppId -and [HeheWindows]::IsWindowVisible($h)){$s=New-Object Text.StringBuilder 300;[HeheWindows]::GetWindowText($h,$s,300)|Out-Null;$rows.Add("$h $s")};return $true},[IntPtr]::Zero)|Out-Null
$rows
