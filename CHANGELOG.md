# Changelog

All notable changes to **Ghost** (`ghost-platform`) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.0.0] - 2026-12-04

### Added

- Admin control center (`/admin`) with D1-backed user policy management, session revocation, pinned/expiring board announcements, forum thread moderation, live platform kill switches, audit trails, and CSV exports.
- Vitest test suite (`tests/routes-and-validators.test.ts`) covering route redirects, password hashing, and input validation.
- Containerized build setup (`Dockerfile`) and contributor guide (`CONTRIBUTING.md`).

### Fixed

- Added `302` redirects for `/admin/moderation` (`/admin?tab=forums`) and `/moderation-log` (`/moderation/log`) to eliminate `404` responses on navigation links.
