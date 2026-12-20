@echo off
rem Lance la blockchain, deploie le contrat, puis lance le serveur et le site.
cd /d "%~dp0.."

netstat -ano | findstr "LISTENING" | findstr ":8545 :4001 :5173" >nul
if not errorlevel 1 (
  echo Un des ports 8545, 4001 ou 5173 est deja utilise.
  echo Fermez les anciennes fenetres de la demo puis relancez.
  pause
  exit /b 1
)

start "DiplomaChain-blockchain" cmd /k npx hardhat node
echo Demarrage de la blockchain...

:attente
ping -n 3 127.0.0.1 >nul
netstat -ano | findstr "LISTENING" | findstr ":8545" >nul
if errorlevel 1 goto attente

call npx hardhat run scripts/deploy.ts --network localhost
if errorlevel 1 (
  echo Le deploiement a echoue.
  pause
  exit /b 1
)

start "DiplomaChain-serveur" cmd /k node server/index.js
start "DiplomaChain-site" cmd /k npm --prefix frontend run dev

echo.
echo Ouvrez http://localhost:5173 dans le navigateur qui contient MetaMask.
