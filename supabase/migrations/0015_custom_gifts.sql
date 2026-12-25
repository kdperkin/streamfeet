-- Custom gift line-up, $1 to $500. Art lives in public/gifts/<id>.svg, so gifts no longer need an emoji.
-- send_gift() charges the price in this table and gives the creator 80% (Streamfeet keeps 20%); that is unchanged.
-- Safe to run more than once. Keep in step with GIFTS in lib/types.ts.
alter table public.gift_catalog alter column emoji drop not null;

insert into public.gift_catalog (id, name, price_cents) values
  ('rose', 'Rose', 100),
  ('polish', 'Nail Polish', 300),
  ('toering', 'Toe Ring', 500),
  ('heels', 'Heels', 1000),
  ('anklet', 'Charm Anklet', 1500),
  ('crown', 'Crown', 2500),
  ('champagne', 'Champagne', 5000),
  ('diamond', 'Diamond', 10000),
  ('handbag', 'Designer Bag', 15000),
  ('sportscar', 'Sports Car', 25000),
  ('yacht', 'Yacht', 35000),
  ('jet', 'Private Jet', 50000)
on conflict (id) do update set name = excluded.name, price_cents = excluded.price_cents;

update public.gift_catalog set emoji = null;
