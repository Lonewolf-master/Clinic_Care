-- ClinicCare M9 — migration 014: add avatar_url to users table for profile image upload (FR-IDN-XX).
--
-- Adds avatar_url column to store Cloudinary image URLs for user profile pictures.
-- The column is nullable since not all users will have a profile image.

ALTER TABLE users
    ADD COLUMN avatar_url VARCHAR(500);