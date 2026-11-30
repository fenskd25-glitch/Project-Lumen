Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
folder = fso.GetParentFolderName(WScript.ScriptFullName)
binary = "E:\zhengshi,live2d_pet\whale-girl\desktop\windows\node_modules\electron\dist\electron.exe"
shell.Run Chr(34) & binary & Chr(34) & " " & Chr(34) & folder & "\launch.cjs" & Chr(34) & " --open", 0, False
