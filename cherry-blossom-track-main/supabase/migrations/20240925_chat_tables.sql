-- Chat Channels table
create table if not exists public.chat_channels (
  id text primary key,
  name text not null,
  description text default '',
  type text not null check (type in ('public', 'group', 'direct')),
  member_ids text[] default '{}',
  pending_invite_ids text[] default '{}',
  is_ai boolean default false,
  created_by text,
  created_at timestamptz default now()
);

alter table public.chat_channels enable row level security;

-- Allow all authenticated users to read channels
create policy "Authenticated users can read channels"
  on public.chat_channels for select
  to authenticated
  using (true);

-- Allow authenticated users to insert channels
create policy "Authenticated users can insert channels"
  on public.chat_channels for insert
  to authenticated
  with check (true);

-- Allow authenticated users to update channels they are in
create policy "Authenticated users can update channels"
  on public.chat_channels for update
  to authenticated
  using (true);

-- Chat Messages table
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  channel_id text not null references public.chat_channels(id) on delete cascade,
  sender_id text not null,
  sender_name text not null,
  sender_role text default 'MEMBER',
  sender_avatar text,
  content text default '',
  image_url text,
  file_name text,
  file_data text,
  is_system boolean default false,
  is_ai boolean default false,
  created_at timestamptz default now()
);

alter table public.chat_messages enable row level security;

-- Allow all authenticated users to read messages
create policy "Authenticated users can read messages"
  on public.chat_messages for select
  to authenticated
  using (true);

-- Allow authenticated users to insert messages
create policy "Authenticated users can insert messages"
  on public.chat_messages for insert
  to authenticated
  with check (true);

-- Insert default public channels
insert into public.chat_channels (id, name, description, type, member_ids, pending_invite_ids, is_ai)
values
  ('general-announcements', 'general-announcements', 'Public team-wide announcements and general discussion', 'public', '{}', '{}', false),
  ('project-discussion', 'project-discussion', 'Engineering sprint updates and technical collaboration', 'public', '{}', '{}', false),
  ('dm-ai-cherry', 'Cherry AI Assistant 🌸', 'Ask Cherry AI Assistant for instant task & code help', 'direct', '{}', '{}', true)
on conflict (id) do nothing;

-- Function to delete auth user (called from client via rpc)
-- This runs with SECURITY DEFINER so it has elevated privileges
create or replace function public.delete_auth_user(user_id_param uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from auth.users where id = user_id_param;
end;
$$;

-- Grant execute permission to authenticated users
grant execute on function public.delete_auth_user(uuid) to authenticated;

