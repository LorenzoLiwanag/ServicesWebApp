import db, { withTransaction } from "../config/Database.js";
import { httpError } from "../utils/http.js";
import { applyPenalty, formatPeso, settleCancellation, settleCompletion, sumsToDeposit, toCentavos } from "../utils/money.js";
import { loadBooking, transition } from "./bookingModel.js";

export const normalizeReference = (value) => {
  const ref = String(value ?? "").replace(/\s+/g, "");
  if (!/^[A-Za-z0-9-]{4,64}$/.test(ref)) throw httpError(400, "Enter the GCash reference number.");
  return ref;
};

export const normalizeGcashNumber = (value) => {
  const number = String(value ?? "").replace(/[\s-]/g, "");
  if (!/^(09\d{9}|\+639\d{9})$/.test(number)) {
    throw httpError(400, "Enter a valid GCash mobile number, e.g. 09171234567.");
  }
  return number;
};

const money = (value) => (value === null || value === undefined ? null : Number(value));

// ── Client: deposit ──────────────────────────────────────────────────────────

export const submitDeposit = async ({ bookingId, clientId, reference, gcashNumber, proofPath, proofData = null }) =>
  withTransaction(async (conn) => {
    const row = await loadBooking(conn, bookingId, { lock: true });
    if (row.client_id !== clientId) throw httpError(403, "Not authorized");
    if (row.status !== "accepted" || row.deposit_amount === null) {
      throw httpError(400, "This booking isn't waiting for a deposit.");
    }
    if (row.deposit_status === "submitted" || row.deposit_status === "verified") {
      throw httpError(400, "Your payment is already being verified.");
    }
    if (row.deposit_overdue) throw httpError(400, "The deposit deadline has passed.");

    // Migration 014's unique index on live_deposit_reference is the guard: a
    // reference can back only one submitted or verified deposit (A4).
    try {
      await conn.execute(
        `INSERT INTO booking_payment
           (booking_request_id, kind, status, amount, gcash_reference, gcash_number, proof_path, proof_data, created_by)
         VALUES (?, 'deposit', 'submitted', ?, ?, ?, ?, ?, ?)`,
        [bookingId, row.deposit_amount, reference, gcashNumber, proofPath, proofData, clientId]
      );
    } catch (err) {
      if (err.code === "ER_DUP_ENTRY" && err.sqlMessage?.includes("uq_booking_payment_live_deposit_reference")) {
        throw httpError(400, "This GCash reference number was already used for another booking.");
      }
      throw err;
    }
  });

// The only query that reads proof_data: one row, for the proof stream. List
// queries must never select it. Access (an admin, or the client who paid) is in
// the WHERE, so a refused request returns no row and never reads the bytes.
export const getDepositProof = async (paymentId, { userId, isAdmin }) => {
  const [rows] = await db.execute(
    `SELECT bp.proof_path AS proofPath, bp.proof_data AS proofData
     FROM booking_payment bp JOIN booking_request br ON br.id = bp.booking_request_id
     WHERE bp.id = ? AND bp.kind = 'deposit' AND bp.proof_path IS NOT NULL
       AND (? = 1 OR br.client_id = ?)`,
    [paymentId, isAdmin ? 1 : 0, userId]
  );
  return rows[0] || null;
};

// ── Admin queues (§5.4–5.7, §7) ──────────────────────────────────────────────

const QUEUE_FROM = `
  FROM booking_request br
  JOIN provider_service ps ON ps.id = br.provider_service_id
  JOIN users c ON c.id = br.client_id
  JOIN provider_profile pp ON pp.provider_id = br.provider_id
`;

const QUEUE_COLUMNS = `
  br.id AS bookingId, br.status, br.scheduled_start AS scheduledStart,
  br.agreed_total AS agreedTotal, br.deposit_amount AS depositAmount, br.platform_fee AS platformFee,
  ps.title AS serviceTitle,
  br.client_id AS clientId, CONCAT(c.first_name, ' ', c.last_name) AS clientName, c.email AS clientEmail,
  br.provider_id AS providerId, pp.display_name AS providerName
`;

const mapQueueRow = (row) => ({
  ...row,
  agreedTotal: money(row.agreedTotal),
  depositAmount: money(row.depositAmount),
  platformFee: money(row.platformFee),
});

export const listDepositsToVerify = async () => {
  const [rows] = await db.execute(
    `SELECT ${QUEUE_COLUMNS}, bp.id AS paymentId, bp.amount, bp.gcash_reference AS gcashReference,
            bp.gcash_number AS gcashNumber, bp.created_at AS submittedAt, br.deposit_due_at AS depositDueAt
     ${QUEUE_FROM}
     JOIN booking_payment bp ON bp.booking_request_id = br.id
     WHERE bp.kind = 'deposit' AND bp.status = 'submitted'
     ORDER BY bp.created_at`
  );
  return rows.map((row) => ({ ...mapQueueRow(row), amount: money(row.amount) }));
};

const lockSubmittedDeposit = async (conn, paymentId) => {
  const [rows] = await conn.execute(
    `SELECT booking_request_id AS bookingId FROM booking_payment
     WHERE id = ? AND kind = 'deposit' AND status = 'submitted' FOR UPDATE`,
    [paymentId]
  );
  if (rows.length === 0) throw httpError(404, "This deposit is no longer waiting for review.");
  return rows[0].bookingId;
};

export const verifyDeposit = async (paymentId, adminId) =>
  withTransaction(async (conn) => {
    const bookingId = await lockSubmittedDeposit(conn, paymentId);
    await conn.execute(
      `UPDATE booking_payment SET status = 'verified', reviewed_by = ?, reviewed_at = NOW() WHERE id = ?`,
      [adminId, paymentId]
    );
    await transition(conn, bookingId, "accepted", "status = 'confirmed', confirmed_at = NOW()");
    return bookingId;
  });

export const rejectDeposit = async (paymentId, adminId, reason) =>
  withTransaction(async (conn) => {
    const bookingId = await lockSubmittedDeposit(conn, paymentId);
    await conn.execute(
      `UPDATE booking_payment SET status = 'rejected', note = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?`,
      [reason, adminId, paymentId]
    );
    return bookingId;
  });

const PAYOUT_DUE = "br.payout_due > 0 AND br.payout_sent_at IS NULL AND br.on_hold = FALSE";
const REFUND_DUE = "br.refund_due > 0 AND br.refund_sent_at IS NULL AND br.on_hold = FALSE";

export const listPayoutsDue = async () => {
  const [rows] = await db.execute(
    `SELECT ${QUEUE_COLUMNS}, br.payout_due AS payoutDue, br.cancelled_by AS cancelledBy,
            COALESCE(br.completed_at, br.cancelled_at) AS settledAt,
            pp.gcash_name AS gcashName, pp.gcash_number AS gcashNumber, pp.penalty_balance AS penaltyBalance
     ${QUEUE_FROM}
     WHERE ${PAYOUT_DUE}
     ORDER BY settledAt`
  );
  return rows.map((row) => {
    const { send, deducted } = applyPenalty(row.payoutDue, row.penaltyBalance);
    return {
      ...mapQueueRow(row),
      payoutDue: money(row.payoutDue),
      penaltyBalance: money(row.penaltyBalance),
      amountToSend: send,
      penaltyDeducted: deducted,
    };
  });
};

export const sendPayout = async (bookingId, adminId, reference) =>
  withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      `SELECT br.payout_due, br.provider_id, pp.gcash_number, pp.penalty_balance
       FROM booking_request br JOIN provider_profile pp ON pp.provider_id = br.provider_id
       WHERE br.id = ? AND ${PAYOUT_DUE} FOR UPDATE`,
      [bookingId]
    );
    if (rows.length === 0) throw httpError(404, "This payout isn't due or was already sent.");
    const row = rows[0];
    const { send, deducted } = applyPenalty(row.payout_due, row.penalty_balance);
    // Nothing to transfer when the penalty swallows the whole payout.
    const ref = send > 0 ? normalizeReference(reference) : null;

    await conn.execute(`UPDATE booking_request SET payout_sent_at = NOW() WHERE id = ?`, [bookingId]);
    if (deducted > 0) {
      await conn.execute(
        `UPDATE provider_profile SET penalty_balance = penalty_balance - ? WHERE provider_id = ?`,
        [deducted, row.provider_id]
      );
    }
    await conn.execute(
      `INSERT INTO booking_payment
         (booking_request_id, kind, status, amount, gcash_reference, gcash_number, note, created_by)
       VALUES (?, 'payout', 'sent', ?, ?, ?, ?, ?)`,
      [bookingId, send, ref, row.gcash_number,
       deducted > 0 ? `₱${deducted.toFixed(2)} cancellation penalty deducted` : null, adminId]
    );
    return { providerId: row.provider_id, amount: send, deducted };
  });

const VERIFIED_DEPOSIT_JOIN = `
  JOIN booking_payment dep ON dep.booking_request_id = br.id AND dep.kind = 'deposit' AND dep.status = 'verified'
`;

export const listRefundsDue = async () => {
  const [rows] = await db.execute(
    `SELECT ${QUEUE_COLUMNS}, br.refund_due AS refundDue, br.cancelled_by AS cancelledBy,
            COALESCE(br.cancelled_at, br.completed_at) AS settledAt, dep.gcash_number AS gcashNumber
     ${QUEUE_FROM} ${VERIFIED_DEPOSIT_JOIN}
     WHERE ${REFUND_DUE}
     ORDER BY settledAt`
  );
  return rows.map((row) => ({ ...mapQueueRow(row), refundDue: money(row.refundDue) }));
};

export const sendRefund = async (bookingId, adminId, reference) =>
  withTransaction(async (conn) => {
    const ref = normalizeReference(reference);
    const [rows] = await conn.execute(
      `SELECT br.refund_due, br.client_id, dep.gcash_number
       FROM booking_request br ${VERIFIED_DEPOSIT_JOIN}
       WHERE br.id = ? AND ${REFUND_DUE} FOR UPDATE`,
      [bookingId]
    );
    if (rows.length === 0) throw httpError(404, "This refund isn't due or was already sent.");
    const row = rows[0];
    await conn.execute(`UPDATE booking_request SET refund_sent_at = NOW() WHERE id = ?`, [bookingId]);
    await conn.execute(
      `INSERT INTO booking_payment
         (booking_request_id, kind, status, amount, gcash_reference, gcash_number, created_by)
       VALUES (?, 'refund', 'sent', ?, ?, ?, ?)`,
      [bookingId, row.refund_due, ref, row.gcash_number, adminId]
    );
    return { clientId: row.client_id, amount: Number(row.refund_due) };
  });

// ── Disputes (§7) ────────────────────────────────────────────────────────────

const OUTCOMES = {
  complete: (amounts) => ({ status: "completed", cancelledBy: null, ...settleCompletion(amounts) }),
  provider_no_show: (amounts) => ({
    status: "cancelled", cancelledBy: "provider", ...settleCancellation({ ...amounts, by: "provider", late: true }),
  }),
  customer_no_show: (amounts) => ({
    status: "cancelled", cancelledBy: "client", ...settleCancellation({ ...amounts, by: "client", late: true }),
  }),
};

export const listHolds = async () => {
  const [rows] = await db.execute(
    `SELECT ${QUEUE_COLUMNS}, br.hold_reason AS holdReason, br.held_at AS heldAt,
            IF(br.held_by = br.client_id, 'client', 'provider') AS heldByParty
     ${QUEUE_FROM}
     WHERE br.on_hold = TRUE
     ORDER BY br.held_at`
  );
  return rows.map((row) => {
    const amounts = { depositAmount: row.depositAmount, platformFee: row.platformFee };
    const outcomes = Object.fromEntries(
      Object.entries(OUTCOMES).map(([name, settle]) => [name, settle(amounts)])
    );
    return { ...mapQueueRow(row), outcomes };
  });
};

export const resolveHold = async (bookingId, adminId, { outcome, refundDue, payoutDue, platformEarned, note }) =>
  withTransaction(async (conn) => {
    const row = await loadBooking(conn, bookingId, { lock: true });
    if (!row.on_hold) throw httpError(400, "This booking is not on hold.");
    const amounts = { depositAmount: row.deposit_amount, platformFee: row.platform_fee };

    let result;
    if (OUTCOMES[outcome]) {
      result = OUTCOMES[outcome](amounts);
    } else if (outcome === "custom") {
      const cents = (v) => toCentavos(v) / 100;
      const custom = { refundDue: cents(refundDue), payoutDue: cents(payoutDue), platformEarned: cents(platformEarned) };
      if (!sumsToDeposit(custom, row.deposit_amount)) {
        throw httpError(400, `Refund, payout and platform amounts must add up to the ₱${Number(row.deposit_amount).toFixed(2)} deposit.`);
      }
      const status = custom.payoutDue > 0 ? "completed" : "cancelled";
      result = { status, cancelledBy: status === "cancelled" ? "admin" : null, penalty: 0, ...custom };
    } else {
      throw httpError(400, "Choose an outcome.");
    }

    const stampColumn = result.status === "completed" ? "completed_at" : "cancelled_at";
    await transition(conn, bookingId, row.status,
      `status = ?, ${stampColumn} = NOW(), cancelled_by = ?, refund_due = ?, payout_due = ?,
       platform_earned = ?, penalty_amount = ?, on_hold = FALSE, hold_resolution = ?`,
      [result.status, result.cancelledBy, result.refundDue, result.payoutDue, result.platformEarned,
       result.penalty > 0 ? result.penalty : null, `${outcome}: ${note}`]);
    if (result.penalty > 0) {
      await conn.execute(
        `UPDATE provider_profile SET penalty_balance = penalty_balance + ? WHERE provider_id = ?`,
        [result.penalty, row.provider_id]
      );
    }
    return { ...result, clientId: row.client_id, providerId: row.provider_id };
  });

// ── Penalties (A2, D16) ──────────────────────────────────────────────────────
// penalty_balance is what a provider owes; booking_request.penalty_amount records
// which bookings caused it. A payment record points at the oldest such booking.

const OLDEST_PENALTY_BOOKING = `
  SELECT br.id FROM booking_request br
  WHERE br.provider_id = pp.provider_id AND br.penalty_amount IS NOT NULL
  ORDER BY br.cancelled_at, br.id LIMIT 1`;

export const listPenaltiesOwed = async () => {
  const [rows] = await db.execute(
    `SELECT pp.provider_id AS providerId, pp.display_name AS providerName, u.email AS providerEmail,
            pp.penalty_balance AS penaltyBalance, (${OLDEST_PENALTY_BOOKING}) AS bookingId
     FROM provider_profile pp JOIN users u ON u.id = pp.provider_id
     WHERE pp.penalty_balance > 0
     ORDER BY pp.provider_id`
  );
  return rows.map((row) => ({ ...row, penaltyBalance: money(row.penaltyBalance) }));
};

// Default, not a confirmed decision: a partial payment is allowed (> 0, ≤ balance).
export const recordPenaltyPaid = async (providerId, adminId, { amount, reference }) => {
  const pesos = typeof amount === "number" || typeof amount === "string" ? Number(amount) : NaN;
  const cents = toCentavos(pesos);
  if (!Number.isFinite(pesos) || cents <= 0 || Math.abs(pesos * 100 - cents) > 1e-6) {
    throw httpError(400, "Enter the amount paid: more than ₱0, up to 2 decimal places.");
  }
  const ref = reference == null || String(reference).trim() === "" ? null : normalizeReference(reference);
  const paid = (cents / 100).toFixed(2);

  return withTransaction(async (conn) => {
    const [profiles] = await conn.execute(
      "SELECT penalty_balance FROM provider_profile WHERE provider_id = ? FOR UPDATE",
      [providerId]
    );
    if (profiles.length === 0) throw httpError(404, "Provider not found.");
    const owed = toCentavos(profiles[0].penalty_balance);
    if (owed === 0) throw httpError(400, "This provider has no unpaid penalty.");
    if (cents > owed) {
      throw httpError(400, `The amount is more than the ${formatPeso(profiles[0].penalty_balance)} owed.`);
    }

    const [bookings] = await conn.execute(
      `SELECT id FROM booking_request WHERE provider_id = ? AND penalty_amount IS NOT NULL
       ORDER BY cancelled_at, id LIMIT 1`,
      [providerId]
    );
    if (bookings.length === 0) {
      throw httpError(409, "This provider's penalty isn't linked to any booking, so it can't be recorded here. Report it to the team.");
    }

    const [result] = await conn.execute(
      "UPDATE provider_profile SET penalty_balance = penalty_balance - ? WHERE provider_id = ? AND penalty_balance >= ?",
      [paid, providerId, paid]
    );
    if (result.affectedRows !== 1) throw httpError(409, "The penalty balance just changed. Refresh and try again.");
    await conn.execute(
      `INSERT INTO booking_payment
         (booking_request_id, kind, status, amount, gcash_reference, created_by, reviewed_by, reviewed_at)
       VALUES (?, 'penalty', 'verified', ?, ?, ?, ?, NOW())`,
      [bookings[0].id, paid, ref, adminId, adminId]
    );
    return { bookingId: bookings[0].id, amount: Number(paid), remaining: (owed - cents) / 100 };
  });
};
