create table household (
  id integer primary key default 1,
  link_hash text not null,
  created_at timestamptz not null default now(),
  constraint household_singleton check (id = 1)
);

create table members (
  slot integer primary key,
  name text not null,
  constraint members_slot check (slot between 1 and 4),
  constraint members_name_len check (char_length(name) between 1 and 8)
);

create table meals (
  day date not null,
  slot integer not null references members (slot),
  coming text not null,
  wish text not null default '',
  updated_at timestamptz not null default now(),
  primary key (day, slot),
  constraint meals_coming check (coming in ('home', 'out')),
  constraint meals_wish_len check (char_length(wish) <= 40)
);

create table sessions (
  token_hash text primary key,
  expires_at timestamptz not null
);

create index sessions_expires_at_idx on sessions (expires_at);

create table action_tokens (
  token_hash text primary key,
  slot integer not null,
  day date not null,
  expires_at timestamptz not null
);

create table vapid_keys (
  id integer primary key default 1,
  public_key text not null,
  private_key text not null,
  constraint vapid_singleton check (id = 1)
);

create table push_subscriptions (
  endpoint_hash text primary key,
  endpoint text not null,
  p256dh text not null,
  auth_secret text not null,
  slot integer not null,
  hour integer not null,
  last_sent_day date,
  constraint push_slot check (slot between 1 and 4),
  constraint push_hour check (hour between 0 and 23)
);

insert into members (slot, name) values
  (1, '第一位'),
  (2, '第二位'),
  (3, '第三位'),
  (4, '第四位');
