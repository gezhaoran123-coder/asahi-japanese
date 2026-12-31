-- Public entry point for the static site. Only ciphertext is persisted.
-- One row per calendar day plus small records for the plan, collections and practice.
begin;
create schema if not exists asahi_private;
revoke all on schema asahi_private from public, anon, authenticated;
create table if not exists asahi_private.vaults (
  access_hash bytea primary key,
  topic text not null,
  revision bigint not null default 0,
  size_bytes bigint not null default 0,
  changed_at timestamptz not null default now()
);
create table if not exists asahi_private.items (
  owner_hash bytea not null references asahi_private.vaults(access_hash) on delete cascade,
  slot text not null,
  revision bigint not null,
  body text not null,
  primary key (owner_hash,slot)
);
create unique index if not exists asahi_revision_idx on asahi_private.items(owner_hash,revision);
alter table asahi_private.vaults enable row level security;
alter table asahi_private.items enable row level security;
revoke all on asahi_private.vaults, asahi_private.items from public, anon, authenticated;

-- The RPC takes a 256-bit capability in the POST body, never an identity provided
-- in a URL. The private schema is not exposed to PostgREST. RLS also scopes every
-- table operation to the transaction's capability, including ON CONFLICT updates.
grant usage on schema asahi_private to anon;
grant select,insert,update on asahi_private.vaults, asahi_private.items to anon;
drop policy if exists device_vault on asahi_private.vaults;
create policy device_vault on asahi_private.vaults to anon
  using (access_hash=decode(nullif((select current_setting('asahi.device_hash',true)),''),'hex'))
  with check (access_hash=decode(nullif((select current_setting('asahi.device_hash',true)),''),'hex'));
drop policy if exists device_items on asahi_private.items;
create policy device_items on asahi_private.items to anon
  using (owner_hash=decode(nullif((select current_setting('asahi.device_hash',true)),''),'hex'))
  with check (owner_hash=decode(nullif((select current_setting('asahi.device_hash',true)),''),'hex'));

create or replace function public.asahi_exchange (
  p_access text, p_since bigint, p_changes jsonb, p_create boolean, p_topic text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  identity_hash bytea;
  state asahi_private.vaults%rowtype;
  entry jsonb;
  item record;
  prior_size bigint;
  used_bytes bigint := 0;
  output jsonb := '[]'::jsonb;
  last_sent bigint := p_since;
  writing boolean;
begin
  if p_access is null or p_access !~ '^[A-Za-z0-9_-]{43}$'
     or p_topic is null or p_topic !~ '^[A-Za-z0-9_-]{43}$'
     or p_since is null or p_since < 0 or p_create is null
     or jsonb_typeof(p_changes) is distinct from 'array' then
     return jsonb_build_object('error','invalid');
  end if;
  writing := jsonb_array_length(p_changes)>0;
  if jsonb_array_length(p_changes)>32 or octet_length(p_changes::text)>2000000 then
    return jsonb_build_object('error','large');
  end if;
  for entry in select * from jsonb_array_elements(p_changes) loop
    if jsonb_typeof(entry->'slot') is distinct from 'string'
       or (entry->>'slot') !~ '^[A-Za-z0-9_-]{43}$'
       or jsonb_typeof(entry->'body') is distinct from 'string'
       or octet_length(entry->>'body') not between 40 and 1700000
       or (entry->>'body') !~ '^[A-Za-z0-9_-]+$' then
       return jsonb_build_object('error','invalid');
    end if;
  end loop;
  identity_hash := sha256(convert_to(p_access,'UTF8'));
  perform set_config('asahi.device_hash',encode(identity_hash,'hex'),true);
  if p_create then
    if p_since<>0 or not writing then return jsonb_build_object('error','invalid');end if;
    insert into asahi_private.vaults(access_hash,topic) values(identity_hash,p_topic)
      on conflict do nothing;
  end if;
  if writing then
    select * into state from asahi_private.vaults where access_hash=identity_hash for update;
  else
    select * into state from asahi_private.vaults where access_hash=identity_hash;
  end if;
  if state.access_hash is null or state.topic<>p_topic then return jsonb_build_object('error','missing');end if;
  if p_since>state.revision then return jsonb_build_object('error','revision');end if;

  if writing and p_since=state.revision then
    for entry in select * from jsonb_array_elements(p_changes) loop
      select octet_length(i.body) into prior_size from asahi_private.items i
        where i.owner_hash=identity_hash and i.slot=entry->>'slot';
      state.revision := state.revision+1;
      state.size_bytes := state.size_bytes+octet_length(entry->>'body')-coalesce(prior_size,0);
      if state.size_bytes>60000000 then raise exception 'vault storage limit exceeded' using errcode='P0001';end if;
      insert into asahi_private.items(owner_hash,slot,revision,body)
        values(identity_hash,entry->>'slot',state.revision,entry->>'body')
        on conflict(owner_hash,slot) do update set revision=excluded.revision,body=excluded.body;
    end loop;
    update asahi_private.vaults set revision=state.revision, size_bytes=state.size_bytes, changed_at=now()
      where access_hash=identity_hash;
    -- The client broadcasts a wake-up signal only after this transaction succeeds.
    return jsonb_build_object('ok',true,'rev',state.revision,'next',state.revision,'items',output);
  end if;
  -- A mismatched revision is a read. The device merges pending field changes and retries.
  for item in select i.slot,i.body,i.revision from asahi_private.items i
    where i.owner_hash=identity_hash and i.revision>p_since and i.revision<=state.revision
    order by i.revision limit 64 loop
    exit when used_bytes>0 and used_bytes+octet_length(item.body)>1900000;
    used_bytes := used_bytes + octet_length(item.body);
    last_sent := item.revision;
    output := output||jsonb_build_array(jsonb_build_object('slot',item.slot,'body',item.body));
  end loop;
  return jsonb_build_object('ok',false,'rev',state.revision,'next',last_sent,'items',output);
end;
$$;
revoke all on function public.asahi_exchange(text,bigint,jsonb,boolean,text) from public, authenticated;
grant execute on function public.asahi_exchange(text,bigint,jsonb,boolean,text) to anon;
notify pgrst,'reload schema';
commit;
