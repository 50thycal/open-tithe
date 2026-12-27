// Created on first use, so a new database needs no setup step. Run again only when this text changes.
// Each statement runs on its own (lib/server/db.ts), so it must be safe to run again on a database that already has data,
// and the site must work if it stops after any of them. End each one with ";" at the end of a line, and no comment line that way.
export const SCHEMA = `
create table if not exists users (
  id text primary key,
  username text not null unique,
  pass_hash text not null,
  recovery_hash text not null,
  created_at timestamptz not null default now()
);
create table if not exists sessions (
  token_hash text primary key,
  user_id text not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists requests (
  id text primary key,
  osm_ref text unique,
  name text not null,
  city text not null,
  region text not null,
  country text not null default 'US',
  lat double precision,
  lng double precision,
  website text,
  state text not null default 'open' check (state in ('pending','open','done','removed')),
  claimed_by text references users(id) on delete set null,
  claimed_until timestamptz,
  church_slug text,
  created_at timestamptz not null default now()
);
create table if not exists submissions (
  id text primary key,
  user_id text references users(id) on delete set null,
  request_id text references requests(id) on delete set null,
  slug text not null,
  report jsonb not null,
  status text not null default 'waiting' check (status in ('waiting','accepted','returned')),
  note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index if not exists one_waiting on submissions (user_id, slug) where status = 'waiting';
-- What a reviewer's own AI said about the report as it stands. Advice only: nothing reads it to decide.
alter table submissions add column if not exists ai_check jsonb;
create table if not exists published (
  slug text primary key,
  report jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists points (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  submission_id text not null unique references submissions(id) on delete cascade,
  amount int not null,
  reason text not null,
  created_at timestamptz not null default now()
);
create table if not exists messages (
  id text primary key,
  kind text not null check (kind in ('form','in','out')),
  topic text,
  church_slug text,
  name text,
  email text,
  subject text,
  body text not null,
  state text not null default 'new' check (state in ('new','read','draft','sending','sent')),
  provider_id text unique,
  message_id text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create table if not exists ideas (
  id text primary key,
  title text not null,
  detail text,
  user_id text references users(id) on delete set null,
  state text not null default 'waiting' check (state in ('waiting','shown')),
  created_at timestamptz not null default now()
);
-- What people found in lookups they did by hand. An entry with "checks" is a second person's answer to that same lookup.
create table if not exists finds (
  id text primary key,
  church_slug text not null,
  lookup text not null,
  kind text not null,
  user_id text references users(id) on delete set null,
  answer jsonb not null,
  status text not null default 'waiting' check (status in ('waiting','accepted','returned','dropped')),
  checks text references finds(id) on delete cascade,
  flag text check (flag in ('different','same_place','new_account')),
  visitor text not null,
  label text check (label in ('sourced','self_reported')),
  shown boolean not null default false,
  verified_at timestamptz,
  decided_by text,
  note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index if not exists one_first on finds (church_slug, lookup) where checks is null and status in ('waiting','accepted');
create unique index if not exists one_second on finds (checks) where checks is not null and status in ('waiting','accepted');
create unique index if not exists one_each on finds (user_id, church_slug, lookup) where status <> 'returned';
alter table points alter column submission_id drop not null;
alter table points add column if not exists find_id text unique references finds(id) on delete cascade;
create table if not exists places (
  osm_ref text primary key,
  name text not null,
  city text not null,
  region text not null,
  country text not null,
  lat double precision not null,
  lng double precision not null,
  website text,
  seen_at timestamptz not null default now()
);
create table if not exists searches (
  q text primary key,
  refs jsonb not null,
  at timestamptz not null default now()
);
create table if not exists hits (
  key text not null,
  bucket bigint not null,
  n int not null,
  primary key (key, bucket)
);
-- Churches a reviewer took off the site. Their figures stay where they are, so showing one again brings it all back.
create table if not exists hidden_churches (
  slug text primary key,
  note text,
  hidden_by text references users(id) on delete set null,
  at timestamptz not null default now()
);
-- Set when a reviewer gives an account another name, so its owner can be told.
alter table users add column if not exists renamed_at timestamptz;
-- Usernames nobody may take. One with an account next to it is that account's old name, which still signs it in.
create table if not exists blocked_names (
  name text primary key,
  fold text not null,
  user_id text references users(id) on delete set null,
  at timestamptz not null default now()
);
create index if not exists blocked_fold on blocked_names (fold);
create table if not exists settings (
  k text primary key,
  v text not null
);
`;
