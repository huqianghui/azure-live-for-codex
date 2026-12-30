// Sandboxed preload: exposes a fixed, typed API. No credentials and no Node APIs reach the page.
import { contextBridge, ipcRenderer } from "electron";
import { IPC, type RendererApi } from "../shared/types";

function on<T extends unknown[]>(channel: string, cb: (...args: T) => void): () => void {
  const listener = (_e: Electron.IpcRendererEvent, ...args: unknown[]) => cb(...(args as T));
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const api: RendererApi = {
  getState: () => ipcRenderer.invoke(IPC.getState),
  saveSettings: (patch) => ipcRenderer.invoke(IPC.saveSettings, patch),
  pickWorkspace: () => ipcRenderer.invoke(IPC.pickWorkspace),
  createSession: (req) => ipcRenderer.invoke(IPC.createSession, req),
  liveEvent: (sessionId, event) => ipcRenderer.send(IPC.liveEvent, sessionId, event),
  liveEnded: (sessionId, reason) => ipcRenderer.send(IPC.liveEnded, sessionId, reason),
  liveMic: (muted) => ipcRenderer.send(IPC.liveMic, muted),
  previewFrame: (dataUrl) => ipcRenderer.send(IPC.livePreview, dataUrl),
  onPreview: (cb) => on(IPC.livePreview, cb),
  shareChanged: (share) => ipcRenderer.send(IPC.shareChanged, share),
  listCaptureSources: (kind) => ipcRenderer.invoke(IPC.listCaptureSources, kind),
  selectCaptureSource: (id) => ipcRenderer.invoke(IPC.selectCaptureSource, id),
  requestMediaAccess: (kind) => ipcRenderer.invoke(IPC.requestMediaAccess, kind),
  cancelTask: () => ipcRenderer.invoke(IPC.cancelTask),
  submitText: (text) => ipcRenderer.invoke(IPC.submitText, text),
  respondApproval: (id, decision) => ipcRenderer.invoke(IPC.respondApproval, id, decision),
  newThread: () => ipcRenderer.invoke(IPC.newThread),
  listThreads: () => ipcRenderer.invoke(IPC.listThreads),
  listConversations: () => ipcRenderer.invoke(IPC.listConversations),
  readConversation: (id) => ipcRenderer.invoke(IPC.readConversation, id),
  deleteConversation: (id) => ipcRenderer.invoke(IPC.deleteConversation, id),
  readThread: (id) => ipcRenderer.invoke(IPC.readThread, id),
  resumeThread: (id) => ipcRenderer.invoke(IPC.resumeThread, id),
  restartCodex: () => ipcRenderer.invoke(IPC.restartCodex),
  checkRealtime: (model) => ipcRenderer.invoke(IPC.checkRealtime, model),
  checkDecider: () => ipcRenderer.invoke(IPC.checkDecider),
  onState: (cb) => on(IPC.state, cb),
  onLiveSend: (cb) => on(IPC.liveSend, cb),
  onKeyframeRequest: (cb) => on(IPC.keyframeRequest, cb),
  keyframeResult: (reqId, dataUrl) => ipcRenderer.send(IPC.keyframeResult, reqId, dataUrl),
  e2eAudio: () => ipcRenderer.invoke(IPC.e2eAudio),
  onShortcut: (cb) => on(IPC.shortcut, cb),
  skydive: (cmd, source) => ipcRenderer.invoke(IPC.skydive, cmd, source),
  createPreviewSession: (req) => ipcRenderer.invoke(IPC.previewSession, req),
  onUiCommand: (cb) => on(IPC.uiCommand, cb),
  onOverlay: (cb) => on(IPC.overlay, cb),
};

contextBridge.exposeInMainWorld("azureLive", api);
