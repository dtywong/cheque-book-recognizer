@echo off
setlocal
cd /d "%~dp0"
if not exist "build" mkdir "build"
javac -d "build" "CBRecognizer.java"
if errorlevel 1 goto failed

java -cp "build" CBRecognizer
if errorlevel 1 goto failed
exit /b 0

:failed
echo.
echo Check the error above, your Java JDK installation and the datafiles folder.
pause
exit /b 1
