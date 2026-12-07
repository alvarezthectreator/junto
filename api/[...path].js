import app from '../backend/src/index.js';
import { createServer } from 'node:http';
import { initWebSocket } from '../backend/src/websocket.js';

const server = createServer((req, res) => {
  const requestUrl = new URL(req.url || '/', 'http://vercel.local');
  const nestedApiPath = requestUrl.searchParams.get('__vercel_path_segments');

  if (nestedApiPath !== null) {
    requestUrl.searchParams.delete('__vercel_path_segments');
    req.url = `${requestUrl.pathname}${requestUrl.search}`;
  }

  app(req, res);
});
initWebSocket(server, { path: '/api/ws' });

export default server;
