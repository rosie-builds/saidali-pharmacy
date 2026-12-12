'use strict'
const { contextBridge, ipcRenderer } = require('electron')

const invoke = (channel, payload) => ipcRenderer.invoke(channel, payload)

contextBridge.exposeInMainWorld('saidali', {
  call: (method, payload) => invoke('api', { method, payload }),
  saveDialog: (options) => invoke('dialog:save', options),
  openDialog: (options) => invoke('dialog:open', options),
  print: () => invoke('app:print'),
  info: () => invoke('app:info')
})
