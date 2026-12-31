@echo off
rem Baut Crashtest-Setup.exe mit dem Compiler, der in Windows steckt.
setlocal
cd /d "%~dp0"
set NET=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319
"%NET%\csc.exe" /nologo /utf8output /codepage:65001 /optimize+ /target:winexe /out:Crashtest-Setup.exe /win32icon:crashtest.ico /win32manifest:app.manifest /resource:..\media\logo-splash.svg,splash.svg /lib:"%NET%\WPF" /r:PresentationFramework.dll /r:PresentationCore.dll /r:WindowsBase.dll /r:"%NET%\System.Xaml.dll" /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:Microsoft.VisualBasic.dll Setup.cs
