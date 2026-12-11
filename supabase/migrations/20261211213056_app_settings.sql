-- Settings of the whole application (spec/05, Appearance): one row per setting, the value as JSON.
-- The first setting is the appearance (the theme and its options), shared by everybody who uses the application,
-- because the application has no login. Same access as every table: row-level security on, no policies,
-- and only the server, with the service key, reads and writes it.

create table public.app_settings (
  key text primary key check (char_length(key) between 1 and 100),
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create trigger app_settings_set_updated_at before update on public.app_settings
  for each row execute function public.set_updated_at();

alter table public.app_settings enable row level security;
