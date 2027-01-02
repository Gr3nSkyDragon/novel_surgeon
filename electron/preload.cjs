const { contextBridge, ipcRenderer } = require("electron");

/*
 * The little the desk may ask of the app around it. Saving a PDF answers with
 * where the file went, or null when the writer closed the save window.
 */
contextBridge.exposeInMainWorld("novelSurgeonDesk", {
  /** The window as it would print, saved straight to a PDF file. */
  savePdf: (name) => ipcRenderer.invoke("pdf:save-window", String(name)),
  /** A page of its own (such as the KDP cover template), saved to a PDF file. */
  savePdfFromHtml: (name, html) => ipcRenderer.invoke("pdf:save-html", String(name), String(html)),
  /** Asks for a folder. Its path, or null when the writer closed the window. */
  chooseFolder: (title) => ipcRenderer.invoke("folder:choose", String(title)),
  /** The open book's own words, for the spelling check. */
  spelling: (words) => ipcRenderer.invoke("spelling:words", Array.from(words, String)),
  /** Reading handwritten pages on this computer (see scribe.cjs). */
  scribe: {
    status: () => ipcRenderer.invoke("scribe:status"),
    download: (model) => ipcRenderer.invoke("scribe:download", String(model)),
    read: (model, jpeg) => ipcRenderer.invoke("scribe:read", String(model), jpeg),
    stop: () => ipcRenderer.invoke("scribe:stop"),
    rest: () => ipcRenderer.invoke("scribe:rest"),
    remove: (model) => ipcRenderer.invoke("scribe:remove", String(model)),
    onProgress: (hear) => {
      const pass = (_event, news) => hear(news);
      ipcRenderer.on("scribe:progress", pass);
      return () => ipcRenderer.off("scribe:progress", pass);
    },
  },
  /** The line to the phone app, open only while Apprentice is (see link.cjs). */
  phone: {
    listen: (port, hello) => ipcRenderer.invoke("phone:listen", port, hello),
    answer: (data, hello) => ipcRenderer.invoke("phone:answer", data, hello),
    stop: () => ipcRenderer.invoke("phone:stop"),
    onMessage: (hear) => {
      const pass = (_event, message) => hear(message);
      ipcRenderer.on("phone:message", pass);
      return () => ipcRenderer.off("phone:message", pass);
    },
    onGone: (hear) => {
      const pass = () => hear();
      ipcRenderer.on("phone:gone", pass);
      return () => ipcRenderer.off("phone:gone", pass);
    },
  },
});
