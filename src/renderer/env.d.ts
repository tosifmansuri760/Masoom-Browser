import type { MasoomAPI } from '../preload/index';

declare global {
  interface Window {
    masoomAPI: MasoomAPI;
  }
}
