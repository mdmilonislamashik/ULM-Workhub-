-- ULM WorkHub v27: Professional Support Center
-- Run AFTER the existing production migrations.
create table if not exists public.support_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid references auth.users(id) on delete set null,
 ticket_code text unique not null,
 category text not null default 'General',
 subject text not null,
 description text not null,
 phone text,
 whatsapp text,
 file_path text,
 file_name text,
 file_link text,
 status text not null default 'open' check(status in ('open','in_review','waiting_user','resolved','closed')),
 admin_note text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists support_requests_user_idx on public.support_requests(user_id,created_at desc);
create index if not exists support_requests_status_idx on public.support_requests(status,created_at desc);
alter table public.support_requests enable row level security;

drop policy if exists "support_select_own_or_admin" on public.support_requests;
create policy "support_select_own_or_admin" on public.support_requests for select to authenticated
using (user_id=auth.uid() or public.is_admin());

drop policy if exists "support_insert_own" on public.support_requests;
create policy "support_insert_own" on public.support_requests for insert to authenticated
with check (user_id=auth.uid());

drop policy if exists "support_admin_update" on public.support_requests;
create policy "support_admin_update" on public.support_requests for update to authenticated
using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets(id,name,public)
values ('support-attachments','support-attachments',false)
on conflict (id) do update set public=false;

drop policy if exists "support_attachment_insert_own" on storage.objects;
create policy "support_attachment_insert_own" on storage.objects for insert to authenticated
with check (bucket_id='support-attachments' and split_part(name,'/',1)=auth.uid()::text);

drop policy if exists "support_attachment_select_own_or_admin" on storage.objects;
create policy "support_attachment_select_own_or_admin" on storage.objects for select to authenticated
using (bucket_id='support-attachments' and (split_part(name,'/',1)=auth.uid()::text or public.is_admin()));

create or replace function public.create_support_request(
 p_category text,p_subject text,p_description text,p_phone text default null,
 p_whatsapp text default null,p_file_path text default null,p_file_name text default null,p_file_link text default null)
returns public.support_requests
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); r public.support_requests; code text;
begin
 if u is null then raise exception 'Authentication required'; end if;
 if length(trim(coalesce(p_subject,'')))<3 then raise exception 'Subject is required'; end if;
 if length(trim(coalesce(p_description,'')))<5 then raise exception 'Please describe the problem'; end if;
 code:='SUP-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
 insert into public.support_requests(user_id,ticket_code,category,subject,description,phone,whatsapp,file_path,file_name,file_link)
 values(u,code,left(trim(coalesce(p_category,'General')),80),left(trim(p_subject),180),left(trim(p_description),8000),
 left(trim(coalesce(p_phone,'')),40),left(trim(coalesce(p_whatsapp,'')),40),left(trim(coalesce(p_file_path,'')),500),
 left(trim(coalesce(p_file_name,'')),255),left(trim(coalesce(p_file_link,'')),1000))
 returning * into r;
 return r;
end $$;
revoke all on function public.create_support_request(text,text,text,text,text,text,text,text) from public;
grant execute on function public.create_support_request(text,text,text,text,text,text,text,text) to authenticated;
