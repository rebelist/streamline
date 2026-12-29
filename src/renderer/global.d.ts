import type { StreamlineApi } from '../shared/ipc';

declare global {
  interface Window {
    streamline: StreamlineApi;
  }
}
