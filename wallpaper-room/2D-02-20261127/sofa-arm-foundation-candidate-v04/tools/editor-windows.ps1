Add-Type -TypeDefinition @'
using System;using System.Text;using System.Collections.Generic;using System.Runtime.InteropServices;
public class BlinkWindows {
 public delegate bool CB(IntPtr h,IntPtr l);
 [DllImport("user32.dll")]public static extern bool EnumWindows(CB c,IntPtr l);
 [DllImport("user32.dll")]public static extern bool EnumChildWindows(IntPtr h,CB c,IntPtr l);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetClassName(IntPtr h,StringBuilder s,int n);
 [DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);
 public static string[] List(){var r=new List<string>();EnumWindows((h,l)=>{uint p;GetWindowThreadProcessId(h,out p);if(p==35180&&IsWindowVisible(h)){var s=new StringBuilder(1024);var c=new StringBuilder(256);GetWindowText(h,s,1024);GetClassName(h,c,256);r.Add(h+"|"+c+"|"+s);EnumChildWindows(h,(ch,u)=>{var t=new StringBuilder(512);var k=new StringBuilder(256);GetWindowText(ch,t,512);GetClassName(ch,k,256);if(k.ToString()=="Edit"||k.ToString()=="Button")r.Add(" child "+ch+"|"+k+"|"+t);return true;},IntPtr.Zero);}return true;},IntPtr.Zero);return r.ToArray();}
}
'@
[BlinkWindows]::List()





