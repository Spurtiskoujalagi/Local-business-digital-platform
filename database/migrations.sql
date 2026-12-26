-- Safe Migration Script for Existing LocalBiz MySQL Databases
-- Note: backend/config/db.js also applies these migrations automatically and idempotently on startup.

USE localbiz_db;

ALTER TABLE users MODIFY COLUMN role ENUM('customer', 'owner', 'admin') NOT NULL DEFAULT 'customer';

-- Run schema.sql CREATE TABLE IF NOT EXISTS statements for all new module tables,
-- and inspect INFORMATION_SCHEMA before adding new columns to users and businesses.
