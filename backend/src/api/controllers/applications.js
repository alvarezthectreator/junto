import { query } from '../../db/connection.js';
import { v4 as uuidv4 } from 'uuid';
import { createNotification } from '../../services/notificationService.js';

const CANCELLATION_WINDOW_PERCENT = 20;
const CANCELLATION_PENALTY_PERCENT = 5;
const CANCELLATION_REASON_LABELS = {
  something_came_up: 'Something came up',
  finances: 'Finances',
  location_far: 'Location is too far',
  sick: 'Feeling unwell',
  other: 'Other',
};

async function getOrCreateConversation(userId, otherUserId) {
  const existing = await query(
    `SELECT id FROM conversations
     WHERE (user1_id = ? AND user2_id = ?)
        OR (user1_id = ? AND user2_id = ?)`,
    [userId, otherUserId, otherUserId, userId]
  );

  if (existing.rows && existing.rows.length > 0) {
    return existing.rows[0].id;
  }

  const conversationId = uuidv4();
  await query(
    `INSERT INTO conversations (id, user1_id, user2_id, created_at, updated_at)
     VALUES (?, ?, ?, datetime('now'), datetime('now'))`,
    [conversationId, userId, otherUserId]
  );

  return conversationId;
}

function getEventDateTime(dateStr, timeStr) {
  if (!dateStr) return null;

  const normalizedDate = String(dateStr).includes('T') ? String(dateStr).split('T')[0] : String(dateStr);
  const [year, month, day] = normalizedDate.split('-').map(Number);
  if (!year || !month || !day) return null;

  let hours = 18;
  let minutes = 0;
  const timeMatch = String(timeStr || '18:00').match(/(\d+):(\d+)\s*(AM|PM)?/i);
  if (timeMatch) {
    hours = parseInt(timeMatch[1], 10);
    minutes = parseInt(timeMatch[2], 10);
    if (timeMatch[3]?.toUpperCase() === 'PM' && hours < 12) hours += 12;
    if (timeMatch[3]?.toUpperCase() === 'AM' && hours === 12) hours = 0;
  }

  return new Date(year, month - 1, day, hours, minutes);
}

function normalizeCancellationReason(reason) {
  if (!reason) return 'other';
  const normalized = String(reason).trim().toLowerCase().replace(/\s+/g, '_');
  return Object.prototype.hasOwnProperty.call(CANCELLATION_REASON_LABELS, normalized) ? normalized : 'other';
}

export async function applyToEvent(req, res) {
  try {
    const { event_id, user_id, message } = req.body;

    if (!event_id || !user_id) {
      return res.status(400).json({ error: 'Event ID and User ID required' });
    }

    // Check if already applied
    const existingApp = await query(
      'SELECT id FROM event_applications WHERE event_id = ? AND user_id = ?',
      [event_id, user_id]
    );

    if (existingApp.rows && existingApp.rows.length > 0) {
      return res.status(400).json({ error: 'Already applied to this event' });
    }

    // Check event capacity
    const eventRes = await query(
      'SELECT max_guests FROM events WHERE id = ?',
      [event_id]
    );

    if (!eventRes.rows || eventRes.rows.length === 0) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const event = eventRes.rows[0];
    const maxGuests = event.max_guests || 999;

    // Count accepted applications (excluding declined/waitlisted)
    const countRes = await query(
      `SELECT COUNT(*) as count FROM event_applications 
       WHERE event_id = ? AND status IN ('pending', 'accepted')`,
      [event_id]
    );

    const currentApplications = countRes.rows && countRes.rows[0]?.count || 0;
    const isAtCapacity = currentApplications >= maxGuests;
    const applicationStatus = isAtCapacity ? 'waitlisted' : 'pending';

    const applicationId = uuidv4();
    const result = await query(
      `INSERT INTO event_applications (
         id, event_id, user_id, personal_note, status, accepted_at,
         cancellation_request_status, cancellation_penalty_percent,
         created_at, updated_at
       )
       VALUES (?, ?, ?, ?, ?, NULL, 'none', 0, datetime('now'), datetime('now'))`,
      [applicationId, event_id, user_id, message || null, applicationStatus]
    );

    // Get the inserted record
    const appRes = await query(
      'SELECT * FROM event_applications WHERE id = ?',
      [applicationId]
    );

    // Get event and user info for notification
    const userRes = await query('SELECT display_name FROM users WHERE id = ?', [user_id]);

    if (userRes.rows && userRes.rows.length > 0) {
      const user = userRes.rows[0];
      const eventInfo = await query('SELECT title, host_id FROM events WHERE id = ?', [event_id]);

      if (eventInfo.rows && eventInfo.rows.length > 0) {
        const eventData = eventInfo.rows[0];

        // Notify host
        const notificationText = isAtCapacity 
          ? `${user.display_name} joined the waitlist for "${eventData.title}"`
          : `${user.display_name} applied to "${eventData.title}"`;

        await createNotification({
          userId: eventData.host_id,
          notificationType: 'new_application',
          title: 'New Event Application',
          body: notificationText,
          relatedUserId: user_id,
          relatedEventId: event_id,
          payload: {
            eventId: event_id,
            userId: user_id,
            title: 'New Event Application',
            body: notificationText,
            url: `/events/${event_id}/applications`,
          },
          url: `/events/${event_id}/applications`,
        });

        // Mirror the application note into the messages inbox so the host and applicant
        // see it in the same direct-message thread as regular chat messages.
        try {
          const conversationId = await getOrCreateConversation(user_id, eventData.host_id);
          const messageId = uuidv4();
          const applicationMessage = message || (isAtCapacity ? `Interested in ${eventData.title} (waitlist)` : `Interested in ${eventData.title}`);

          await query(
            `INSERT INTO messages (
               id, conversation_id, sender_id, receiver_id, content, message_type, media_url,
               is_read, read_at, created_at
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, datetime('now'))`,
            [messageId, conversationId, user_id, eventData.host_id, applicationMessage, 'text', null]
          );

          await query(
            `UPDATE conversations
             SET last_message_id = ?, last_message_at = datetime('now'), updated_at = datetime('now')
             WHERE id = ?`,
            [messageId, conversationId]
          );
        } catch (messageError) {
          console.warn('Unable to mirror event application into messages:', messageError.message);
        }
      }
    }

    const responseMessage = isAtCapacity 
      ? '✅ Added to waitlist (event is full)' 
      : '✅ Application submitted';

    res.status(201).json({
      application: appRes.rows && appRes.rows[0],
      message: responseMessage,
      isWaitlisted: isAtCapacity,
      remainingCapacity: Math.max(0, maxGuests - currentApplications)
    });
  } catch (error) {
    console.error('Apply error:', error);
    res.status(500).json({ error: error.message });
  }
}

export async function getUserApplications(req, res) {
  try {
    const { userId } = req.params;
    const { status, limit = 20 } = req.query;

    let sql = `SELECT ea.*, e.title, e.event_date, e.location_city, e.billing_tier, e.host_id
               FROM event_applications ea
               LEFT JOIN events e ON ea.event_id = e.id
               WHERE ea.user_id = ?`;
    const params = [userId];

    if (status) {
      sql += ` AND ea.status = ?`;
      params.push(status);
    }

    sql += ` ORDER BY ea.created_at DESC LIMIT ?`;
    params.push(limit);

    const result = await query(sql, params);
    res.json({ applications: result.rows || [] });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function getEventApplications(req, res) {
  try {
    const { eventId } = req.params;
    const { status } = req.query;

    let sql = `SELECT ea.*, u.display_name, u.profile_id, u.bio, up.avatar_image, up.profile_photos
               FROM event_applications ea
               LEFT JOIN users u ON ea.user_id = u.id
               LEFT JOIN user_profiles up ON u.id = up.user_id
               WHERE ea.event_id = ?`;
    const params = [eventId];

    if (status) {
      sql += ` AND ea.status = ?`;
      params.push(status);
    }

    sql += ` ORDER BY ea.created_at DESC`;

    const result = await query(sql, params);
    res.json({ applications: result.rows || [] });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function updateApplicationStatus(req, res) {
  try {
    const { applicationId } = req.params;
    const { status } = req.body;

    if (!status || !['pending', 'accepted', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    await query(
      `UPDATE event_applications
       SET status = ?,
           accepted_at = CASE WHEN ? = 'accepted' THEN datetime('now') ELSE accepted_at END,
           cancellation_request_status = CASE WHEN ? = 'accepted' THEN 'none' ELSE cancellation_request_status END,
           cancellation_reason_category = CASE WHEN ? = 'accepted' THEN NULL ELSE cancellation_reason_category END,
           cancellation_reason_note = CASE WHEN ? = 'accepted' THEN NULL ELSE cancellation_reason_note END,
           cancellation_requested_at = CASE WHEN ? = 'accepted' THEN NULL ELSE cancellation_requested_at END,
           cancellation_penalty_percent = CASE WHEN ? = 'accepted' THEN 0 ELSE cancellation_penalty_percent END,
           updated_at = datetime('now')
       WHERE id = ?`,
      [status, status, status, status, status, status, status, applicationId]
    );

    // Get the updated application
    const appRes = await query('SELECT * FROM event_applications WHERE id = ?', [applicationId]);
    
    if (!appRes.rows || appRes.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found' });
    }

    const app = appRes.rows[0];

    // Get user and event info for notification
    const userRes = await query('SELECT display_name FROM users WHERE id = ?', [app.user_id]);
    const eventRes = await query('SELECT title, host_id FROM events WHERE id = ?', [app.event_id]);

    if (status === 'accepted' && userRes.rows && eventRes.rows && userRes.rows.length > 0 && eventRes.rows.length > 0) {
      const event = eventRes.rows[0];
      
      // Notify applicant
      await createNotification({
        userId: app.user_id,
        notificationType: 'event_accepted',
        title: 'Application Accepted',
        body: `You've been accepted to "${event.title}"!`,
        relatedEventId: app.event_id,
        relatedUserId: event.host_id,
        payload: {
          eventId: app.event_id,
          title: 'Application Accepted',
          body: `You've been accepted to "${event.title}"!`,
          url: `/events/${app.event_id}`,
        },
        url: `/events/${app.event_id}`,
      });
    }

    res.json({ application: app, message: `✅ Application ${status}` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function requestCancellation(req, res) {
  try {
    const { applicationId } = req.params;
    const authenticatedUserId = req.user?.id;
    const {
      reason_category,
      reason_note,
      user_id,
    } = req.body || {};

    const requesterId = authenticatedUserId || user_id;
    if (!requesterId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const applicationRes = await query(
      `SELECT ea.*, e.title, e.event_date, e.event_time, e.host_id, e.created_at as event_created_at, u.display_name as host_name
       FROM event_applications ea
       LEFT JOIN events e ON ea.event_id = e.id
       LEFT JOIN users u ON e.host_id = u.id
       WHERE ea.id = ?`,
      [applicationId]
    );

    if (!applicationRes.rows || applicationRes.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found' });
    }

    const application = applicationRes.rows[0];
    if (String(application.user_id) !== String(requesterId)) {
      return res.status(403).json({ error: 'You can only request cancellation for your own application' });
    }

    if (application.status !== 'accepted') {
      return res.status(400).json({ error: 'Cancellation requests are only available after acceptance' });
    }

    const eventDateTime = getEventDateTime(application.event_date, application.event_time);
    if (!eventDateTime) {
      return res.status(400).json({ error: 'Event time is invalid' });
    }

    const acceptedAtSource = application.accepted_at || application.updated_at || application.created_at || application.event_created_at;
    const acceptedAt = new Date(acceptedAtSource);
    const safeAcceptedAt = Number.isNaN(acceptedAt.getTime()) ? new Date() : acceptedAt;
    const leadTimeMs = Math.max(eventDateTime.getTime() - safeAcceptedAt.getTime(), 0);
    const penaltyWindowMs = leadTimeMs * (CANCELLATION_WINDOW_PERCENT / 100);
    const now = Date.now();
    const isPenalized = leadTimeMs > 0 ? now >= eventDateTime.getTime() - penaltyWindowMs : true;
    const penaltyPercent = isPenalized ? CANCELLATION_PENALTY_PERCENT : 0;
    const normalizedReasonCategory = normalizeCancellationReason(reason_category);
    const reasonLabel = CANCELLATION_REASON_LABELS[normalizedReasonCategory] || CANCELLATION_REASON_LABELS.other;
    const cancellationMessage = {
      __cancellation_request__: true,
      title: application.title,
      reasonCategory: normalizedReasonCategory,
      reasonLabel,
      note: String(reason_note || '').trim(),
      senderName: application.display_name || 'Guest',
      recipientName: application.host_name || 'Host',
      createdAt: new Date().toISOString(),
      penaltyPercent,
      cancellationWindowPercent: CANCELLATION_WINDOW_PERCENT,
    };

    await query(
      `UPDATE event_applications
       SET cancellation_request_status = ?,
           cancellation_reason_category = ?,
           cancellation_reason_note = ?,
           cancellation_requested_at = datetime('now'),
           cancellation_penalty_percent = ?,
           updated_at = datetime('now')
       WHERE id = ?`,
      ['sent', normalizedReasonCategory, String(reason_note || '').trim() || null, penaltyPercent, applicationId]
    );

    let messageId = null;
    try {
      const conversationId = await getOrCreateConversation(application.user_id, application.host_id);
      messageId = uuidv4();
      await query(
        `INSERT INTO messages (
           id, conversation_id, sender_id, receiver_id, content, message_type, media_url,
           is_read, read_at, created_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, datetime('now'))`,
        [
          messageId,
          conversationId,
          application.user_id,
          application.host_id,
          JSON.stringify(cancellationMessage),
          'cancellation_request',
          null,
        ]
      );

      await query(
        `UPDATE conversations
         SET last_message_id = ?, last_message_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ?`,
        [messageId, conversationId]
      );
    } catch (messageError) {
      console.warn('Unable to mirror cancellation request into messages:', messageError.message);
    }

    if (penaltyPercent > 0) {
      try {
        const userResult = await query(
          'SELECT id, reliability_score FROM users WHERE id = ?',
          [application.user_id]
        );

        if (userResult.rows && userResult.rows.length > 0) {
          const previousScore = Number(userResult.rows[0].reliability_score ?? 100);
          const newScore = Math.max(0, Number((previousScore * (1 - penaltyPercent / 100)).toFixed(2)));

          await query(
            'UPDATE users SET reliability_score = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
            [newScore, application.user_id]
          );

          await query(
            `INSERT INTO reliability_penalty_log (
              id, user_id, event_id, penalty_percent, previous_score, new_score, reason, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
            [
              uuidv4(),
              application.user_id,
              application.event_id,
              penaltyPercent,
              previousScore,
              newScore,
              `Late cancellation request inside ${CANCELLATION_WINDOW_PERCENT}% window`,
            ]
          );
        }
      } catch (penaltyError) {
        console.warn('Unable to apply cancellation penalty:', penaltyError.message);
      }
    }

    await createNotification({
      userId: application.host_id,
      notificationType: 'cancellation_request',
      title: 'Cancellation request received',
      body: `${application.display_name || 'A guest'} requested to cancel "${application.title}".`,
      relatedUserId: application.user_id,
      relatedEventId: application.event_id,
      payload: {
        applicationId,
        eventId: application.event_id,
        messageId,
        reasonCategory: normalizedReasonCategory,
        reasonLabel,
        note: String(reason_note || '').trim(),
        penaltyPercent,
        url: `/events/${application.event_id}/applications`,
      },
      url: `/events/${application.event_id}/applications`,
    });

    const responseApplication = {
      ...application,
      cancellation_request_status: 'sent',
      cancellation_reason_category: normalizedReasonCategory,
      cancellation_reason_note: String(reason_note || '').trim() || null,
      cancellation_requested_at: new Date().toISOString(),
      cancellation_penalty_percent: penaltyPercent,
    };

    return res.json({
      success: true,
      application: responseApplication,
      message: isPenalized
        ? `Cancellation request sent and reliability score reduced by ${penaltyPercent}%`
        : 'Cancellation request sent',
    });
  } catch (error) {
    console.error('Cancellation request error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export async function withdrawApplication(req, res) {
  try {
    const { applicationId } = req.params;

    // Check if application exists first
    const checkRes = await query(
      'SELECT id FROM event_applications WHERE id = ?',
      [applicationId]
    );

    if (!checkRes.rows || checkRes.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found' });
    }

    await query(
      'DELETE FROM event_applications WHERE id = ?',
      [applicationId]
    );

    res.json({ success: true, message: '✅ Application withdrawn' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function getEventCapacityInfo(req, res) {
  try {
    const { eventId } = req.params;

    // Get event capacity
    const eventRes = await query(
      'SELECT max_guests FROM events WHERE id = ?',
      [eventId]
    );

    if (!eventRes.rows || eventRes.rows.length === 0) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const event = eventRes.rows[0];
    const maxGuests = event.max_guests || 999;

    // Count applications by status
    const countRes = await query(
      `SELECT 
        COUNT(CASE WHEN status = 'accepted' THEN 1 END) as accepted,
        COUNT(CASE WHEN status IN ('pending', 'accepted') THEN 1 END) as total,
        COUNT(CASE WHEN status = 'waitlisted' THEN 1 END) as waitlisted
       FROM event_applications 
       WHERE event_id = ?`,
      [eventId]
    );

    const counts = countRes.rows && countRes.rows[0] || { accepted: 0, total: 0, waitlisted: 0 };
    const atCapacity = counts.total >= maxGuests;
    const remainingSpots = Math.max(0, maxGuests - counts.total);

    res.json({
      maxCapacity: maxGuests,
      acceptedApplications: counts.accepted,
      totalApplications: counts.total,
      waitlistedApplications: counts.waitlisted,
      atCapacity,
      remainingSpots,
      capacityPercentage: (counts.total / maxGuests) * 100
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
