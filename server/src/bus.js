import { EventEmitter } from 'node:events';
// The simulator emits here; on Day 2 the WebSocket hub subscribes.
export const bus = new EventEmitter();
bus.setMaxListeners(50);