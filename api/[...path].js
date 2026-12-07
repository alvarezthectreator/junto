import app from '../backend/src/index.js';
import { createServer } from 'node:http';
import { initWebSocket } from '../backend/src/websocket.js';

const server = createServer(app);
initWebSocket(server, { path: '/api/ws' });

export default server;
