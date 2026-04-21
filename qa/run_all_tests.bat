@echo off
setlocal
cd /d %~dp0\..
node --check app.js || exit /b 1
node --check js\core-utils.js || exit /b 1
node --check js\core-storage.js || exit /b 1
for %%f in (qa\sprint*_tests.js) do (
  echo RUN %%f
  node %%f || exit /b 1
)
endlocal
