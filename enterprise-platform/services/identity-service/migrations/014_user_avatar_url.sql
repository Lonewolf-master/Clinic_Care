-- ClinicCare M9 — migration 014: add avatar_url to users table for profile image upload (FR-IDN-XX).
--
-- Adds avatar_url column to store Cloudinary image URLs for user profile pictures.
-- The column is nullable since not all users will have a profile image.
-- Migration 015 widens this column to 2048 characters to match the API contract.

ALTER TABLE users
    ADD COLUMN avatar_url VARCHAR(500);