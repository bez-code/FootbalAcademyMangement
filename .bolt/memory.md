# Project memory

## Product intent & audience

- **فوتبالیار (FootballYar):** Persian (RTL) football school management web app built with Bolt + Supabase (auth, DB, private PDF storage in `player-reports` bucket).
- Three roles with distinct scopes:
  - **Manager (مدیر):** full access; manages roles/permissions, seasons, squads, finances, everything.
  - **Coach (مربی):** sees own squads' sessions, venues, times, present players; records attendance, session completion, evaluations/scores.
  - **Parent/Player (والد/بازیکن):** one account per person; views own training info, attendance, published progress reports, payment history/debts; logs absences with reason. PDF reports delivered in-account (not email/SMS).
- Core areas: player profiles, coach session pages with per-player scoring, attendance tracking, progress evaluations over time, finances (tuition income vs school expenses, reported separately), absence-with-reason, structured PDF reports.

## Brand personality & voice

- Persian-language, sports-academy oriented; UI copy in Persian. Dev/workflow summaries to user also in Persian.

## Visual design & UX direction

- Mobile-usable for attendance recording and schedule viewing (explicit acceptance criterion).
- Clear empty states, success saves, errors, loading indicators everywhere (acceptance criterion).
- Dashboard metrics computed from real app data with defined meanings.
- PDF report template (agreed direction): player info, report period, sessions & attendance, goals/completed trainings, explained evaluations, strengths, next steps — proposed, not web-verified.
- `IMAGE:...` placeholders used in pages; may fail to load (known issue).
- Tab structure now role-based: manager sees full panel (امروز، بازیکنان، برنامه، گزارش‌ها، حساب + مدیریت دسترسی‌ها); coach sees «امروز» (next session of own squads, direct «ثبت حضور و ارزیابی», own sessions list); parent sees «پنل خانواده», «فرزندان» (per-child profile with attendance, published evaluations, financial status/receipts in تومان), «ثبت غیبت» (select child + session, write reason).

## Decisions, constraints & rationale

- Supabase backend; data-private to row owners, role-based access via `guardian_links` (parent↔player) and squad/coach assignments.
- Guardian links managed outside the app (create/update/delete denied in-app) — security decision after privacy audit; manager links parent↔player via the «حساب» tab.
- Access rules: parents read/create own rows + linked-children data; evaluations visible to parents only when `is_published = true`; finances/health data never reachable via side paths.
- Important financial/evaluation records must never be silently rewritten or deleted (append-style history); changing season/squad preserves prior records.
- **6-phase build plan (user confirmed "agree"):**
  1. Data foundation — tables + security rules (done).
  2. Roles & access (done).
  3. Season, squad & player profile (done).
  4. Sessions, calendar & attendance — training/match sessions, schedule calendar, pitchside quick attendance, low-attendance alert; rebuild training-progress recording model.
  5. Evaluation, progress reports & parent panel — periodic evaluations with trend, structured PDF report.
  6. Finance & management reporting — tuition, payments/receipts, expenses, dashboard metrics, report export.
- **Phase 2 implemented:** server-side role locking (users can't change own role; manager-verified function). First account may choose any role; later signups locked to "parent"; coach/manager assigned by manager via «مدیریت دسترسی‌ها» (by email). Post-login role selection done; security audit passed (13 tables with RLS).
- **Role-specific route/page separation now implemented (resolves earlier Phase 2 limitation):** each role sees only its own tabs/pages, server-enforced plus distinct UIs per role.
- **Absence logging:** new storage for absences with reason, saved under a new security rule — only the linked parent of that child can insert.
- Data model entities (user spec): Organization, User, Role, Permission, GuardianLink, Player, Season, Squad, Enrollment, CoachAssignment, Venue, TrainingPlan, Session, Attendance, Match, EvaluationTemplate, Evaluation, PlayerGoal, Invoice, Payment, Expense, Consent, MedicalNote, Document, Announcement, FollowUp, AuditLog.
- Existing tables: `guardian_links`, `player_evaluations`, `player_finances`, `player_reports`, `players`, `sessions` (has `training_plan`), `attendance` (has `training_completed`), absences table. Bucket `player-reports` (private, PDF only).
- `TESTER_GUIDE.md` (English) at project root; no test account — tester signs up fresh.
- Migration lesson: apply migrations in transactions; qualify ambiguous `id` in RLS policies.
- App uses shared `Pages.js` engine for many screens; resolved earlier issues: separate `NewSession` file created, and form column names aligned with DB (`start_date/end_date`, `age_group`, `scheduled_start`, `session_type`).

## Open questions & assumptions

- Training-progress model rebuild planned (Phase 4), inspired by best-in-market football school apps (specific inspiration not chosen).
- Outbound PDF delivery to parent contact info may come later; current decision is in-account delivery.
- No test account credentials yet; may need adding to `TESTER_GUIDE.md`.