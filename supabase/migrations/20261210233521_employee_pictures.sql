-- Employee pictures (spec/14): the key of the stored picture on the employee, and the private bucket the
-- pictures live in.
--
-- A picture is personal data of a real person, so the bucket is private and has no policies at all: browsers
-- never talk to storage, and only the server, with the service key, can read and write it. The application
-- stores one re-encoded WebP per employee under the key <employee id>/<random>.webp and keeps that key here.
-- A new upload gets a new key, so a replaced picture is never served from a cache by mistake.

alter table public.employees
  add column picture_key text check (char_length(picture_key) between 1 and 200);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('employee-pictures', 'employee-pictures', false, 2097152, array['image/webp'])
on conflict (id) do nothing;
