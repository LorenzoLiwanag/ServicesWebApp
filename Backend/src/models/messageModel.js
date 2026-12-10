import db from "../config/Database.js";

export const findOrCreateConversation = async (clientId, providerId, providerServiceId) => {
  const [existing] = await db.execute(
    `SELECT id FROM conversation
     WHERE client_id = ? AND provider_id = ? AND (provider_service_id <=> ?)
     LIMIT 1`,
    [clientId, providerId, providerServiceId ?? null]
  );

  if (existing.length > 0) return existing[0].id;

  const [result] = await db.execute(
    `INSERT INTO conversation (client_id, provider_id, provider_service_id)
     VALUES (?, ?, ?)`,
    [clientId, providerId, providerServiceId ?? null]
  );
  return result.insertId;
};

export const insertMessage = async (conversationId, senderId, body) => {
  const [result] = await db.execute(
    `INSERT INTO message (conversation_id, sender_id, body) VALUES (?, ?, ?)`,
    [conversationId, senderId, body]
  );
  return result.insertId;
};

// One column of the conversation's latest message. A select-list subquery,
// because TiDB rejects subqueries inside ON (HOST-1 T4); id breaks ties (T5).
const lastMessage = (column) => `(
         SELECT m.${column} FROM message m WHERE m.conversation_id = c.id
         ORDER BY m.created_at DESC, m.id DESC LIMIT 1)`;

export const getConversationsForUser = async (userId) => {
  const [rows] = await db.execute(
    `SELECT
       c.id                                                          AS conversationId,
       c.client_id                                                   AS clientId,
       c.provider_id                                                 AS providerId,
       c.provider_service_id                                         AS providerServiceId,
       c.updated_at                                                  AS updatedAt,
       ps.title                                                      AS serviceTitle,
       IF(c.client_id = ?, c.provider_id, c.client_id)              AS otherUserId,
       CONCAT(ou.first_name, ' ', ou.last_name)                     AS otherUserName,
       ${lastMessage("body")}                                        AS lastMessage,
       ${lastMessage("created_at")}                                  AS lastMessageAt,
       ${lastMessage("sender_id")}                                   AS lastSenderId,
       (SELECT COUNT(*) FROM message
        WHERE conversation_id = c.id
          AND sender_id != ?
          AND is_read = FALSE)                                        AS unreadCount
     FROM conversation c
     JOIN users ou ON ou.id = IF(c.client_id = ?, c.provider_id, c.client_id)
     LEFT JOIN provider_service ps ON ps.id = c.provider_service_id
     WHERE c.client_id = ? OR c.provider_id = ?
     ORDER BY COALESCE(lastMessageAt, c.created_at) DESC`,
    [userId, userId, userId, userId, userId]
  );
  return rows;
};

export const getConversationById = async (conversationId) => {
  const [rows] = await db.execute(
    `SELECT
       c.id                AS id,
       c.client_id         AS clientId,
       c.provider_id       AS providerId,
       c.provider_service_id AS providerServiceId,
       ps.title            AS serviceTitle,
       CONCAT(cu.first_name, ' ', cu.last_name) AS clientName,
       CONCAT(pu.first_name, ' ', pu.last_name) AS providerName
     FROM conversation c
     JOIN users cu ON cu.id = c.client_id
     JOIN users pu ON pu.id = c.provider_id
     LEFT JOIN provider_service ps ON ps.id = c.provider_service_id
     WHERE c.id = ?`,
    [conversationId]
  );
  return rows[0] ?? null;
};

export const getMessagesForConversation = async (conversationId) => {
  const [rows] = await db.execute(
    `SELECT
       m.id           AS messageId,
       m.sender_id    AS senderId,
       m.body,
       m.is_read      AS isRead,
       m.created_at   AS createdAt,
       CONCAT(u.first_name, ' ', u.last_name) AS senderName
     FROM message m
     JOIN users u ON u.id = m.sender_id
     WHERE m.conversation_id = ?
     ORDER BY m.created_at ASC`,
    [conversationId]
  );
  return rows.map((r) => ({ ...r, isRead: Boolean(r.isRead) }));
};

export const markConversationRead = async (conversationId, userId) => {
  await db.execute(
    `UPDATE message SET is_read = TRUE
     WHERE conversation_id = ? AND sender_id != ? AND is_read = FALSE`,
    [conversationId, userId]
  );
};

export const touchConversation = async (conversationId) => {
  await db.execute(
    `UPDATE conversation SET updated_at = NOW() WHERE id = ?`,
    [conversationId]
  );
};

// Admin message log.
export const countMessages = async () => {
  const [[{ total }]] = await db.execute(`SELECT COUNT(*) AS total FROM message`);
  return total;
};

// One page of the admin message log, newest first.
// NOTE: LIMIT/OFFSET are inlined (not bound) because mysql2's db.execute (prepared statements) rejects
// placeholders in LIMIT/OFFSET on many MySQL versions, which previously caused a 500. Inlining is safe only
// for integers, so this function checks them itself rather than trusting its caller.
export const getMessageLogPage = async (limit, offset) => {
  // Safe integers only: a huge one would be inlined as e.g. 2.5e+21 (a SQL syntax error).
  if (!Number.isSafeInteger(limit) || !Number.isSafeInteger(offset) || limit < 1 || offset < 0) {
    throw new Error("getMessageLogPage: limit must be a positive integer and offset a non-negative integer");
  }
  const [rows] = await db.execute(`
    SELECT
      m.id                                                                        AS messageId,
      c.id                                                                        AS conversationId,
      m.sender_id                                                                 AS senderId,
      CONCAT(sender.first_name, ' ', sender.last_name)                           AS senderName,
      sender.email                                                                AS senderEmail,
      IF(m.sender_id = c.client_id, c.provider_id, c.client_id)                 AS receiverId,
      CONCAT(receiver.first_name, ' ', receiver.last_name)                       AS receiverName,
      receiver.email                                                              AS receiverEmail,
      c.provider_service_id                                                       AS providerServiceId,
      ps.title                                                                    AS serviceTitle,
      m.body                                                                      AS messageBody,
      m.created_at                                                                AS sentAt
    FROM message m
    JOIN conversation c ON c.id = m.conversation_id
    JOIN users sender ON sender.id = m.sender_id
    JOIN users receiver ON receiver.id = IF(m.sender_id = c.client_id, c.provider_id, c.client_id)
    LEFT JOIN provider_service ps ON ps.id = c.provider_service_id
    ORDER BY m.created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `);
  return rows;
};
