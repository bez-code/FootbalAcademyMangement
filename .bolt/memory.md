# Project memory

## Product intent & audience

- **فوتبالیار (FootballYar):** a Persian (RTL) football school management web app built with Bolt + Supabase (auth, DB, private PDF file storage in `player-reports` bucket).
- Three primary user roles with distinct scopes:
  - **Manager (مدیر):** full unrestricted access; manages roles/permissions, seasons, squads, finances, everything.
  - **Coach (مربی):** sees own squads' sessions, venues, times, present players; records attendance, session completion, and end-of-session player evaluations/scores.
  - **Parent/Player (والد/بازیکن):** separate account per person; views own training info, attendance, progress reports (published evaluations), payment history/debts; can log an absence with a reason. PDF progress reports are delivered inside the parent's account (not email/SMS).
- Core feature areas: player profile pages (attendance, completed trainings, coach evaluations, finances/receipts/debt), coach session pages with per-player scoring, attendance tracking, progress evaluations over time, finances (tuition income vs school expenses, reported separately), absence-with-reason logging, structured PDF progress reports for parents.

## Brand personality & voice

- Persian-language, sports-academy oriented; UI copy in Persian.

## Visual design & UX direction

- Must be mobile-usable for attendance recording and schedule viewing (explicit acceptance criterion).
- Clear empty states, success saves, errors, and loading indicators everywhere (acceptance criterion).
- Dashboard metrics must be computed from real app data with defined meanings.
- PDF progress report template (agreed direction): player info, report period, sessions & attendance, goals/completed trainings, explained evaluations, strengths, next steps — treated as a proposed template, not a web-verified standard.

## Decisions, constraints & rationale

- Supabase is the backend; app is data-private to row owners, with role-based access via `guardian_links` (parent↔player) and squad/coach assignments.
- Guardian links are managed outside the app (create/update/delete denied in-app) to prevent users self-claiming parenthood — security decision after a privacy audit.
- Access rules: parents can read/create own rows + linked-children data; evaluations visible to parents only when `is_published = true`; finances/health data never reachable via side paths.
- Important financial/evaluation records must never be silently rewritten or deleted (append-style history).
- Changing season or squad must preserve prior records.
- Three-phase-friendly build order: roles/access → seasons/squads/player profiles → sessions/attendance/evaluations → finances/reports → consents/audit/notifications. Main flows first; no AI, video analysis, or GPS yet.
- Data model entities (per user spec): Organization, User, Role, Permission, GuardianLink, Player, Season, Squad, Enrollment, CoachAssignment, Venue, TrainingPlan, Session, Attendance, Match, EvaluationTemplate, Evaluation, PlayerGoal, Invoice, Payment, Expense, Consent, MedicalNote, Document, Announcement, FollowUp, AuditLog.
- Implemented Supabase tables so far: `guardian_links`, `player_evaluations`, `player_finances`, `player_reports`, plus `players`, `sessions` (has `training_plan`), `attendance` (has `training_completed`). Storage bucket `player-reports` (private, PDF only).
- `TESTER_GUIDE.md` (English) exists at project root for QA handoff; no test account exists — tester signs up with a new account on empty data.

## Open questions & assumptions

- **Schema discrepancy:** the connected database's public schema appeared empty during a check — expected tables may need re-application; app code expects the schema from build history.
- "New session" screen is registered in navigation but its file is missing — known bug to fix.
- Current training-progress recording model was deemed weak by the user; rebuild planned, inspired by best-in-market football school apps (specific inspiration not yet chosen).
- Outbound PDF delivery to parent contact info (mobile/email) was discussed; current decision is in-account delivery — external sending may come later.
- No test account credentials provided yet; may need to add them to `TESTER_GUIDE.md`.