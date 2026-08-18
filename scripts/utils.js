const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const net = require('net');
const chalk = require('chalk');

// ==================== OS Detection ====================
function detectOS() {
  const platform = process.platform;
  if (platform === 'win32') return 'win';
  if (platform === 'darwin') return 'mac';
  return 'linux';
}

// ==================== Python Detection ====================
function resolvePythonExecutable() {
  const os = detectOS();
  const projectRoot = path.resolve(__dirname, '..');
  const backendDir = path.join(projectRoot, 'backend');

  if (os === 'win') {
    const pythonExe = path.join(backendDir, '.venv', 'Scripts', 'python.exe');
    if (fs.existsSync(pythonExe)) {
      return pythonExe;
    }
  } else {
    const pythonExe = path.join(backendDir, '.venv', 'bin', 'python');
    if (fs.existsSync(pythonExe)) {
      return pythonExe;
    }
  }

  // Fallback to system Python
  try {
    const sysPython = os === 'win' ? 'python' : 'python3';
    execSync(`${sysPython} --version`, { stdio: 'pipe' });
    return sysPython;
  } catch {
    return null;
  }
}

// ==================== Port Availability Check ====================
function checkPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        resolve(false);
      } else {
        resolve(true);
      }
    });
    server.once('listening', () => {
      server.close();
      resolve(true);
    });
    // Bind 0.0.0.0 — Expo/uvicorn listen on all interfaces; 127.0.0.1
    // checks can false-positive as free on Windows.
    server.listen(port, '0.0.0.0');
  });
}

/** Kill whatever is listening on a TCP port (dev convenience). */
function freePort(port) {
  const os = detectOS();
  try {
    if (os === 'win') {
      const out = execSync(
        `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort ${port} -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique"`,
        {
          encoding: 'utf-8',
          stdio: ['pipe', 'pipe', 'pipe'],
        }
      );
      const pids = new Set();
      out.split(/\r?\n/).forEach((line) => {
        const pid = line.trim();
        if (pid && /^\d+$/.test(pid) && pid !== '0') pids.add(pid);
      });
      pids.forEach((pid) => {
        try {
          execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'pipe' });
        } catch {
          // already gone
        }
      });
      return pids.size;
    }

    const out = execSync(`lsof -ti:${port}`, {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
    if (!out) return 0;
    const pids = out.split(/\s+/).filter(Boolean);
    pids.forEach((pid) => {
      try {
        execSync(`kill -9 ${pid}`, { stdio: 'pipe' });
      } catch {
        // already gone
      }
    });
    return pids.length;
  } catch {
    return 0;
  }
}

// ==================== File Existence Check ====================
function checkFileExists(filePath) {
  return fs.existsSync(filePath);
}

// ==================== Version Checking ====================
function getNodeVersion() {
  try {
    const version = execSync('node --version', { encoding: 'utf-8' }).trim();
    return version.replace('v', '');
  } catch {
    return null;
  }
}

function getPythonVersion() {
  try {
    const pythonExe = resolvePythonExecutable();
    if (!pythonExe) return null;
    const version = execSync(`${pythonExe} --version`, { encoding: 'utf-8' }).trim();
    return version.replace('Python ', '');
  } catch {
    return null;
  }
}

function compareVersions(version, minVersion) {
  const vParts = version.split('.').map(Number);
  const minParts = minVersion.split('.').map(Number);

  for (let i = 0; i < Math.max(vParts.length, minParts.length); i++) {
    const v = vParts[i] || 0;
    const min = minParts[i] || 0;
    if (v > min) return 1;
    if (v < min) return -1;
  }
  return 0;
}

// ==================== Logging ====================
function log(level, message) {
  const timestamp = new Date().toLocaleTimeString();
  const prefix = `[${timestamp}]`;

  switch (level) {
    case 'info':
      console.log(chalk.cyan(prefix), chalk.cyan('ℹ'), message);
      break;
    case 'success':
      console.log(chalk.green(prefix), chalk.green('✓'), message);
      break;
    case 'warn':
      console.log(chalk.yellow(prefix), chalk.yellow('⚠'), message);
      break;
    case 'error':
      console.error(chalk.red(prefix), chalk.red('✗'), message);
      break;
    case 'debug':
      if (process.env.DEBUG) {
        console.log(chalk.gray(prefix), chalk.gray('↓'), message);
      }
      break;
    default:
      console.log(prefix, message);
  }
}

function info(message) {
  log('info', message);
}

function success(message) {
  log('success', message);
}

function warn(message) {
  log('warn', message);
}

function error(message) {
  log('error', message);
}

function debug(message) {
  log('debug', message);
}

// ==================== Env File Reading ====================
function readEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return {};
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const env = {};

  content.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#')) {
      const [key, ...valueParts] = trimmed.split('=');
      const value = valueParts.join('=').trim();
      if (key.trim()) {
        env[key.trim()] = value;
      }
    }
  });

  return env;
}

// ==================== Command Building ====================
function buildBackendCommand(pythonExe) {
  const os = detectOS();
  const uvicornCmd = `${pythonExe} -m uvicorn main:app --reload --host 0.0.0.0 --port 8000`;

  if (os === 'win') {
    return `cd backend && ${uvicornCmd}`;
  } else {
    return `cd backend && ${uvicornCmd}`;
  }
}

function buildFrontendCommand() {
  // Fixed port avoids Expo's interactive "use another port?" prompt.
  return 'npm start --prefix ./frontend -- --port 8081';
}

// ==================== Exports ====================
module.exports = {
  detectOS,
  resolvePythonExecutable,
  checkPortAvailable,
  freePort,
  checkFileExists,
  getNodeVersion,
  getPythonVersion,
  compareVersions,
  readEnvFile,
  buildBackendCommand,
  buildFrontendCommand,
  log,
  info,
  success,
  warn,
  error,
  debug,
};
