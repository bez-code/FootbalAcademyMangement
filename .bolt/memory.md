# Project memory

## Product intent & audience

- **فوتبالیار (FootballYar):** Persian (RTL) football school management web app built with Bolt + Supabase (auth, DB, private PDF storage in `player-reports` bucket).
- Three roles with distinct scopes:
  - **Manager (مدیر):** full access; manages roles/permissions, seasons, squads, finances, everything.
  - **Coach (مربی):** sees own squads' sessions, venues, times, present players; records attendance, session completion, evaluations/scores, and session-level notes.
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
- Tab structure role-based: manager sees full panel (امروز، بازیکنان، برنامه، گزارش‌ها، حساب + مدیریت دسترسی‌ها); coach sees «امروز» with direct «ثبت حضور و ارزیابی»; parent sees «پنل خانواده», «فرزندان», «ثبت غیبت».
- Group evaluation page layout: session-level note form («یادداشت کلی جلسه») sits above the player list so it stays visible and separate from per-player evaluations.
- Coach-note display pattern: card titled «نکات تمرین مربی» (parent child profile) / «نکات کلی جلسات تمرین» (manager/coach player detail), showing up to 10 most recent notes with session name + Jalali date; empty state «هنوز یادداشتی ثبت نشده». Placed after the evaluations card in PlayerDetail.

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
- **Role locking (Phase 2):** server-side; first account may choose any role; later signups locked to "parent"; coach/manager assigned by manager via «مدیریت دسترسی‌ها» (by email). Security audit passed (13 tables with RLS). Role-specific route/page separation implemented per role, server-enforced.
- **Session general note:** `session_note` column on sessions table (migration applied) + «یادداشت کلی جلسه» form at top of group evaluation page; persists per session; RLS — only manager or the squad's coach can write; parents read-only for their linked child's sessions. Rationale: coach captures overall practice points and notes for next sessions.
- **Session notes visible to parents (done):** notes now shown in parent child profile and player detail (manager/coach view); server-side access enforced (parent only reads linked child's sessions).
- **Absence logging:** storage for absences with reason under its own security rule — only the linked parent of that child can insert.
- Data model entities (user spec): Organization, User, Role, Permission, GuardianLink, Player, Season, Squad, Enrollment, CoachAssignment, Venue, TrainingPlan, Session, Attendance, Match, EvaluationTemplate, Evaluation, PlayerGoal, Invoice, Payment, Expense, Consent, MedicalNote, Document, Announcement, FollowUp, AuditLog.
- Existing tables: `guardian_links`, `player_evaluations`, `player_finances`, `player_reports`, `players`, `sessions` (has `training_plan`, `session_note`), `attendance` (has `training_completed`), absences table. Bucket `player-reports` (private, PDF only).
- `TESTER_GUIDE.md` (English) at project root; no test account — tester signs up fresh.
- Migration lesson: apply migrations in transactions; qualify ambiguous `id` in RLS policies.
- Shared `Pages.js` engine for many screens; resolved earlier issues: separate `NewSession` file, form column names aligned with DB (`start_date/end_date`, `age_group`, `scheduled_start`, `session_type`).

## Open questions & assumptions

- Training-progress model rebuild planned (Phase 4), inspired by best-in-market football school apps (specific inspiration not chosen).
- Outbound PDF delivery to parent contact info may come later; current decision is in-account delivery.
- No test account credentials yet; may need adding to `TESTER_GUIDE.md`.
- Whether session notes should also appear in PDF reports not yet decided (parent panel + player detail now done).