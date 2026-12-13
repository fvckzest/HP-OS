-- A provisional order owns capacity but has no delivery destination.
alter table hpos.orders
  alter column buyer_id drop not null,
  alter column buyer_name drop not null,
  alter column delivery_email drop not null,
  alter column checkout_identity drop not null,
  add constraint complete_checkout_identity check (
    (buyer_id is not null and buyer_name is not null and delivery_email is not null and checkout_identity is not null)
    or (buyer_id is null and buyer_name is null and delivery_email is null and checkout_identity is null
        and issuance_status = 'not_started' and delivery_status = 'not_sent')
  );
