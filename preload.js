// qq_lazy_media preload v1.3.1
// Exposes a tiny, purpose-built bridge to the in-QQ settings view.
"use strict";

const { contextBridge, ipcRenderer } = require("electron");

const api = {
  getState: () => ipcRenderer.invoke("qq_lazy_media:get-state"),
  setMode: (mode) => ipcRenderer.invoke("qq_lazy_media:set-mode", mode),
  setLog: (enabled) => ipcRenderer.invoke("qq_lazy_media:set-log", enabled),
  exportDiag: () => ipcRenderer.invoke("qq_lazy_media:export-diag"),
  clearLogs: () => ipcRenderer.invoke("qq_lazy_media:clear-logs"),
  resetHistory: () => ipcRenderer.invoke("qq_lazy_media:reset-history"),
};

try {
  contextBridge.exposeInMainWorld("qqLazyMedia", api);
} catch (e) {
  try { console.error("[qq_lazy_media] exposeInMainWorld failed: " + e.message); } catch (_) {}
}
