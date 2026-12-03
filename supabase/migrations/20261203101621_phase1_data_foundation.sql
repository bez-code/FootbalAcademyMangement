/*
# Phase 1 — FootballYar data foundation

1. Plain-English summary
   Creates the full initial database for the football school app: seasons, squads,
   coaches, venues, players, enrollments, sessions, attendance, player evaluations,
   player finances, player progress reports, and guardian (parent) links.
   The app requires sign-in; all policies target the `authenticated` role.

2. New Tables
   - `seasons` — sport seasons with title, start/end dates, status (active/planned/closed).
   - `squads` — training groups: title, age group, schedule text, capacity, season, venue, head coach.
   - `coaches` — coach profiles: display name, phone, bio.
   - `venues` — training venues: title, address.
   - `players` — player records: display name, birth date, enrollment status
     (new_request/under_review/documents_pending/accepted/active/rejected/withdrawn), guardian contact info.
   - `enrollments` — links a player to a squad + season with membership status; history is preserved
     (changing squad/season adds new rows, never erases old ones).
   - `sessions` — training/match/assessment sessions: title, type, scheduled start, status
     (planned/completed/cancelled), squad, season, venue, training plan text.
   - `attendance` — per session/player status (present/late/absent/excused) + training_completed flag.
   - `player_evaluations` — coach score (1-5) + feedback per player per session; `is_published`
     gates visibility to parents.
   - `player_finances` — financial rows per player: record_type (charge/payment), amount, description,
     recorded_at, receipt_path. Owner-private.
   - `player_reports` — structured progress reports per player with period + content; `is_published`
     gates visibility to parents. Owner-private unless published.
   - `guardian_links` — links an auth user (parent) to a player. NO insert/update/delete policy:
     links are managed outside the app so users cannot self-claim parenthood.

3. Security
   - RLS enabled on every table.
   - Shared operational tables (seasons, squads, coaches, venues, players, enrollments, sessions,
     attendance): full CRUD for authenticated users — the school staff works on shared data.
   - `player_evaluations`: authenticated can create/update; readable only if published or owned.
   - `player_finances`: owner-scoped CRUD via user_id (default auth.uid()).
   - `player_reports`: readable if published or owned; owner-scoped insert/update.
   - `guardian_links`: readable if you are the parent or the linked player row exists; no write path.
   - Explicit GRANTs to `authenticated` (and `service_role`) in the same migration.

4. Notes
   - All ids are uuid with gen_random_uuid(); no sequences to grant.
   - Ownership columns default to auth.uid() so client inserts omit them safely.
   - Foreign keys keep referential integrity; enrollments/attendance reference their season and squad
     so past records survive season changes (no cascade deletes from seasons).
*/

-- ============ Shared operational tables ============

CREATE TABLE IF NOT EXISTS seasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_title text NOT NULL,
  season_status text NOT NULL DEFAULT 'planned',
  start_date date,
  end_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS coaches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL,
  phone text,
  bio text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS venues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_title text NOT NULL,
  address text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS squads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  squad_title text NOT NULL,
  age_group text,
  schedule_text text,
  capacity integer,
  season_id uuid REFERENCES seasons(id) ON DELETE SET NULL,
  venue_id uuid REFERENCES venues(id) ON DELETE SET NULL,
  coach_id uuid REFERENCES coaches(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL,
  birth_date date,
  enrollment_status text NOT NULL DEFAULT 'new_request',
  guardian_name text,
  guardian_phone text,
  guardian_email text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  squad_id uuid REFERENCES squads(id) ON DELETE SET NULL,
  season_id uuid REFERENCES seasons(id) ON DELETE SET NULL,
  membership_status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_title text NOT NULL,
  session_type text NOT NULL DEFAULT 'practice',
  session_status text NOT NULL DEFAULT 'planned',
  scheduled_start timestamptz,
  season_id uuid REFERENCES seasons(id) ON DELETE SET NULL,
  squad_id uuid REFERENCES squads(id) ON DELETE SET NULL,
  venue_id uuid REFERENCES venues(id) ON DELETE SET NULL,
  training_plan text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  season_id uuid REFERENCES seasons(id) ON DELETE SET NULL,
  squad_id uuid REFERENCES squads(id) ON DELETE SET NULL,
  attendance_status text NOT NULL DEFAULT 'present',
  training_completed boolean,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ Parent-facing / private tables ============

CREATE TABLE IF NOT EXISTS player_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  session_id uuid REFERENCES sessions(id) ON DELETE SET NULL,
  score integer NOT NULL CHECK (score >= 1 AND score <= 5),
  feedback text,
  is_published boolean NOT NULL DEFAULT false,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS player_finances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  record_type text NOT NULL DEFAULT 'charge',
  amount numeric NOT NULL,
  description text,
  receipt_path text,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS player_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  report_period_start date,
  report_period_end date,
  report_content text,
  is_published boolean NOT NULL DEFAULT false,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS guardian_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ Indexes ============

CREATE INDEX IF NOT EXISTS idx_squads_season ON squads(season_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_squad ON enrollments(squad_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_player ON enrollments(player_id);
CREATE INDEX IF NOT EXISTS idx_sessions_squad ON sessions(squad_id);
CREATE INDEX IF NOT EXISTS idx_sessions_start ON sessions(scheduled_start);
CREATE INDEX IF NOT EXISTS idx_attendance_session ON attendance(session_id);
CREATE INDEX IF NOT EXISTS idx_attendance_player ON attendance(player_id);
CREATE INDEX IF NOT EXISTS idx_evaluations_player ON player_evaluations(player_id);
CREATE INDEX IF NOT EXISTS idx_finances_player ON player_finances(player_id);
CREATE INDEX IF NOT EXISTS idx_reports_player ON player_reports(player_id);
CREATE INDEX IF NOT EXISTS idx_guardian_links_parent ON guardian_links(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_guardian_links_player ON guardian_links(player_id);

-- ============ RLS ============

ALTER TABLE seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE coaches ENABLE ROW LEVEL SECURITY;
ALTER TABLE venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE squads ENABLE ROW LEVEL SECURITY;
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_finances ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE guardian_links ENABLE ROW LEVEL SECURITY;

-- ============ Policies: shared operational tables ============

DROP POLICY IF EXISTS "authenticated_crud_seasons" ON seasons;
CREATE POLICY "authenticated_crud_seasons" ON seasons FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_crud_coaches" ON coaches;
CREATE POLICY "authenticated_crud_coaches" ON coaches FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_crud_venues" ON venues;
CREATE POLICY "authenticated_crud_venues" ON venues FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_crud_squads" ON squads;
CREATE POLICY "authenticated_crud_squads" ON squads FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_crud_players" ON players;
CREATE POLICY "authenticated_crud_players" ON players FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_crud_enrollments" ON enrollments;
CREATE POLICY "authenticated_crud_enrollments" ON enrollments FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_crud_sessions" ON sessions;
CREATE POLICY "authenticated_crud_sessions" ON sessions FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_crud_attendance" ON attendance;
CREATE POLICY "authenticated_crud_attendance" ON attendance FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

-- ============ Policies: evaluations (publish-gated for parents) ============

DROP POLICY IF EXISTS "evaluations_select" ON player_evaluations;
CREATE POLICY "evaluations_select" ON player_evaluations FOR SELECT TO authenticated
  USING (is_published = true OR auth.uid() = user_id);

DROP POLICY IF EXISTS "evaluations_insert" ON player_evaluations;
CREATE POLICY "evaluations_insert" ON player_evaluations FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "evaluations_update" ON player_evaluations;
CREATE POLICY "evaluations_update" ON player_evaluations FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============ Policies: finances (owner-only in phase 1) ============

DROP POLICY IF EXISTS "finances_select_own" ON player_finances;
CREATE POLICY "finances_select_own" ON player_finances FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "finances_insert_own" ON player_finances;
CREATE POLICY "finances_insert_own" ON player_finances FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "finances_update_own" ON player_finances;
CREATE POLICY "finances_update_own" ON player_finances FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============ Policies: progress reports (published or owner) ============

DROP POLICY IF EXISTS "reports_select" ON player_reports;
CREATE POLICY "reports_select" ON player_reports FOR SELECT TO authenticated
  USING (is_published = true OR auth.uid() = user_id);

DROP POLICY IF EXISTS "reports_insert_own" ON player_reports;
CREATE POLICY "reports_insert_own" ON player_reports FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "reports_update_own" ON player_reports;
CREATE POLICY "reports_update_own" ON player_reports FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============ Policies: guardian links (read-only, managed outside the app) ============

DROP POLICY IF EXISTS "guardian_links_select" ON guardian_links;
CREATE POLICY "guardian_links_select" ON guardian_links FOR SELECT TO authenticated
  USING (auth.uid() = parent_user_id);

-- ============ Grants ============

GRANT SELECT, INSERT, UPDATE, DELETE ON seasons, coaches, venues, squads, players,
  enrollments, sessions, attendance TO authenticated;
GRANT SELECT, INSERT, UPDATE ON player_evaluations TO authenticated;
GRANT SELECT, INSERT, UPDATE ON player_finances TO authenticated;
GRANT SELECT, INSERT, UPDATE ON player_reports TO authenticated;
GRANT SELECT ON guardian_links TO authenticated;
GRANT ALL ON seasons, coaches, venues, squads, players, enrollments, sessions, attendance,
  player_evaluations, player_finances, player_reports, guardian_links TO service_role;
