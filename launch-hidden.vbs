Set shell = CreateObject("WScript.Shell")
shell.CurrentDirectory = "C:\Users\sakiv\.gemini\antigravity\scratch\date-irrigation-assistant"
shell.Run "cmd /c npm.cmd run dev", 0, False
WScript.Sleep 2000
shell.Run "http://localhost:5174", 1, False
