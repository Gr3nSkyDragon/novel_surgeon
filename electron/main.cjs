const { app, BrowserWindow } = require("electron");
const { spawn } = require("node:child_process");
const http = require("node:http");
const path = require("node:path");

const port = 1420;
const url = `http://127.0.0.1:${port}/`;
const projectRoot = path.join(__dirname, "..");

function serverIsUp() {
  return new Promise((resolve) => {
    const request = http.get(url, (response) => {
      response.resume();
      resolve(response.statusCode >= 200 && response.statusCode < 500);
    });
    request.on("error", () => resolve(false));
    request.setTimeout(800, () => {
      request.destroy();
      resolve(false);
    });
  });
}

function waitForServer() {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = async () => {
      if (await serverIsUp()) {
        resolve();
        return;
      }
      if (Date.now() - started > 30000) {
        reject(new Error("The writing desk did not start."));
        return;
      }
      setTimeout(tick, 300);
    };
    tick();
  });
}

function startVite() {
  const nodeHome = path.dirname(process.execPath);
  const pathValue = [`C:\\Program Files\\nodejs`, nodeHome, process.env.PATH].filter(Boolean).join(";");
  return spawn("npm", ["run", "dev", "--", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: projectRoot,
    shell: true,
    stdio: "inherit",
    env: { ...process.env, PATH: pathValue },
    windowsHide: true,
  });
}

let vite;

app.whenReady().then(async () => {
  if (!(await serverIsUp())) vite = startVite();
  await waitForServer();
  const window = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1100,
    minHeight: 720,
    title: "Bookplate",
    backgroundColor: "#1c1916",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  await window.loadURL(url);
});

app.on("window-all-closed", () => {
  if (vite && !vite.killed) vite.kill();
  app.quit();
});
