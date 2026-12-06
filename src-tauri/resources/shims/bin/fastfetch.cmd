@echo off
if "%VEIL_FASTFETCH_BIN%"=="" (
  if "%VEIL_ALIAS_FASTFETCH%"=="1" (
    veilfetch.exe %*
    exit /b %ERRORLEVEL%
  )
  echo fastfetch not found. Open Veil Settings ^(Ctrl+,^) -> Fastfetch/Veilfetch to install.
  exit /b 1
)
if "%VEIL_FASTFETCH_CONFIG%"=="" (
  "%VEIL_FASTFETCH_BIN%" %*
  exit /b %ERRORLEVEL%
)
echo %* | findstr /I /C:"--config" /C:"-c " >nul
if %ERRORLEVEL%==0 (
  "%VEIL_FASTFETCH_BIN%" %*
) else (
  "%VEIL_FASTFETCH_BIN%" --config "%VEIL_FASTFETCH_CONFIG%" %*
)
