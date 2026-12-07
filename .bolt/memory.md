# Project memory

## Product intent & audience

- **فوتبالیار (FootballYar):** Persian (RTL) football school management web app built with Bolt + Supabase (auth, DB, private PDF storage in `player-reports` bucket).
- Three roles with distinct scopes:
  - **Manager (مدیر):** full access; manages roles/permissions, seasons, squads, finances, everything.
  - **Coach (مربی):** sees own squads' sessions, venues, times, present players; records attendance, session completion, evaluations/scores.
  - **Parent/Player (والد/بازیکن):** one account per person; views own training info, attendance, published progress reports, payment history/debts; logs absences with reason. PDF reports delivered in-account (not email/SMS).
- Core areas: player profiles, coach session pages with per-player scoring, attendance tracking, progress evaluations over time, finances (tuition income vs school expenses, reported separately), absence-with-reason, structured PDF reports.

## Brand personality & voice

- Persian-language, sports-academy oriented; UI copy in Persian.

## Visual design & UX direction

- Mobile-usable for attendance recording and schedule viewing (explicit acceptance criterion).
- Clear empty states, success saves, errors, loading indicators everywhere (acceptance criterion).
- Dashboard metrics computed from real app data with defined meanings.
- PDF report template (agreed direction): player info, report period, sessions & attendance, goals/completed trainings, explained evaluations, strengths, next steps — proposed, not web-verified.
- `IMAGE:...` placeholders used in pages; may fail to load (known issue).

## Decisions, constraints & rationale

- Supabase backend; data-private to row owners, role-based access via `guardian_links` (parent↔player) and squad/coach assignments.
- Guardian links managed outside the app (create/update/delete denied in-app) — security decision after privacy audit.
- Access rules: parents read/create own rows + linked-children data; evaluations visible to parents only when `is_published = true`; finances/health data never reachable via side paths.
- Important financial/evaluation records must never be silently rewritten or deleted (append-style history); changing season/squad preserves prior records.
- **Agreed 6-phase build plan (user confirmed "agree"):**
  1. Data foundation — tables + security rules (done).
  2. Roles & access (done).
  3. Season, squad & player profile — CRUD seasons/squads, player profiles, enrollment & request review; fix missing "new session" screen. **(in progress)**
  4. Sessions, calendar & attendance — training/match sessions, schedule calendar, pitchside quick attendance, low-attendance alert; rebuild training-progress recording model.
  5. Evaluation, progress reports & parent panel — periodic evaluations with trend, structured PDF report, parent panel with absence-with-reason.
  6. Finance & management reporting — tuition, payments/receipts, expenses, dashboard metrics, report export.
  - Each phase independently testable; per-phase handoff lists "built / limitations / remaining".
- **Phase 2 implemented:** server-side role locking (users can't change own role; changes via manager-verified function). First account may choose any role; later signups locked to "parent"; coach/manager assigned by manager via «مدیریت دسترسی‌ها» (by email). RLS per role enforced; post-login role selection screen done; «حساب» tab shows role; access-management button manager-only. Security audit passed (13 tables with RLS).
- Phase 2 limitation: coach UI and parent panel not yet route-separated (server-enforced only); scheduled phases 3–5.
- Data model entities (user spec): Organization, User, Role, Permission, GuardianLink, Player, Season, Squad, Enrollment, CoachAssignment, Venue, TrainingPlan, Session, Attendance, Match, EvaluationTemplate, Evaluation, PlayerGoal, Invoice, Payment, Expense, Consent, MedicalNote, Document, Announcement, FollowUp, AuditLog.
- Existing tables: `guardian_links`, `player_evaluations`, `player_finances`, `player_reports`, `players`, `sessions` (has `training_plan`), `attendance` (has `training_completed`). Bucket `player-reports` (private, PDF only).
- `TESTER_GUIDE.md` (English) at project root; no test account — tester signs up fresh.
- Migration lesson: apply migrations in transactions; qualify ambiguous `id` in RLS policies.
- **Phase 3 code-review findings (actual state):** most Phase 3 screens already complete via shared `Pages.js` engine — Seasons, Squads, Applications, NewSeason, NewSquad, AssignPlayer, ApplicationDetail, SquadDetail; `PlayerDetail`, `Attendance` (4-state group entry), `SessionDetail` are full pages. Known issues being fixed: (1) missing `NewSession` file — `NewSeason.js` confusingly exports `NewSession` output; engine also has inline `type === 'NewSession'` implementation; (2) **column-name mismatches between engine and DB schema:** engine uses `start_on/end_on`, `age_band`, `started_on`, `session_kind` vs DB's `start_date/end_date`, `age_group`, `scheduled_start`, `session_type` — forms fail on save.
- App communicates with user in Persian; dev/workflow summaries in Persian too.

## Open questions & assumptions

- "New session" registration/navigation bug — being fixed in Phase 3 (implementation exists inline in `Pages.js`).
- Engine column names must be aligned with DB schema for all forms to save — fix in progress.
- Training-progress model rebuild planned, inspired by best-in-market football school apps (specific inspiration not chosen).
- Outbound PDF delivery to parent contact info may come later; current decision is in-account delivery.
- No test account credentials yet; may need adding to `TESTER_GUIDE.md`.