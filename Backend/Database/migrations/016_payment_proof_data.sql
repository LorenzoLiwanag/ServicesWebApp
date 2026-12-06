-- Migration 016 (HOST3): deposit proof images live in the database, so they
-- survive on a host with no persistent disk. proof_path keeps the stored file
-- name (it gives the extension, hence the content type). Up to 5 MB per proof.
-- Backups now contain proofs: treat them as sensitive.
ALTER TABLE booking_payment ADD COLUMN proof_data MEDIUMBLOB NULL;
