import db from "../config/Database.js";

export const getBrowseServices = async () => {
  const query = `
    SELECT
      ps.id AS providerServiceId,
      ps.title,
      ps.description,
      ps.pricing_type AS pricingType,
      ps.price_amount AS priceAmount,
      ps.currency,
      ps.service_location_type AS serviceLocationType,
      sc.id AS categoryId,
      sc.name AS categoryName,
      pp.provider_id AS providerId,
      pp.display_name AS providerName,
      pp.average_rating AS averageRating,
      pp.total_reviews AS totalReviews,
      pp.is_provider_active AS isProviderActive
    FROM provider_service ps
    JOIN users u ON ps.provider_id = u.id
    JOIN provider_profile pp ON ps.provider_id = pp.provider_id
    LEFT JOIN service_category sc ON ps.category_id = sc.id
    WHERE
      ps.approval_status = 'approved'
      AND ps.is_visible = TRUE
      AND ps.is_deleted = FALSE
      AND pp.is_provider_active = TRUE
      AND u.is_active = TRUE
      AND (sc.is_active = TRUE OR ps.category_id IS NULL)
  `;

  const [rows] = await db.execute(query);

  return rows.map((row) => ({
    ...row,
    priceAmount: row.priceAmount !== null ? Number(row.priceAmount) : null,
    isProviderActive: Boolean(row.isProviderActive),
    averageRating: row.averageRating !== null ? Number(row.averageRating) : 0,
  }));
};

export const getServiceCategories = async () => {
  const query = `
    SELECT id AS categoryId, name
    FROM service_category
    WHERE is_active = TRUE
    ORDER BY sort_order ASC, name ASC
  `;
  const [rows] = await db.execute(query);
  return rows;
};

export const getServiceById = async (serviceId) => {
  const query = `
    SELECT
      ps.id AS providerServiceId,
      ps.title,
      ps.description,
      ps.pricing_type AS pricingType,
      ps.price_amount AS priceAmount,
      ps.currency,
      ps.service_location_type AS serviceLocationType,
      sc.id AS categoryId,
      sc.name AS categoryName,
      pp.provider_id AS providerId,
      pp.display_name AS providerName,
      pp.bio AS providerBio,
      pp.average_rating AS averageRating,
      pp.total_reviews AS totalReviews,
      pp.is_provider_active AS isProviderActive
    FROM provider_service ps
    JOIN users u ON ps.provider_id = u.id
    JOIN provider_profile pp ON ps.provider_id = pp.provider_id
    LEFT JOIN service_category sc ON ps.category_id = sc.id
    WHERE ps.id = ?
      AND ps.approval_status = 'approved'
      AND ps.is_visible = TRUE
      AND ps.is_deleted = FALSE
      AND pp.is_provider_active = TRUE
      AND u.is_active = TRUE
  `;

  const [rows] = await db.execute(query, [serviceId]);

  if (rows.length === 0) return null;

  const row = rows[0];
  return {
    ...row,
    priceAmount: row.priceAmount !== null ? Number(row.priceAmount) : null,
    isProviderActive: Boolean(row.isProviderActive),
    averageRating: row.averageRating !== null ? Number(row.averageRating) : 0,
  };
};

// Admin review queue: pending, not deleted, oldest update first. priceAmount is returned as stored.
export const findPendingServicesForAdmin = async () => {
  const [rows] = await db.execute(`
    SELECT
      ps.id AS serviceId,
      ps.title,
      ps.description,
      ps.pricing_type AS pricingType,
      ps.price_amount AS priceAmount,
      ps.currency,
      ps.service_location_type AS serviceLocationType,
      ps.approval_status AS approvalStatus,
      ps.created_at AS createdAt,
      ps.updated_at AS updatedAt,
      u.id AS providerId,
      u.first_name AS providerFirstName,
      u.last_name AS providerLastName,
      u.email AS providerEmail,
      sc.name AS categoryName
    FROM provider_service ps
    JOIN users u ON ps.provider_id = u.id
    LEFT JOIN service_category sc ON ps.category_id = sc.id
    WHERE ps.approval_status = 'pending' AND ps.is_deleted = FALSE
    ORDER BY ps.updated_at ASC
  `);
  return rows;
};

// Admin approve/reject: a service that is not deleted, or undefined.
export const findServiceForApproval = async (serviceId) => {
  const [rows] = await db.execute(
    `SELECT id, provider_id, title, approval_status FROM provider_service WHERE id = ? AND is_deleted = FALSE`,
    [serviceId]
  );
  return rows[0];
};

export const approveServiceById = async (serviceId, adminId) => {
  const [result] = await db.execute(
    `UPDATE provider_service
     SET approval_status = 'approved', approved_at = NOW(), approved_by = ?
     WHERE id = ?`,
    [adminId, serviceId]
  );
  return result;
};

export const rejectServiceById = async (serviceId, adminId, reason) => {
  const [result] = await db.execute(
    `UPDATE provider_service
     SET approval_status = 'rejected', approved_by = ?, rejection_reason = ?
     WHERE id = ?`,
    [adminId, reason ?? null, serviceId]
  );
  return result;
};

// Starting a conversation: the service with the flags that decide whether it can be messaged, or undefined.
export const findServiceForConversation = async (serviceId) => {
  const [rows] = await db.execute(
    `SELECT id, provider_id, title, approval_status, is_visible, is_deleted
     FROM provider_service WHERE id = ?`,
    [serviceId]
  );
  return rows[0];
};
