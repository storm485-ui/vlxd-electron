import { contextBridge, ipcRenderer } from 'electron';

// Expose database API to renderer
contextBridge.exposeInMainWorld('electronAPI', {
  db: {
    select: (sql: string, params?: any[]) => ipcRenderer.invoke('db:select', sql, params),
    execute: (sql: string, params?: any[]) => ipcRenderer.invoke('db:execute', sql, params),
    exec: (sql: string) => ipcRenderer.invoke('db:exec', sql)
  }
});
