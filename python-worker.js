const PYODIDE_VERSION = '0.27.7';
const PYODIDE_SCRIPT = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/pyodide.js`;
let pyodidePromise;

function getPyodide() {
  if (!pyodidePromise) {
    pyodidePromise = new Promise((resolve, reject) => {
      try {
        importScripts(PYODIDE_SCRIPT);
        loadPyodide().then(resolve, reject);
      } catch (error) {
        reject(error);
      }
    });
  }
  return pyodidePromise;
}

self.onmessage = async ({ data }) => {
  if (data.type !== 'run') return;
  try {
    self.postMessage({ type: 'status', message: '正在載入 Python…' });
    const pyodide = await getPyodide();
    pyodide.setStdout({ batched: (text) => self.postMessage({ type: 'stdout', text }) });
    pyodide.setStderr({ batched: (text) => self.postMessage({ type: 'stderr', text }) });
    self.postMessage({ type: 'status', message: '正在執行…' });
    await pyodide.runPythonAsync(data.code);
    self.postMessage({ type: 'done', error: false });
  } catch (error) {
    self.postMessage({ type: 'stderr', text: `${error}\n` });
    self.postMessage({ type: 'done', error: true });
  }
};
