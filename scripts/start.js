#!/usr/bin/env node

const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const utils = require('./utils');

// ==================== Configuration ====================
const PROJECT_ROOT = path.resolve(__dirname, '..');
const BACKEND_DIR = path.join(PROJECT_ROOT, 'backend');
const FRONTEND_DIR = path.join(PROJECT_ROOT, 'frontend');
const BACKEND_ENV = path.join(BACKEND_DIR, '.env');
const BACKEND_VENV = path.join(BACKEND_DIR, '.venv');
const BACKEND_REQUIREMENTS = path.join(BACKEND_DIR, 'requirements.txt');
const FRONTEND_ENV = path.join(FRONTEND_DIR, '.env');

const MIN_NODE_VERSION = '18.0.0';
const MIN_PYTHON_VERSION = '3.10.0';

let childProcesses = [];

// ==================== Signal Handlers ====================
function cleanup() {
  utils.info('Shutting down services...');

  childProcesses.forEach(proc => {
    if (proc && !proc.killed) {
      try {
        if (utils.detectOS() === 'win') {
          require('child_process').exec(`taskkill /PID ${proc.pid} /T /F`);
        } else {
          proc.kill('SIGTERM');
        }
      } catch (e) {
        // Process already terminated
      }
    }
  });

  setTimeout(() => {
    process.exit(0);
  }, 1000);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);

// ==================== Pre-flight Checks ====================
async function runPreflightChecks() {
  utils.info('Running pre-flight checks...');
  let hasErrors = false;

  // 1. Node.js version
  const nodeVersion = utils.getNodeVersion();
  if (!nodeVersion) {
    utils.error('Node.js is not installed or not in PATH');
    hasErrors = true;
  } else if (utils.compareVersions(nodeVersion, MIN_NODE_VERSION) < 0) {
    utils.error(`Node.js ${MIN_NODE_VERSION}+ required (found ${nodeVersion})`);
    hasErrors = true;
  } else {
    utils.success(`Node.js ${nodeVersion}`);
  }

  // 2. Python version
  const pythonVersion = utils.getPythonVersion();
  if (!pythonVersion) {
    utils.error(`Python ${MIN_PYTHON_VERSION}+ is not installed or venv not found`);
    utils.info('To fix: cd backend && python -m venv .venv');
    hasErrors = true;
  } else if (utils.compareVersions(pythonVersion, MIN_PYTHON_VERSION) < 0) {
    utils.error(`Python ${MIN_PYTHON_VERSION}+ required (found ${pythonVersion})`);
    hasErrors = true;
  } else {
    utils.success(`Python ${pythonVersion}`);
  }

  // 3. Backend venv
  if (!utils.checkFileExists(BACKEND_VENV)) {
    utils.error(`Python venv not found at: ${BACKEND_VENV}`);
    utils.info('To fix: cd backend && python -m venv .venv && pip install -r requirements.txt');
    hasErrors = true;
  } else {
    utils.success('Backend venv exists');
  }

  // 4. Backend requirements
  if (!utils.checkFileExists(BACKEND_REQUIREMENTS)) {
    utils.error(`requirements.txt not found at: ${BACKEND_REQUIREMENTS}`);
    hasErrors = true;
  } else {
    utils.success('requirements.txt exists');
  }

  // 5. Frontend node_modules
  const frontendNodeModules = path.join(FRONTEND_DIR, 'node_modules');
  if (!utils.checkFileExists(frontendNodeModules)) {
    utils.warn('Frontend node_modules not found. Run: npm install --prefix ./frontend');
    // Not fatal, will try to install
  } else {
    utils.success('Frontend dependencies installed');
  }

  // 6. Root node_modules
  const rootNodeModules = path.join(PROJECT_ROOT, 'node_modules');
  if (!utils.checkFileExists(rootNodeModules)) {
    utils.error('Root node_modules not found. Run: npm install');
    hasErrors = true;
  } else {
    utils.success('Root dependencies installed');
  }

  // 7. Port availability — free leftover backend/Expo processes automatically
  for (const port of [8000, 8081]) {
    const label = port === 8000 ? 'backend' : 'Expo Metro';
    let available = await utils.checkPortAvailable(port);
    if (!available) {
      utils.warn(`Port ${port} in use (${label}) — freeing it…`);
      const killed = utils.freePort(port);
      // Give Windows a moment to release the socket
      await new Promise((r) => setTimeout(r, 800));
      available = await utils.checkPortAvailable(port);
      if (!available) {
        utils.error(`Port ${port} is still in use after freeing (${killed} process(es) targeted)`);
        if (utils.detectOS() === 'win') {
          utils.info(`To fix: netstat -ano | findstr :${port} (then taskkill /PID <pid> /F)`);
        } else {
          utils.info(`To fix: lsof -ti:${port} | xargs kill -9`);
        }
        hasErrors = true;
      } else {
        utils.success(`Port ${port} freed and available`);
      }
    } else {
      utils.success(`Port ${port} available`);
    }
  }

  // 8. Backend .env file
  if (!utils.checkFileExists(BACKEND_ENV)) {
    utils.warn(`Backend .env not found at: ${BACKEND_ENV}`);
    utils.info('SMTP and database configuration may not work. See backend/.env.example');
  } else {
    utils.success('Backend .env exists');
  }

  // 9. Frontend .env file
  if (!utils.checkFileExists(FRONTEND_ENV)) {
    utils.warn(`Frontend .env not found at: ${FRONTEND_ENV}`);
    utils.info('API configuration may not work. See frontend/.env.example');
  } else {
    utils.success('Frontend .env exists');
  }

  if (hasErrors) {
    utils.error('Pre-flight checks failed. Please fix the issues above.');
    process.exit(1);
  }

  utils.success('All pre-flight checks passed!');
}

// ==================== Service Startup ====================
function startService(name, command, displayName) {
  return new Promise((resolve, reject) => {
    utils.info(`Starting ${displayName}...`);

    const child = spawn(command, {
      shell: true,
      stdio: 'inherit',
      cwd: PROJECT_ROOT,
    });

    childProcesses.push(child);

    child.on('error', (err) => {
      utils.error(`${displayName} failed to start: ${err.message}`);
      reject(err);
    });

    child.on('exit', (code) => {
      if (code === 0) {
        utils.success(`${displayName} exited cleanly`);
      } else {
        utils.error(`${displayName} exited with code ${code}`);
      }
      // Remove from tracking
      childProcesses = childProcesses.filter(p => p.pid !== child.pid);
    });

    // Give service time to start
    setTimeout(() => {
      utils.success(`${displayName} started (PID: ${child.pid})`);
      resolve(child);
    }, 2000);
  });
}

// ==================== Main Execution ====================
async function main() {
  const args = process.argv.slice(2);
  const checkOnly = args.includes('--check');
  const platform = args[0] && !args[0].startsWith('--') ? args[0] : utils.detectOS();

  utils.info(`Platform: ${platform}`);
  utils.info(`Node version: ${utils.getNodeVersion()}`);
  utils.info(`Python version: ${utils.getPythonVersion()}`);

  // Run pre-flight checks
  try {
    await runPreflightChecks();
  } catch (err) {
    utils.error(`Pre-flight check error: ${err.message}`);
    process.exit(1);
  }

  if (checkOnly) {
    utils.success('Pre-flight checks completed successfully!');
    process.exit(0);
  }

  // Build commands
  const pythonExe = utils.resolvePythonExecutable();
  if (!pythonExe) {
    utils.error('Could not find Python executable');
    process.exit(1);
  }

  const backendCommand = utils.buildBackendCommand(pythonExe);
  const frontendCommand = utils.buildFrontendCommand();

  utils.info('Starting services...');
  utils.info(`Backend: ${backendCommand}`);
  utils.info(`Frontend: ${frontendCommand}`);

  try {
    // Use concurrently to run both services
    const concurrentlyPath = path.join(PROJECT_ROOT, 'node_modules', '.bin', 'concurrently');

    if (!fs.existsSync(concurrentlyPath)) {
      utils.error('concurrently not found. Run: npm install');
      process.exit(1);
    }

    const concurrentCommand = `"${concurrentlyPath}" -n frontend,backend -c cyan,magenta --kill-others-on-fail "${frontendCommand}" "${backendCommand}"`;
    utils.debug(`Concurrently command: ${concurrentCommand}`);

    const proc = spawn(concurrentCommand, {
      shell: true,
      stdio: 'inherit',
      cwd: PROJECT_ROOT,
    });

    childProcesses.push(proc);

    proc.on('error', (err) => {
      utils.error(`Failed to start services: ${err.message}`);
      process.exit(1);
    });

    proc.on('exit', (code) => {
      if (code === 0) {
        utils.success('Services exited cleanly');
      } else {
        utils.error(`Services exited with code ${code}`);
      }
      process.exit(code);
    });

    utils.success('Services started! Press Ctrl+C to stop.');
  } catch (err) {
    utils.error(`Failed to start services: ${err.message}`);
    cleanup();
    process.exit(1);
  }
}

// Run
main().catch(err => {
  utils.error(`Startup failed: ${err.message}`);
  cleanup();
  process.exit(1);
});
