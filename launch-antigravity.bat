@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
if not exist "target\release\agy-theme.exe" (
    cargo build --release --locked
    if errorlevel 1 goto failed
)
"target\release\agy-theme.exe" --root "%CD%" launch
if errorlevel 1 goto failed
popd
exit /b 0

:failed
popd
pause
exit /b 1
