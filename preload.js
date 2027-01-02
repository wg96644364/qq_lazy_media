// qq_lazy_media preload v1.4.2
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
  setGroupOverride: (peer, mode) => ipcRenderer.invoke("qq_lazy_media:set-group-override", peer, mode),
  setTypeExempt: (key, enabled) => ipcRenderer.invoke("qq_lazy_media:set-type-exempt", key, enabled),
  openHomepage: () => ipcRenderer.invoke("qq_lazy_media:open-homepage"),
};

try {
  contextBridge.exposeInMainWorld("qqLazyMedia", api);
} catch (e) {
  try { console.error("[qq_lazy_media] exposeInMainWorld failed: " + e.message); } catch (_) {}
}
