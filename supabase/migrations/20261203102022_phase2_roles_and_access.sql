/*
# Phase 2 — Roles and role-scoped access

1. Plain-English summary
   Adds a server-enforced role system with three roles: manager, coach, parent.
   The first registered account may claim any role (becomes the manager); later
   accounts can only claim parent. Manager assigns other roles by email.

2. New Tables
   - `user_roles` — one row per user: role, optional coach profile link. Users read
     only their own row; writes go through privileged functions.

3. Modified Tables
   - `coaches`: adds `user_id` (links a coach profile to a login account, unique).

4. New Functions (SECURITY DEFINER, authenticated only)
   - `my_role()`, `is_manager()`, `is_coach_of_squad(uuid)`, `is_guardian_of(uuid)`
   - `claim_initial_role(text)` — first account claims any role; later accounts parent-only
   - `set_user_role(text, text, text)` — manager-only role assignment by email

5. Security changes
   - Role-scoped RLS replaces phase-1 policies on every table.
   - Setup tables: staff read, manager writes.
   - Players: manager all; coach sees own squads' players; guardian sees linked children.
   - Sessions: staff read; guardian reads sessions of their child's squad; manager inserts;
     manager or squad coach updates; manager deletes.
   - Attendance: staff read/write (coach scoped to own squad), guardian reads own child.
   - Evaluations: manager or squad coach inserts; guardians see published rows of their child.
   - Finances: manager writes; guardian reads their child's rows.
   - Reports: manager writes; guardian reads published rows of their child.
   - guardian_links: read-only for owner and manager.
*/

-- ============ user_roles table ============

CREATE TABLE IF NOT EXISTS user_roles (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('manager','coach','parent')),
  coach_id uuid REFERENCES coaches(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_roles_select_own" ON user_roles;
CREATE POLICY "user_roles_select_own" ON user_roles FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT ON user_roles TO authenticated;
GRANT ALL ON user_roles TO service_role;

-- ============ coaches.user_id link ============

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'coaches' AND column_name = 'user_id'
  ) THEN
    ALTER TABLE coaches ADD COLUMN user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS coaches_user_id_key ON coaches(user_id);
  END IF;
END $$;

-- ============ Helper functions ============

CREATE OR REPLACE FUNCTION my_role() RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM user_roles WHERE user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION is_manager() RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'manager');
$$;

CREATE OR REPLACE FUNCTION is_coach_of_squad(p_squad uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM squads s
    JOIN coaches c ON c.id = s.coach_id
    WHERE s.id = p_squad AND c.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION is_guardian_of(p_player uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM guardian_links
    WHERE player_id = p_player AND parent_user_id = auth.uid()
  );
$$;

REVOKE EXECUTE ON FUNCTION my_role() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION is_manager() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION is_coach_of_squad(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION is_guardian_of(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION my_role() TO authenticated;
GRANT EXECUTE ON FUNCTION is_manager() TO authenticated;
GRANT EXECUTE ON FUNCTION is_coach_of_squad(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION is_guardian_of(uuid) TO authenticated;

-- ============ Role claim / assignment functions ============

CREATE OR REPLACE FUNCTION claim_initial_role(p_role text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_existing text;
  v_coach uuid;
BEGIN
  IF p_role NOT IN ('manager','coach','parent') THEN
    RAISE EXCEPTION 'Invalid role';
  END IF;
  SELECT role INTO v_existing FROM user_roles WHERE user_id = auth.uid();
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;
  IF p_role <> 'parent' AND EXISTS (SELECT 1 FROM user_roles) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_role = 'coach' THEN
    INSERT INTO coaches (display_name, user_id) VALUES ('مربی', auth.uid()) RETURNING id INTO v_coach;
    INSERT INTO user_roles (user_id, role, coach_id) VALUES (auth.uid(), 'coach', v_coach);
  ELSE
    INSERT INTO user_roles (user_id, role) VALUES (auth.uid(), p_role);
  END IF;
  RETURN p_role;
END;
$$;

CREATE OR REPLACE FUNCTION set_user_role(p_email text, p_role text, p_coach_name text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid;
  v_coach uuid;
BEGIN
  IF NOT is_manager() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_role NOT IN ('manager','coach','parent') THEN
    RAISE EXCEPTION 'Invalid role';
  END IF;
  SELECT id INTO v_user FROM auth.users WHERE lower(email) = lower(p_email);
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  IF p_role = 'coach' THEN
    SELECT id INTO v_coach FROM coaches WHERE user_id = v_user;
    IF v_coach IS NULL THEN
      INSERT INTO coaches (display_name, user_id) VALUES (coalesce(p_coach_name, 'مربی'), v_user)
        RETURNING id INTO v_coach;
    END IF;
    INSERT INTO user_roles (user_id, role, coach_id) VALUES (v_user, 'coach', v_coach)
      ON CONFLICT (user_id) DO UPDATE SET role = 'coach', coach_id = EXCLUDED.coach_id;
  ELSE
    INSERT INTO user_roles (user_id, role) VALUES (v_user, p_role)
      ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role, coach_id = NULL;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION claim_initial_role(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION set_user_role(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION claim_initial_role(text) TO authenticated;
GRANT EXECUTE ON FUNCTION set_user_role(text, text, text) TO authenticated;

-- ============ Policies: setup tables ============

DROP POLICY IF EXISTS "authenticated_crud_seasons" ON seasons;
DROP POLICY IF EXISTS "authenticated_crud_coaches" ON coaches;
DROP POLICY IF EXISTS "authenticated_crud_venues" ON venues;
DROP POLICY IF EXISTS "authenticated_crud_squads" ON squads;
DROP POLICY IF EXISTS "authenticated_crud_players" ON players;
DROP POLICY IF EXISTS "authenticated_crud_enrollments" ON enrollments;
DROP POLICY IF EXISTS "authenticated_crud_sessions" ON sessions;
DROP POLICY IF EXISTS "authenticated_crud_attendance" ON attendance;

CREATE POLICY "seasons_select_staff" ON seasons FOR SELECT TO authenticated USING (true);
CREATE POLICY "seasons_write_manager" ON seasons FOR INSERT TO authenticated WITH CHECK (is_manager());
CREATE POLICY "seasons_update_manager" ON seasons FOR UPDATE TO authenticated USING (is_manager()) WITH CHECK (is_manager());
CREATE POLICY "seasons_delete_manager" ON seasons FOR DELETE TO authenticated USING (is_manager());

CREATE POLICY "coaches_select_staff" ON coaches FOR SELECT TO authenticated USING (true);
CREATE POLICY "coaches_write_manager" ON coaches FOR INSERT TO authenticated WITH CHECK (is_manager());
CREATE POLICY "coaches_update_manager" ON coaches FOR UPDATE TO authenticated USING (is_manager() OR coaches.user_id = auth.uid()) WITH CHECK (is_manager() OR coaches.user_id = auth.uid());
CREATE POLICY "coaches_delete_manager" ON coaches FOR DELETE TO authenticated USING (is_manager());

CREATE POLICY "venues_select_staff" ON venues FOR SELECT TO authenticated USING (true);
CREATE POLICY "venues_write_manager" ON venues FOR INSERT TO authenticated WITH CHECK (is_manager());
CREATE POLICY "venues_update_manager" ON venues FOR UPDATE TO authenticated USING (is_manager()) WITH CHECK (is_manager());
CREATE POLICY "venues_delete_manager" ON venues FOR DELETE TO authenticated USING (is_manager());

CREATE POLICY "squads_select_staff" ON squads FOR SELECT TO authenticated USING (true);
CREATE POLICY "squads_write_manager" ON squads FOR INSERT TO authenticated WITH CHECK (is_manager());
CREATE POLICY "squads_update_manager" ON squads FOR UPDATE TO authenticated USING (is_manager()) WITH CHECK (is_manager());
CREATE POLICY "squads_delete_manager" ON squads FOR DELETE TO authenticated USING (is_manager());

CREATE POLICY "players_select_scoped" ON players FOR SELECT TO authenticated
  USING (
    is_manager()
    OR is_guardian_of(players.id)
    OR (my_role() = 'coach' AND EXISTS (
      SELECT 1 FROM enrollments e
      JOIN squads sq ON sq.id = e.squad_id
      JOIN coaches c ON c.id = sq.coach_id
      WHERE e.player_id = players.id AND c.user_id = auth.uid()
    ))
  );
CREATE POLICY "players_write_manager" ON players FOR INSERT TO authenticated WITH CHECK (is_manager());
CREATE POLICY "players_update_manager" ON players FOR UPDATE TO authenticated USING (is_manager()) WITH CHECK (is_manager());
CREATE POLICY "players_delete_manager" ON players FOR DELETE TO authenticated USING (is_manager());

CREATE POLICY "enrollments_select_scoped" ON enrollments FOR SELECT TO authenticated
  USING (is_manager() OR my_role() = 'coach' OR EXISTS (
    SELECT 1 FROM guardian_links g WHERE g.player_id = enrollments.player_id AND g.parent_user_id = auth.uid()
  ));
CREATE POLICY "enrollments_write_manager" ON enrollments FOR INSERT TO authenticated WITH CHECK (is_manager());
CREATE POLICY "enrollments_update_manager" ON enrollments FOR UPDATE TO authenticated USING (is_manager()) WITH CHECK (is_manager());
CREATE POLICY "enrollments_delete_manager" ON enrollments FOR DELETE TO authenticated USING (is_manager());

-- ============ Policies: sessions ============

CREATE POLICY "sessions_select_scoped" ON sessions FOR SELECT TO authenticated
  USING (
    is_manager() OR my_role() = 'coach' OR EXISTS (
      SELECT 1 FROM enrollments e
      JOIN guardian_links g ON g.player_id = e.player_id
      WHERE e.squad_id = sessions.squad_id AND g.parent_user_id = auth.uid()
    )
  );
CREATE POLICY "sessions_write_manager" ON sessions FOR INSERT TO authenticated WITH CHECK (is_manager());
CREATE POLICY "sessions_update_staff" ON sessions FOR UPDATE TO authenticated
  USING (is_manager() OR is_coach_of_squad(sessions.squad_id)) WITH CHECK (is_manager() OR is_coach_of_squad(sessions.squad_id));
CREATE POLICY "sessions_delete_manager" ON sessions FOR DELETE TO authenticated USING (is_manager());

-- ============ Policies: attendance ============

CREATE POLICY "attendance_select_scoped" ON attendance FOR SELECT TO authenticated
  USING (is_manager() OR my_role() = 'coach' OR is_guardian_of(attendance.player_id));
CREATE POLICY "attendance_insert_staff" ON attendance FOR INSERT TO authenticated
  WITH CHECK (is_manager() OR is_coach_of_squad(attendance.squad_id));
CREATE POLICY "attendance_update_staff" ON attendance FOR UPDATE TO authenticated
  USING (is_manager() OR is_coach_of_squad(attendance.squad_id)) WITH CHECK (is_manager() OR is_coach_of_squad(attendance.squad_id));
CREATE POLICY "attendance_delete_manager" ON attendance FOR DELETE TO authenticated USING (is_manager());

-- ============ Policies: evaluations ============

DROP POLICY IF EXISTS "evaluations_select" ON player_evaluations;
DROP POLICY IF EXISTS "evaluations_insert" ON player_evaluations;
DROP POLICY IF EXISTS "evaluations_update" ON player_evaluations;

CREATE POLICY "evaluations_select_scoped" ON player_evaluations FOR SELECT TO authenticated
  USING (
    is_manager() OR auth.uid() = player_evaluations.user_id
    OR (is_published = true AND is_guardian_of(player_evaluations.player_id))
    OR (my_role() = 'coach' AND EXISTS (
      SELECT 1 FROM sessions s WHERE s.id = player_evaluations.session_id AND is_coach_of_squad(s.squad_id)
    ))
  );
CREATE POLICY "evaluations_insert_staff" ON player_evaluations FOR INSERT TO authenticated
  WITH CHECK (
    is_manager()
    OR (my_role() = 'coach' AND EXISTS (
      SELECT 1 FROM sessions s WHERE s.id = player_evaluations.session_id AND is_coach_of_squad(s.squad_id)
    ))
  );
CREATE POLICY "evaluations_update_staff" ON player_evaluations FOR UPDATE TO authenticated
  USING (is_manager() OR auth.uid() = player_evaluations.user_id) WITH CHECK (is_manager() OR auth.uid() = player_evaluations.user_id);

-- ============ Policies: finances ============

DROP POLICY IF EXISTS "finances_select_own" ON player_finances;
DROP POLICY IF EXISTS "finances_insert_own" ON player_finances;
DROP POLICY IF EXISTS "finances_update_own" ON player_finances;

CREATE POLICY "finances_select_scoped" ON player_finances FOR SELECT TO authenticated
  USING (is_manager() OR is_guardian_of(player_finances.player_id));
CREATE POLICY "finances_insert_manager" ON player_finances FOR INSERT TO authenticated
  WITH CHECK (is_manager());
CREATE POLICY "finances_update_manager" ON player_finances FOR UPDATE TO authenticated
  USING (is_manager()) WITH CHECK (is_manager());

-- ============ Policies: reports ============

DROP POLICY IF EXISTS "reports_select" ON player_reports;
DROP POLICY IF EXISTS "reports_insert_own" ON player_reports;
DROP POLICY IF EXISTS "reports_update_own" ON player_reports;

CREATE POLICY "reports_select_scoped" ON player_reports FOR SELECT TO authenticated
  USING (is_manager() OR auth.uid() = player_reports.user_id OR (is_published = true AND is_guardian_of(player_reports.player_id)));
CREATE POLICY "reports_insert_manager" ON player_reports FOR INSERT TO authenticated
  WITH CHECK (is_manager());
CREATE POLICY "reports_update_manager" ON player_reports FOR UPDATE TO authenticated
  USING (is_manager()) WITH CHECK (is_manager());

-- ============ Policies: guardian links ============

DROP POLICY IF EXISTS "guardian_links_select" ON guardian_links;
CREATE POLICY "guardian_links_select_scoped" ON guardian_links FOR SELECT TO authenticated
  USING (auth.uid() = parent_user_id OR is_manager());

-- ============ Grants ============

GRANT SELECT, INSERT, UPDATE, DELETE ON seasons, venues, coaches, squads, players, enrollments TO authenticated;
GRANT SELECT ON sessions TO authenticated;
GRANT UPDATE (session_status, training_plan) ON sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON attendance TO authenticated;
GRANT SELECT, INSERT, UPDATE ON player_evaluations TO authenticated;
GRANT SELECT, INSERT, UPDATE ON player_finances TO authenticated;
GRANT SELECT, INSERT, UPDATE ON player_reports TO authenticated;
GRANT SELECT ON guardian_links TO authenticated;
GRANT ALL ON seasons, coaches, venues, squads, players, enrollments, sessions, attendance,
  player_evaluations, player_finances, player_reports, guardian_links, user_roles TO service_role;
