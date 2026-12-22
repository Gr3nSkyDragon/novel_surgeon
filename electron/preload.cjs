const { contextBridge, ipcRenderer } = require("electron");

/*
 * The little the desk may ask of the app around it. Each call answers with
 * where the file went, or null when the writer closed the save window.
 */
contextBridge.exposeInMainWorld("novelSurgeonDesk", {
  /** The window as it would print, saved straight to a PDF file. */
  savePdf: (name) => ipcRenderer.invoke("pdf:save-window", String(name)),
  /** A page of its own (such as the KDP cover template), saved to a PDF file. */
  savePdfFromHtml: (name, html) => ipcRenderer.invoke("pdf:save-html", String(name), String(html)),
});
