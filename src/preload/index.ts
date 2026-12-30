import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import {
  channelFor,
  DATA_CHANGED_CHANNEL,
  type IpcResponse,
  REQUEST_NAMES,
  type StreamlineApi,
  type StreamlineRequests,
  SYNC_PROGRESS_CHANNEL,
} from '../shared/ipc';
import type { SyncProgress } from '../shared/types';

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const forward = (_event: IpcRendererEvent, payload: T) => listener(payload);
  ipcRenderer.on(channel, forward);
  return () => ipcRenderer.removeListener(channel, forward);
}

// Only these named requests cross the bridge; the renderer never sees ipcRenderer itself.
const requests = Object.fromEntries(
  REQUEST_NAMES.map((name) => [
    name,
    async (...args: unknown[]) => {
      const response = (await ipcRenderer.invoke(channelFor(name), ...args)) as IpcResponse<unknown>;
      if (!response.ok) {
        throw new Error(response.error);
      }
      return response.data;
    },
  ]),
) as unknown as StreamlineRequests;

const api: StreamlineApi = {
  ...requests,
  onSyncProgress: (listener) => subscribe<SyncProgress>(SYNC_PROGRESS_CHANNEL, listener),
  onDataChanged: (listener) => subscribe<void>(DATA_CHANGED_CHANNEL, listener),
};

contextBridge.exposeInMainWorld('streamline', api);
