/*
# Add session_note column to sessions

1. Plain-English summary
   Lets the coach write one general note for the whole session (post-session remarks,
   what was executed, what to change) at the top of the group evaluation screen.

2. Modified Tables
   - `sessions`: adds `session_note` (text, optional).

3. Security changes
   - The existing column-level UPDATE grant for staff (session_status, training_plan)
     is extended with session_note, so the squad's coach and manager can edit it.
     Parents still cannot write it.
*/

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'sessions' AND column_name = 'session_note'
  ) THEN
    ALTER TABLE sessions ADD COLUMN session_note text;
  END IF;
END $$;

REVOKE UPDATE ON sessions FROM authenticated;
GRANT UPDATE (session_status, training_plan, session_note) ON sessions TO authenticated;
