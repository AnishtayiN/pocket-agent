"use strict";
/* پل امن بین رندرر و فرایند اصلی — هیچ ماژول Node در رندرر در دسترس نیست. */
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("aura", {
  bootstrap: function () { return ipcRenderer.invoke("bootstrap"); },
  send: function (text) { return ipcRenderer.invoke("send", text); },
  stop: function () { return ipcRenderer.invoke("stop"); },
  newChat: function () { return ipcRenderer.invoke("new-chat"); },
  historyGet: function () { return ipcRenderer.invoke("history-get"); },
  memoryGet: function () { return ipcRenderer.invoke("memory-get"); },
  memorySave: function (facts) { return ipcRenderer.invoke("memory-save", facts); },
  agentRename: function (name) { return ipcRenderer.invoke("agent-rename", name); },
  setAutoSpeak: function (value) { return ipcRenderer.invoke("auto-speak", value); },
  setApiKey: function (value) { return ipcRenderer.invoke("set-api-key", value); },
  setProvider: function (baseUrl, model) { return ipcRenderer.invoke("set-provider", baseUrl, model); },
  skillsGet: function () { return ipcRenderer.invoke("skills-get"); },
  skillsClear: function () { return ipcRenderer.invoke("skills-clear"); },
  exportChat: function () { return ipcRenderer.invoke("export-chat"); },
  attachFile: function () { return ipcRenderer.invoke("attach-file"); },
  clipboardRead: function () { return ipcRenderer.invoke("clipboard-read"); },
  openPath: function (p) { return ipcRenderer.invoke("open-path", p); },
  openExternal: function (url) { return ipcRenderer.invoke("open-external", url); },
  dialogMessage: function (opts) { return ipcRenderer.invoke("dialog-message", opts); },
  pythonConfirmReply: function (res) { return ipcRenderer.invoke("python-confirm-reply", res); },
  onEvent: function (cb) { ipcRenderer.on("aura:event", function (_ev, data) { cb(data.kind, data.payload); }); },
});
