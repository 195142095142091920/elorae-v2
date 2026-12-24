Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = "C:\Users\User\elorae-v2"
sh.Run "node ""C:\Users\User\elorae-v2\scripts\sync-media-renames.mjs""", 0, False
