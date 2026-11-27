'use strict';

const {contextBridge, ipcRenderer, webUtils} = require('electron');

const invoke = (channel) => (payload) => ipcRenderer.invoke(channel, payload);

contextBridge.exposeInMainWorld('pad2psConnect', {
  start: invoke('lan:start'),
  stop: invoke('lan:stop'),
  scan: invoke('lan:scan'),
  getState: invoke('lan:getState'),
  pair: invoke('lan:pair'),
  acceptPairing: invoke('lan:acceptPairing'),
  localEndpoint: invoke('lan:localEndpoint'),
  rejectPairing: invoke('lan:rejectPairing'),
  unpair: invoke('lan:unpair'),
  ping: invoke('lan:ping'),
  ring: invoke('lan:ring'),
  stopRing: invoke('lan:stopRing'),
  sendFiles: invoke('lan:sendFiles'),
  sendText: invoke('lan:sendText'),
  getLocalSpecs: invoke('lan:getLocalSpecs'),
  requestRemoteSpecs: invoke('lan:requestRemoteSpecs'),
  startClipboardSync: invoke('lan:startClipboardSync'),
  writeClipboard: invoke('lan:writeClipboard'),
  openDownloads: invoke('lan:openDownloads'),
  saveReport: invoke('lan:saveReport'),
  /* Barramento de módulos (estado autoritativo no processo principal). */
  getModules: invoke('lan:getModules'),
  setModules: invoke('lan:setModules'),
  getAutomations: invoke('lan:getAutomations'),
  setAutomations: invoke('lan:setAutomations'),
  getCommands: invoke('lan:getCommands'),
  setCommands: invoke('lan:setCommands'),
  mediaState: invoke('lan:mediaState'),
  /* Módulos opcionais da Fase 2 (processos, energia, lanterna, mixer, notificações). */
  moduleAction: invoke('lan:moduleAction'),
  localPowerInfo: invoke('lan:localPowerInfo'),
  sendRichAction: invoke('lan:sendRichAction'),
  /* Módulos avançados da Fase 3 (streaming e arquivos remotos). */
  streamControl: invoke('lan:streamControl'),
  desktopSources: invoke('lan:desktopSources'),
  selectCaptureSource: invoke('lan:selectCaptureSource'),
  onEvent: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('pad2ps:event', handler);
    return () => ipcRenderer.removeListener('pad2ps:event', handler);
  },
  /** Caminho absoluto do File escolhido (necessário para stream direto do disco). */
  getFilePath: (file) => {
    try {
      return webUtils.getPathForFile(file) || null;
    } catch {
      return null;
    }
  },
});
