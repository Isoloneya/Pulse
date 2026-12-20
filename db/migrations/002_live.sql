create table pulse.revisions(
 owner_id text primary key,
 revision uuid not null default gen_random_uuid()
);
revoke all on pulse.revisions from public,pulse_member;
create function pulse.invalidate() returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare principal text;
begin
 principal=case when tg_op='DELETE' then old.owner_id else new.owner_id end;
 insert into pulse.revisions(owner_id) values(principal)
 on conflict(owner_id) do update set revision=gen_random_uuid();
 return null;
end $$;
revoke all on function pulse.invalidate() from public;
create trigger monitor_refresh after insert or update of last_checked_at,state,name or delete on pulse.monitors for each row execute function pulse.invalidate();
create trigger layout_refresh after insert or update or delete on pulse.dashboards for each row execute function pulse.invalidate();
create trigger rule_refresh after insert or update or delete on pulse.alert_rules for each row execute function pulse.invalidate();
create trigger page_refresh after insert or update or delete on pulse.status_pages for each row execute function pulse.invalidate();
