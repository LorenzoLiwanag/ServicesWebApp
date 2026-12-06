import database, { withTransaction } from "../config/Database.js";

export const createPasswordResetToken = async ({ userId, tokenHash, expiresAt }) => {
  const [result] = await database.execute(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)`,
    [userId, tokenHash, expiresAt]
  );
  return result.insertId;
};

// Consumes the token and sets the new password in one transaction (A6). The
// conditional UPDATE is the single-use gate: under two concurrent resets the
// row lock lets only one see used_at IS NULL. Returns false if the token is
// unknown, already used or expired; then nothing else changes.
export const consumeResetTokenAndSetPassword = (tokenHash, passwordHash) =>
  withTransaction(async (conn) => {
    const [consumed] = await conn.execute(
      `UPDATE password_reset_tokens SET used_at = NOW()
       WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()`,
      [tokenHash]
    );
    if (consumed.affectedRows !== 1) return false;

    await conn.execute(
      `UPDATE users u JOIN password_reset_tokens t ON t.user_id = u.id
       SET u.password_hash = ?, u.password_changed_at = NOW()
       WHERE t.token_hash = ?`,
      [passwordHash, tokenHash]
    );
    return true;
  });
