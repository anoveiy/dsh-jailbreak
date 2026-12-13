@echo off
REM dsh-jailbreak 便携启动器（Windows）
REM 自带 Node 运行时与 DSH，无需系统预装。
setlocal EnableExtensions
pushd "%~dp0.." >nul
set "DSH_HOME=%CD%\home"
set "PATH=%CD%\node;%PATH%"
"%CD%\node\node.exe" "%CD%\dsh\node_modules\@deepseek-ai\dsh\lib\bin.js" %*
set "RC=%ERRORLEVEL%"
popd >nul
exit /b %RC%
