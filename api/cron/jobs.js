import db from '../../backend/src/db/connection.js';
import { ensureDatabaseInitialized } from '../../backend/src/db/ensureInitialized.js';
import { deleteInactiveConversations } from '../../backend/src/api/controllers/messages.js';
import { processEventReminders } from '../../backend/src/services/eventReminderScheduler.js';
import { processEventFollowups } from '../../backend/src/services/followupScheduler.js';
import { processNotificationDeliveryQueue } from '../../backend/src/services/notificationDeliveryScheduler.js';
import { runFraudEnforcementSweep } from '../../backend/src/services/fraudEnforcementScheduler.js';
import { cleanupExpiredEvents } from '../../backend/src/utils/expiryCleanup.js';

export default async function handler(req, res) {
  const expectedAuthorization = `Bearer ${process.env.CRON_SECRET || ''}`;
  if (!process.env.CRON_SECRET || req.headers.authorization !== expectedAuthorization) {
    res.statusCode = 401;
    res.end('Unauthorized');
    return;
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, POST');
    res.end('Method not allowed');
    return;
  }

  try {
    await ensureDatabaseInitialized();
    global.db = db;
    await Promise.all([
      cleanupExpiredEvents(),
      deleteInactiveConversations(),
      processNotificationDeliveryQueue(),
      processEventReminders(db),
      processEventFollowups(db),
    ]);

    let fraudSummary = null;
    if (new Date().getUTCMinutes() % 15 === 0) {
      fraudSummary = await runFraudEnforcementSweep(db);
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ success: true, fraudSummary }));
  } catch (error) {
    console.error('Vercel cron job failed:', error);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Scheduled job execution failed.' }));
  }
}