-- Free text limits and unique proposition names (spec/01, spec/04).
--
-- The application refuses a too long text and a duplicate name with a message. These
-- constraints make the database refuse them too, so nothing that bypasses the application
-- can store them. A NULL passes every check, so empty optional text is still fine.
-- char_length counts characters, the way the application counts them.

-- A note, a closing note and the note of a next action: at most 5,000 characters.
alter table public.notes
  add constraint notes_text_length_check check (char_length(text) <= 5000);

alter table public.opportunities
  add constraint opportunities_closing_note_length_check check (char_length(closing_note) <= 5000);

alter table public.next_actions
  add constraint next_actions_note_length_check check (char_length(note) <= 5000);

-- A timeline entry can hold two texts of up to 5,000 characters, for example the note of a
-- next action and its outcome note, plus the system's wording: at most 11,000.
alter table public.timeline_entries
  add constraint timeline_entries_detail_length_check check (char_length(detail) <= 11000);

-- A proposition name is unique among all propositions, active or not, ignoring case and
-- surrounding spaces.
create unique index propositions_name_unique_idx
  on public.propositions (lower(btrim(name)));
