-- One shared acknowledgement per session. Never advance it beyond activity
-- visible to the salesperson when they clicked Done.
alter table public.sessions
  add column if not exists follow_up_handled_through timestamptz;
