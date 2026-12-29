-- Apply only to the isolated hpos_hosted_sandbox test database.
create table hpos.sandbox_recovery_control (
  singleton boolean primary key default true check (singleton),
  generation uuid,
  enabled boolean not null default false,
  run_id text,
  heartbeat_at timestamptz,
  last_success_at timestamptz,
  last_backlog boolean,
  last_result text
);
insert into hpos.sandbox_recovery_control (singleton) values (true);
grant select, update on hpos.sandbox_recovery_control to hpos_sandbox_api;
