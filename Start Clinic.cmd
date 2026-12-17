@echo off
cd /d "%~dp0"
echo Keep this window open while using the clinic.
set "PORT=3218"
echo Open http://127.0.0.1:3218 for Leaf Clinic
node server.js
pause
