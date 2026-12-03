# Project memory

## Product intent & audience

- **فوتبالیار (FootballYar):** a Persian (RTL) football school management web app built with Bolt + Supabase (auth, DB, private PDF file storage in `player-reports` bucket).
- Three primary user roles with distinct scopes:
  - **Manager (مدیر):** full unrestricted access; manages roles/permissions, seasons, squads, finances, everything.
  - **Coach (مربی):** sees own squads' sessions, venues, times, present players; records attendance, session completion, and end-of-session player evaluations/scores.
  - **Parent/Player (والد/بازیکن):** separate account per person; views own training info, attendance, progress reports (published evaluations), payment history/debts; can log an absence with a reason. PDF progress reports are delivered inside the parent's account (not email/SMS).
- Core feature areas: player profile pages, coach session pages with per-player scoring, attendance tracking, progress evaluations over time, finances (tuition income vs school expenses, reported separately), absence-with-reason logging, structured PDF progress reports.

## Brand personality & voice

- Persian-language, sports-academy oriented; UI copy in Persian.

## Visual design & UX direction

- Mobile-usable for attendance recording and schedule viewing (explicit acceptance criterion).
- Clear empty states, success saves, errors, and loading indicators everywhere (acceptance criterion).
- Dashboard metrics computed from real app data with defined meanings.
- PDF progress report template (agreed direction): player info, report period, sessions & attendance, goals/completed trainings, explained evaluations, strengths, next steps — a proposed template, not web-verified.

## Decisions, constraints & rationale

- Supabase backend; data-private to row owners, role-based access via `guardian_links` (parent↔player) and squad/coach assignments.
- Guardian links are managed outside the app (create/update/delete denied in-app) — security decision after a privacy audit.
- Access rules: parents read/create own rows + linked-children data; evaluations visible to parents only when `is_published = true`; finances/health data never reachable via side paths.
- Important financial/evaluation records must never be silently rewritten or deleted (append-style history); changing season/squad preserves prior records.
- **Agreed 6-phase build plan (user confirmed "agree"):**
  1. Data foundation — all tables with security rules (done).
  2. Roles & access — three roles, post-login role selection, per-role data scoping, manager assigns roles (done).
  3. Season, squad & player profile — CRUD seasons/squads, player profiles, enrollment & request review; fix missing "new session" screen file. (next)
  4. Sessions, calendar & attendance — training/match sessions, schedule calendar, pitchside quick attendance, low-attendance alert; rebuild the weak training-progress recording model.
  5. Evaluation, progress reports & parent panel — periodic evaluations with trend, structured PDF report, parent panel with absence-with-reason.
  6. Finance & management reporting — tuition, payments/receipts, school expenses, dashboard metrics (retention, financial), report export.
  - Each phase independently testable; per-phase handoff lists "built / limitations / remaining".
- **Phase 2 implemented:** server-side role locking (users cannot change own role; role changes via manager-verified function). **First account created** may choose any role including manager; subsequent signups are locked to "parent" only — coach/manager roles assigned by manager via "مدیریت دسترسی‌ها" screen (by email). RLS per role: coach sees only own squads' players/sessions and writes attendance/evaluations only for own squads; parent sees only linked children, only published evaluations; finances restricted to manager and the player's own parent. Post-login role selection screen implemented; "حساب" tab shows role; "مدیریت دسترسی‌ها" button visible to manager only. Security audit passed: all 13 tables have RLS enabled; management functions restricted to authenticated users.
- Phase 2 limitation: coach UI and dedicated parent panel not yet route-separated (data is server-enforced, but all pages visible); separation scheduled in phases 3–5.
- Data model entities (per user spec): Organization, User, Role, Permission, GuardianLink, Player, Season, Squad, Enrollment, CoachAssignment, Venue, TrainingPlan, Session, Attendance, Match, EvaluationTemplate, Evaluation, PlayerGoal, Invoice, Payment, Expense, Consent, MedicalNote, Document, Announcement, FollowUp, AuditLog.
- Existing Supabase tables: `guardian_links`, `player_evaluations`, `player_finances`, `player_reports`, `players`, `sessions` (has `training_plan`), `attendance` (has `training_completed`). Bucket `player-reports` (private, PDF only).
- `TESTER_GUIDE.md` (English) at project root for QA handoff; no test account — tester signs up fresh on empty data.
- Migration lesson learned: apply schema migrations in transactions; ambiguous `id` in RLS policies must be table-qualified.

## Open questions & assumptions

- Schema discrepancy: earlier check showed empty public schema — resolved if Phase 1 tables applied (13 tables now confirmed with RLS).
- "New session" screen registered in navigation but file missing — known bug, scheduled in Phase 3.
- Training-progress model rebuild planned, inspired by best-in-market football school apps (specific inspiration not chosen).
- Outbound PDF delivery to parent contact info may come later; current decision is in-account delivery.
- No test account credentials yet; may need adding to `TESTER_GUIDE.md`.
- Awaiting user go-ahead to start Phase 3.