-- PostgreSQL 16 initialization script for Student Event System
-- Executed automatically on first container startup

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Separate schema for Hangfire.PostgreSql background job storage (no Redis required)
CREATE SCHEMA IF NOT EXISTS hangfire;
