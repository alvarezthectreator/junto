import { WebSocketServer, WebSocket } from 'ws';
import jwt from 'jsonwebtoken';
import { query } from './db/connection.js';

let wss = null;
const clients = new Set();

export function initWebSocket(server, { path } = {}) {
  wss = new WebSocketServer({ server, ...(path ? { path } : {}) });

  wss.on('connection', (ws) => {
    console.log('🟢 Client connected. Total:', clients.size + 1);
    clients.add(ws);

    ws.on('message', (rawMessage) => {
      let data;
      try {
        data = JSON.parse(rawMessage.toString());
      } catch {
        return;
      }

      if (data.type !== 'authenticate' || typeof data.token !== 'string') {
        return;
      }

      void authenticateClient(ws, data.token).catch((error) => {
        console.warn('WebSocket authentication failed:', error.message);
        ws.close(4401, 'Authentication failed');
      });
    });

    ws.on('close', () => {
      clients.delete(ws);
      console.log('🔴 Client disconnected. Total:', clients.size);
    });

    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
      clients.delete(ws);
    });
  });

  return wss;
}

async function authenticateClient(ws, token) {
  const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your_jwt_secret_key_here');
  if (!decoded?.id) {
    throw new Error('Invalid token');
  }

  const userResult = await query('SELECT session_version FROM users WHERE id = ?', [decoded.id]);
  const user = userResult.rows[0];
  if (!user || Number(user.session_version || 0) !== Number(decoded.session_version || 0)) {
    throw new Error('Session is no longer valid');
  }

  if (decoded.jti) {
    const sessionResult = await query(
      `SELECT revoked_at, is_active FROM user_sessions WHERE token_id = ? AND user_id = ?`,
      [decoded.jti, decoded.id]
    );
    const session = sessionResult.rows[0];
    if (!session || session.revoked_at || Number(session.is_active || 0) === 0) {
      throw new Error('Session is no longer active');
    }
  }

  ws.userId = String(decoded.id);
  ws.send(JSON.stringify({ type: 'authenticated' }));
}

function broadcast(type, payload) {
  if (!wss) return;

  const message = JSON.stringify({
    type,
    payload,
    timestamp: new Date().toISOString(),
  });

  clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

function broadcastToUsers(type, payload, userIds = []) {
  if (!wss) return;
  const recipients = new Set(userIds.filter(Boolean).map(String));
  if (recipients.size === 0) return;

  const message = JSON.stringify({ type, payload, timestamp: new Date().toISOString() });
  clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN && recipients.has(client.userId)) {
      client.send(message);
    }
  });
}

export function broadcastEventUpdate(eventId) {
  broadcast('event_updated', { eventId });
  console.log(`📢 Broadcast: event_updated ${eventId} to ${clients.size} clients`);
}

export function broadcastEventCreated(eventId) {
  broadcast('event_created', { eventId });
  console.log(`📢 Broadcast: event_created ${eventId} to ${clients.size} clients`);
}

export function broadcastEventDeleted(eventId) {
  broadcast('event_deleted', { eventId });
  console.log(`📢 Broadcast: event_deleted ${eventId} to ${clients.size} clients`);
}

export function broadcastMessageCreated(message) {
  const messageRecord = message?.message;
  broadcastToUsers('message_created', message, [messageRecord?.sender_id, messageRecord?.receiver_id]);
}

export function broadcastConversationUpdated(conversation) {
  const { user_ids: userIds = [], ...payload } = conversation || {};
  broadcastToUsers('conversation_updated', payload, userIds);
}

export function broadcastSafetyEvent(event) {
  broadcast('safety_event');
}

export function broadcastModerationEvent(event) {
  broadcast('moderation_event');
}
