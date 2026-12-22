-- =====================================================================
-- MediCare HMS | 01_schema.sql
-- Custom schemas and ENUM types
-- Run order: 01 -> 02 -> 03 -> 04 -> 05 -> 06
-- =====================================================================

-- Internal schema for activity logs (not exposed to the app API)
create schema audit;

-- ENUM types used by the application tables (public schema)
create type public.user_role          as enum ('admin', 'doctor', 'patient');
create type public.gender_type        as enum ('Male', 'Female', 'Other');
create type public.appointment_status as enum ('Scheduled', 'Completed', 'Cancelled', 'No-Show');
create type public.payment_status     as enum ('Pending', 'Paid', 'Refunded', 'Cancelled');
create type public.payment_method     as enum ('Cash', 'Card', 'Bank Transfer', 'Online');
