# Footballiyan (فوتبالیار) — QA Tester Guide

A Persian-language, RTL, mobile-first web application for managing a youth football academy. This document is self-contained: a tester can test the application using only this file.

## 1. How to Start

1. Open the app preview (the "Show Preview" window in the build environment).
2. The app opens on the **Sign-in screen** (Persian title: فوتبالیار, subtitle: مدیریت مدرسهٔ فوتبال).
3. No pre-created test account exists. Tap **ساخت حساب** ("Create account") and register with any email and password (min. 6 characters). Confirmation email is disabled, so you are signed in immediately.
4. Each new account starts with **empty data**. The tester is expected to create their own sample data through the app (see Section 6).

Sign out via the **حساب** ("Account") tab → **خروج از حساب**.

## 2. App Structure

Five bottom tabs (Persian labels), plus stack screens pushed on top:

| Tab | Screen | Purpose |
|---|---|---|
| امروز | ManagerHome | Home dashboard |
| بازیکنان | Players | List of player records |
| برنامه | Schedule | Session schedule; opens session detail and attendance |
| گزارش‌ها | Reports | Reports |
| حساب | Account | Account info, sign out, link to published family reports |

Stack screens: `Attendance` (per-session attendance), `ApplicationDetail`, `SquadDetail`, `Seasons`, `NewSeason`, `Squads`, `NewSquad`, `Applications`, `NewApplication`, `AssignPlayer`, `PlayerDetail`, `SessionDetail`, `FamilyReports`, `NewSession`.

## 3. Feature Areas

### Player records
- **Players** tab lists players with name and enrollment status; empty state says "هنوز بازیکنی ثبت نشده است."
- **PlayerDetail** shows per player: training/attendance summary (recorded sessions, present-or-late count, completed trainings), coach evaluations (score out of 5, published vs internal, feedback), and finances (running balance in Toman with `fa-IR` formatting, transaction list with Persian dates and receipt indicator).

### Attendance
- From a session, the coach marks each player: **حاضر** (present), **تأخیر** (late), **غایب** (absent), **موجه** (excused). Marking present/late sets `training_completed = true`.
- Tapping an option inserts or updates the attendance row; busy state shows "..." on the tapped button; failures show an inline red Persian error.

### Coach session evaluation
- **SessionDetail** lists players with attendance for the session, lets the coach toggle "training completed", and enter an evaluation: score 1–5 (validated; invalid input shows a Persian error) plus constructive feedback, saved as published so it is visible on the player profile.

### Family / parent view
- **FamilyReports** (reached from the Account tab) lists published progress reports for the account, with report period shown in the Persian calendar and a **چاپ / ذخیره به‌صورت PDF** button (web only) that opens a print window with an RTL Persian report — the tester can save it as PDF via the browser print dialog.

## 4. Data Model (as referenced by the app code)

| Table | Used for | Key columns referenced in code |
|---|---|---|
| `players` | Player records | `id`, `display_name`, `enrollment_status`, `created_at` |
| `sessions` | Training sessions | `id`, `session_title`, `scheduled_start`, `season_id`, `squad_id`, `training_plan` |
| `attendance` | Per-player attendance | `id`, `session_id`, `player_id`, `season_id`, `squad_id`, `attendance_status` (`present`/`late`/`absent`/`excused`), `training_completed` |
| `player_evaluations` | Coach evaluations | `id`, `player_id`, `session_id`, `score` (1–5), `feedback`, `is_published`, `created_at` |
| `player_finances` | Financial records per player | `id`, `player_id`, `record_type` (payment vs charge, detected via text), `amount`, `description`, `recorded_at`, `receipt_path` |
| `player_reports` | Published progress reports | `id`, `player_id`, `report_period_start`, `report_period_end`, `report_content`, `is_published` |
| `guardian_links` | Parent ↔ player link | Created/updated/deleted only outside the app (by the operator) |

Storage: a private `player-reports` bucket for PDF reports (`application/pdf`).

## 5. Security Model

- Row Level Security is enabled; rows are private to their owner by default.
- Parents see only data reachable through `guardian_links`; evaluations are visible to guardians only when `is_published = true`.
- Creating, editing, or deleting `guardian_links` is blocked in-app (links are managed externally by the operator), so no user can self-claim to be another player's parent.

## 6. Known Issues / Limitations (verify these as a tester)

1. **Database currently empty.** At the time of writing, the connected Supabase project's `public` schema contains **no tables**. The tables above are expected to be provisioned via the platform's migration tooling; if screens show errors like "بارگذاری بازیکنان انجام نشد", the schema has not been applied to this database.
2. **NewSession screen missing.** Navigation registers a "New session" screen but its file is not in the project; creating a session from the Schedule tab may not work.
3. Role management is not active in the UI yet — the FamilyReports screen itself states this in Persian ("مدیریت نقش‌ها و پیوند حساب‌ها ... هنوز فعال نیست").
4. Family absence reporting (parent submitting a reason for missing a session) is not yet implemented.
5. PDF export works only on the web preview; the note in FamilyReports explains this in Persian.

## 7. Suggested Test Checklist

- [ ] Sign up with a new email; app shows tabs and empty-state messages on all tabs.
- [ ] Sign out and sign back in with the same credentials.
- [ ] Create sample data (season → squad → players → session) via the screens, if schema is present.
- [ ] Record attendance for a session using all four statuses; confirm the status text updates and persists after reload.
- [ ] In session detail, submit an evaluation with score 5 and feedback; verify it appears on the player profile as published.
- [ ] Enter an invalid score (e.g. 0 or 7) and confirm the Persian validation error appears.
- [ ] Add a financial record and verify the balance in Toman updates correctly.
- [ ] Open FamilyReports, verify only published reports are listed, and use the print/PDF button on web.
- [ ] Confirm all loading, empty, and error states display in Persian and are readable RTL.
