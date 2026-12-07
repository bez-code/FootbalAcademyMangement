/*
# Add absence_requests table

1. Plain-English summary
   Parents report that their child will miss a session, with a reason. The coach/manager
   can see and follow up. Parents can insert for their linked children only; no updates
   or deletes (append-style log).

2. New Tables
   - `absence_requests` — player_id, session_id, reason, requested_by (auth.uid()),
     follow_up_note (staff only), created_at.

3. Security
   - RLS enabled. Select: parent sees own requests, staff (manager/coach) sees all.
   - Insert: parent must be a linked guardian of that player.
   - Update: manager only (for follow-up notes). Delete: manager only.
*/

CREATE TABLE IF NOT EXISTS absence_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  session_id uuid REFERENCES sessions(id) ON DELETE SET NULL,
  reason text NOT NULL,
  requested_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  follow_up_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE absence_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "absence_select_scoped" ON absence_requests;
CREATE POLICY "absence_select_scoped" ON absence_requests FOR SELECT TO authenticated
  USING (
    auth.uid() = requested_by
    OR is_manager()
    OR (my_role() = 'coach' AND EXISTS (
      SELECT 1 FROM sessions s
      WHERE s.id = absence_requests.session_id AND is_coach_of_squad(s.squad_id)
    ))
  );

DROP POLICY IF EXISTS "absence_insert_parent" ON absence_requests;
CREATE POLICY "absence_insert_parent" ON absence_requests FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = requested_by AND is_guardian_of(absence_requests.player_id));

DROP POLICY IF EXISTS "absence_update_manager" ON absence_requests;
CREATE POLICY "absence_update_manager" ON absence_requests FOR UPDATE TO authenticated
  USING (is_manager()) WITH CHECK (is_manager());

DROP POLICY IF EXISTS "absence_delete_manager" ON absence_requests;
CREATE POLICY "absence_delete_manager" ON absence_requests FOR DELETE TO authenticated USING (is_manager());

GRANT SELECT, INSERT ON absence_requests TO authenticated;
GRANT UPDATE ON absence_requests TO authenticated;
GRANT ALL ON absence_requests TO service_role;

CREATE INDEX IF NOT EXISTS idx_absence_player ON absence_requests(player_id);
CREATE INDEX IF NOT EXISTS idx_absence_session ON absence_requests(session_id);
