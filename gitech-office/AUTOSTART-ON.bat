@echo off
rem Starts GITECH Office by itself when you sign in to Windows. Run AUTOSTART-OFF.bat to stop that.
set "LINK=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\gitech-office.cmd"
> "%LINK%" echo @call "%~dp0RUN.bat"
if exist "%LINK%" (echo GITECH Office will now start when you sign in to Windows.) else (echo Could not set it up.)
pause
