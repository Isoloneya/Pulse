create schema pulse;
create role pulse_member nologin;
grant pulse_member to current_user;
grant usage on schema pulse to pulse_member;
set search_path = pulse, public;
create function owner() returns text language sql stable as $$ select current_setting('pulse.owner', true) $$;
create table monitors(
 id uuid primary key default gen_random_uuid(), owner_id text not null default pulse.owner(),
 name text not null check(char_length(trim(name)) between 2 and 60),
 url text not null check(url ~ '^https?://' and length(url)<=2048),
 method text not null check(method in ('GET','HEAD')),
 expected_status int not null check(expected_status between 100 and 599),
 interval_sec int not null check(interval_sec between 60 and 86400),
 timeout_ms int not null check(timeout_ms between 500 and 30000),
 state text not null default 'pending' check(state in ('pending','up','down','slow','paused')),
 last_checked_at timestamptz, due_at timestamptz not null default now(),
 lease uuid, failures int not null default 0, created_at timestamptz not null default now(),
 unique(owner_id,id)
);
create function enforce_limit() returns trigger language plpgsql set search_path=pulse,pg_temp as $$
begin
 perform pg_advisory_xact_lock(hashtext(new.owner_id));
 if (select count(*) from monitors where owner_id=new.owner_id)>=10 then raise exception 'monitor_limit'; end if;
 return new;
end $$;
create trigger monitor_limit before insert on monitors for each row execute function enforce_limit();
create table checks(
 id bigint generated always as identity primary key, monitor_id uuid not null references monitors on delete cascade,
 checked_at timestamptz not null default now(), status_code int, latency_ms int not null check(latency_ms>=0),
 ok boolean not null, error varchar(200)
);
create index check_history on checks(monitor_id,checked_at desc);
create index retention on checks(checked_at);
create table incidents(
 id uuid primary key default gen_random_uuid(), monitor_id uuid not null references monitors on delete cascade,
 started_at timestamptz not null default now(), resolved_at timestamptz, failures int not null, reason text not null
);
create unique index one_active on incidents(monitor_id) where resolved_at is null;
create table alert_channels(
 id uuid primary key default gen_random_uuid(), owner_id text not null default pulse.owner(),
 kind text not null check(kind in ('email','telegram')), target varchar(254) not null,
 unique(owner_id,id)
);
create table alert_rules(
 id uuid primary key default gen_random_uuid(), owner_id text not null default pulse.owner(), monitor_id uuid not null unique,
 channel uuid not null unique, failures_in_row int not null check(failures_in_row between 1 and 20),
 latency_ms int check(latency_ms between 1 and 30000),
 foreign key(owner_id,monitor_id) references monitors(owner_id,id) on delete cascade,
 foreign key(owner_id,channel) references alert_channels(owner_id,id) on delete cascade
);
create table notifications(
 id uuid primary key default gen_random_uuid(), incident_id uuid references incidents on delete cascade,
 channel uuid references alert_channels on delete cascade, message text not null, attempts int not null default 0,
 status text not null default 'очікує', due_at timestamptz default now(), created_at timestamptz default now()
);
create table dashboards(owner_id text primary key default pulse.owner(),layout jsonb not null check(jsonb_typeof(layout)='array'));
create table status_pages(
 id uuid primary key default gen_random_uuid(),owner_id text not null default pulse.owner(),
 slug varchar(60) not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'), title text not null check(char_length(trim(title)) between 2 and 60),
 published boolean not null default false,unique(owner_id,id)
);
create table status_page_monitors(
 owner_id text not null default pulse.owner(),status_page_id uuid,monitor_id uuid,
 primary key(status_page_id,monitor_id),
 foreign key(owner_id,status_page_id) references status_pages(owner_id,id) on delete cascade,
 foreign key(owner_id,monitor_id) references monitors(owner_id,id) on delete cascade
);
create table throttle(key text primary key, hits int not null default 1, expires timestamptz not null);
create table scheduler(id boolean primary key check(id),token uuid, wake_at timestamptz);
insert into scheduler(id) values(true);
do $$
declare t text;
begin
 foreach t in array array['monitors','alert_rules','alert_channels','dashboards','status_pages','status_page_monitors'] loop
 execute format('alter table pulse.%I enable row level security',t);
 execute format('create policy owned on pulse.%I for all to pulse_member using(owner_id=pulse.owner()) with check(owner_id=pulse.owner())',t);
 execute format('grant select,insert,update,delete on pulse.%I to pulse_member',t);
 end loop;
end $$;
alter table checks enable row level security;
alter table incidents enable row level security;
alter table notifications enable row level security;
create policy owned on checks for select to pulse_member using(monitor_id in (select id from pulse.monitors));
create policy owned on incidents for select to pulse_member using(monitor_id in (select id from pulse.monitors));
create policy owned on notifications for select to pulse_member using(incident_id in (select id from pulse.incidents));
grant select on checks,incidents,notifications to pulse_member;
create function uptime_summary(mid uuid, since_at timestamptz, until_at timestamptz)
returns numeric language sql stable set search_path=pulse,pg_temp as $$
 select round(avg(ok::int)*100,2) from checks where monitor_id=mid and checked_at between since_at and until_at
$$;
create function bars(mid uuid, bucket interval) returns jsonb language sql stable set search_path=pulse,pg_temp as $$
 with rates as (select floor(extract(epoch from (now()-checked_at))/extract(epoch from bucket)) i,
 round(avg(ok::int)*100,2) rate from checks where monitor_id=mid and checked_at>now()-bucket*48 group by 1)
 select jsonb_agg(rate order by n desc) from generate_series(0,47)n left join rates on i=n
$$;
create function public_status(page_slug text) returns jsonb language sql stable set search_path=pulse,pg_temp as $$
 select jsonb_build_object('title',p.title,'services',coalesce((select jsonb_agg(jsonb_build_object(
 'name',m.name,'state',m.state,'uptime',uptime_summary(m.id,now()-interval '24 hours',now()),'bars',bars(m.id,'30 minutes')) order by m.created_at)
 from monitors m join status_page_monitors s on s.monitor_id=m.id where s.status_page_id=p.id),'[]'::jsonb))
 from status_pages p where p.slug=page_slug and p.published
$$;
revoke all on function public_status(text) from public;
reset search_path;
