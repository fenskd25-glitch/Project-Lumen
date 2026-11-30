Add-Type -TypeDefinition @'
using System;using System.Text;using System.Collections.Generic;using System.Runtime.InteropServices;
public class SofaWindowFind {
 public delegate bool CB(IntPtr h,IntPtr p);
 [DllImport("user32.dll")]public static extern bool EnumWindows(CB c,IntPtr p);
 [DllImport("user32.dll")]public static extern bool EnumChildWindows(IntPtr h,CB c,IntPtr p);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
 [DllImport("user32.dll")]public static extern IntPtr GetParent(IntPtr h);
 [DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetClassName(IntPtr h,StringBuilder s,int n);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
 public static string[] List(){var r=new List<string>();var seen=new HashSet<IntPtr>();CB add=(h,p)=>{uint owner;GetWindowThreadProcessId(h,out owner);if(owner==26004&&seen.Add(h)){var t=new StringBuilder(512);var c=new StringBuilder(256);GetWindowText(h,t,512);GetClassName(h,c,256);r.Add(h+" | parent="+GetParent(h)+" | visible="+IsWindowVisible(h)+" | "+c+" | "+t);}return true;};EnumWindows((h,p)=>{add(h,p);EnumChildWindows(h,add,IntPtr.Zero);return true;},IntPtr.Zero);return r.ToArray();}
}
'@
[SofaWindowFind]::List()
