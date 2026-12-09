@echo off
setlocal EnableExtensions
chcp 65001 >nul

set "REPO_ROOT=%~dp0"
if "%REPO_ROOT:~-1%"=="\" set "REPO_ROOT=%REPO_ROOT:~0,-1%"
set "CLI_EXE=%REPO_ROOT%\target\release\agy-theme.exe"
set "DAEMON_EXE=%REPO_ROOT%\target\release\agy-theme-daemon.exe"

pushd "%REPO_ROOT%" >nul 2>&1

call :ensure_built
if errorlevel 1 (
    popd >nul 2>&1
    pause
    exit /b 1
)

rem Direct CLI pass-through if arguments were provided (e.g. agy-theme.bat install)
if "%~1"=="" goto menu
if /I "%~1"=="install" (
    call :ensure_fresh_for_install
    if errorlevel 1 (
        popd >nul 2>&1
        exit /b 1
    )
)
"%CLI_EXE%" --root "%REPO_ROOT%" %*
set "EXIT_CODE=%ERRORLEVEL%"
popd >nul 2>&1
exit /b %EXIT_CODE%

:menu
cls
echo ============================================================
echo   Antigravity Custom Theme - Rust Edition (Low RAM / Fast)
echo ============================================================
echo   Thu muc: %REPO_ROOT%
echo.
echo   [1] Cai dat ^& Chay ngam tu dong (Install + Task Scheduler)
echo   [2] Build lai theme (sau khi sua themes\themes.json)
echo   [3] Kiem tra trang thai ^& RAM thuc te (Status)
echo   [4] Kiem tra live tren Antigravity (Verify CDP)
echo   [5] Xem danh sach preset (Themes)
echo   [6] Chay ngam + tu build khi sua themes.json (Watch Mode)
echo   [7] Tam dung daemon (Stop)
echo   [8] Go cai dat ^& Khoi phuc giao dien mac dinh (Uninstall)
echo   [9] Build lai binary Rust (cargo build --release --locked)
echo   [0] Thoat
echo ============================================================
echo.
choice /C 1234567890 /N /M "Chon chuc nang (0-9): "
if errorlevel 255 goto menu
if errorlevel 10 goto do_exit
if errorlevel 9 goto do_rebuild_rust
if errorlevel 8 goto do_uninstall
if errorlevel 7 goto do_stop
if errorlevel 6 goto do_watch
if errorlevel 5 goto do_themes
if errorlevel 4 goto do_verify
if errorlevel 3 goto do_status
if errorlevel 2 goto do_build
if errorlevel 1 goto do_install

echo [!] Lua chon khong hop le. Vui long nhap so tu 0 den 9.
pause
goto menu

:do_install
call :ensure_fresh_for_install
if errorlevel 1 (
    echo.
    pause
    goto menu
)
"%CLI_EXE%" --root "%REPO_ROOT%" install
echo.
echo [Luu y] Neu day la lan cai dau tien (Antigravity v2.33.0+):
echo   Xem README.md de ket noi voi phien thu Antigravity rieng.
echo   Shortcut Antigravity hien co duoc giu nguyen.
echo.
pause
goto menu

:do_build
"%CLI_EXE%" --root "%REPO_ROOT%" build
echo.
pause
goto menu

:do_status
"%CLI_EXE%" --root "%REPO_ROOT%" status
echo.
pause
goto menu

:do_verify
"%CLI_EXE%" --root "%REPO_ROOT%" verify
echo.
pause
goto menu

:do_themes
"%CLI_EXE%" --root "%REPO_ROOT%" themes
echo.
pause
goto menu

:do_watch
call :ensure_fresh_for_install
if errorlevel 1 (
    echo.
    pause
    goto menu
)
"%CLI_EXE%" --root "%REPO_ROOT%" install --watch-themes
echo.
pause
goto menu

:do_stop
"%CLI_EXE%" --root "%REPO_ROOT%" stop
echo.
pause
goto menu

:do_uninstall
"%CLI_EXE%" --root "%REPO_ROOT%" uninstall
echo.
pause
goto menu

:do_rebuild_rust
where cargo >nul 2>&1
if errorlevel 1 (
    echo [Loi] Khong tim thay Rust ^(cargo^). Tai Rust tai: https://rustup.rs/
    pause
    goto menu
)
"%CLI_EXE%" --root "%REPO_ROOT%" stop
if errorlevel 1 (
    echo [Loi] Khong xac nhan duoc daemon da dung.
    pause
    goto menu
)
echo [Build] Dang bien dich ban Release (cargo build --release --locked)...
call cargo build --release --locked
if errorlevel 1 (
    echo [Loi] Bien dich that bai!
) else (
    echo [OK] Bien dich thanh cong! Chon [1] hoac [6] de bat lai daemon.
)
echo.
pause
goto menu

:do_exit
popd >nul 2>&1
exit /b 0

:ensure_fresh_for_install
if not exist "%REPO_ROOT%\Cargo.toml" exit /b 0
where cargo >nul 2>&1
if errorlevel 1 exit /b 0
set "AGY_BAT_ROOT=%REPO_ROOT%"
set "AGY_BAT_CLI=%CLI_EXE%"
set "AGY_BAT_DAEMON=%DAEMON_EXE%"
powershell.exe -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $cli=Get-Item -LiteralPath $env:AGY_BAT_CLI; $dmn=Get-Item -LiteralPath $env:AGY_BAT_DAEMON; $oldest=@($cli.LastWriteTimeUtc,$dmn.LastWriteTimeUtc)|Sort-Object|Select-Object -First 1; $inputs=@(Get-Item -LiteralPath (Join-Path $env:AGY_BAT_ROOT 'Cargo.toml')); $lock=Join-Path $env:AGY_BAT_ROOT 'Cargo.lock'; if(Test-Path -LiteralPath $lock){$inputs+=Get-Item -LiteralPath $lock}; $src=Join-Path $env:AGY_BAT_ROOT 'src'; if(Test-Path -LiteralPath $src){$inputs+=Get-ChildItem -LiteralPath $src -Recurse -File}; $newest=($inputs|Sort-Object LastWriteTimeUtc -Descending|Select-Object -First 1).LastWriteTimeUtc; if($newest -gt $oldest){exit 10}else{exit 0}"
if errorlevel 10 goto do_stale_rebuild
exit /b 0

:do_stale_rebuild
echo [Build] Phat hien ma nguon Rust moi hon binary, dang dung daemon va bien dich lai...
"%CLI_EXE%" --root "%REPO_ROOT%" stop
if errorlevel 1 (
    echo [Loi] Khong xac nhan duoc daemon da dung.
    exit /b 1
)
call cargo build --release --locked
if errorlevel 1 (
    echo [Loi] cargo build --release --locked that bai.
    exit /b 1
)
exit /b 0

:ensure_built
if exist "%CLI_EXE%" if exist "%DAEMON_EXE%" exit /b 0
echo [Setup] Chua co file release binary. Dang kiem tra Rust (cargo)...
where cargo >nul 2>&1
if errorlevel 1 (
    echo [Loi] Chua cai Rust toolchain ^(cargo^).
    echo Hay cai Rust tai https://rustup.rs/ roi mo lai agy-theme.bat.
    exit /b 1
)
echo [Setup] Dang bien dich lan dau (cargo build --release --locked)...
call cargo build --release --locked
if errorlevel 1 (
    echo [Loi] cargo build --release --locked that bai.
    exit /b 1
)
exit /b 0
