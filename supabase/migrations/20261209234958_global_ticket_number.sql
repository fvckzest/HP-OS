-- ALTER TABLE holds an exclusive lock until the migration commits, so issuance
-- cannot interleave with the historical backfill or sequence initialization.
alter table hpos.tickets add column ticket_number bigint;

-- issued_at is recorded at insertion, not transaction commit. Ties and
-- concurrent transactions cannot establish an exact historical issue order.
with historical as (
  select id, row_number() over (order by issued_at, created_at, id) as number
  from hpos.tickets
)
update hpos.tickets ticket
set ticket_number = historical.number
from historical
where ticket.id = historical.id;

alter table hpos.tickets
  alter column ticket_number set not null,
  add constraint tickets_ticket_number_positive check (ticket_number > 0),
  add constraint tickets_ticket_number_unique unique (ticket_number),
  alter column ticket_number add generated always as identity;

select setval(
  pg_get_serial_sequence('hpos.tickets', 'ticket_number'),
  coalesce((select max(ticket_number) from hpos.tickets), 1),
  exists (select 1 from hpos.tickets)
);

create function hpos.prevent_ticket_number_change() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.ticket_number is distinct from old.ticket_number then
    raise exception 'A ticket number cannot be changed';
  end if;
  return new;
end;
$$;

create trigger tickets_ticket_number_immutable
before update on hpos.tickets
for each row execute function hpos.prevent_ticket_number_change();

comment on column hpos.tickets.ticket_number is
  'Permanent global sequence identifier. Gaps are expected; it is not a count or proof of exact issue order.';
