-- ULM WorkHub Jobs hardening and saved-jobs RPC
-- Apply only after reviewing in a Supabase development branch; do not run on Production automatically.

create or replace function public.create_workhub_job(
  p_title text, p_category text, p_budget numeric, p_description text, p_deadline date default null
)
returns public.workhub_jobs
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user uuid := auth.uid();
  v_row public.workhub_jobs;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if nullif(btrim(p_title), '') is null or char_length(btrim(p_title)) < 5 or char_length(btrim(p_title)) > 180 then
    raise exception 'Job title must be between 5 and 180 characters';
  end if;
  if nullif(btrim(p_category), '') is null or char_length(btrim(p_category)) > 80 then
    raise exception 'Choose a valid job category';
  end if;
  if p_budget is null or p_budget <= 0 or p_budget > 100000000 then
    raise exception 'Budget must be greater than zero and within the allowed limit';
  end if;
  if nullif(btrim(p_description), '') is null or char_length(btrim(p_description)) < 20 or char_length(btrim(p_description)) > 5000 then
    raise exception 'Description must be between 20 and 5,000 characters';
  end if;
  if p_deadline is not null and p_deadline < current_date then
    raise exception 'Deadline cannot be in the past';
  end if;
  insert into public.workhub_jobs(owner_id,title,category,budget,description,deadline,status)
  values(v_user,btrim(p_title),btrim(p_category),round(p_budget,2),btrim(p_description),p_deadline,'published')
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.submit_workhub_job_proposal(
  p_job_id uuid, p_cover_letter text, p_proposed_budget numeric
)
returns public.workhub_job_proposals
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user uuid := auth.uid();
  v_job public.workhub_jobs;
  v_row public.workhub_job_proposals;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_job_id is null then raise exception 'Choose a valid job'; end if;
  if nullif(btrim(p_cover_letter), '') is null or char_length(btrim(p_cover_letter)) < 20 or char_length(btrim(p_cover_letter)) > 5000 then
    raise exception 'Proposal must be between 20 and 5,000 characters';
  end if;
  if p_proposed_budget is null or p_proposed_budget <= 0 or p_proposed_budget > 100000000 then
    raise exception 'Enter a valid proposed budget';
  end if;
  select * into v_job from public.workhub_jobs
  where id=p_job_id and status='published' and (deadline is null or deadline >= current_date);
  if not found then raise exception 'Job is not available or its deadline has passed'; end if;
  if v_job.owner_id=v_user then raise exception 'You cannot apply to your own job'; end if;
  insert into public.workhub_job_proposals(job_id,applicant_id,cover_letter,proposed_budget)
  values(v_job.id,v_user,btrim(p_cover_letter),round(p_proposed_budget,2))
  on conflict(job_id,applicant_id) do update
    set cover_letter=excluded.cover_letter,proposed_budget=excluded.proposed_budget,status='submitted',updated_at=now()
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.toggle_workhub_job_save(p_job_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user uuid := auth.uid();
  v_exists boolean;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_job_id is null or not exists (
    select 1 from public.workhub_jobs
    where id=p_job_id and status='published' and (deadline is null or deadline >= current_date)
  ) then raise exception 'Job is not available'; end if;
  select exists(select 1 from public.workhub_job_saves where user_id=v_user and job_id=p_job_id) into v_exists;
  if v_exists then
    delete from public.workhub_job_saves where user_id=v_user and job_id=p_job_id;
    return false;
  end if;
  insert into public.workhub_job_saves(user_id,job_id) values(v_user,p_job_id)
  on conflict(user_id,job_id) do nothing;
  return true;
end;
$$;

create or replace function public.list_my_saved_workhub_jobs()
returns setof public.workhub_jobs
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select j.*
  from public.workhub_jobs j
  join public.workhub_job_saves s on s.job_id=j.id
  where s.user_id=auth.uid()
    and auth.uid() is not null
    and j.status='published'
    and (j.deadline is null or j.deadline >= current_date)
  order by s.created_at desc;
$$;

revoke all on function public.create_workhub_job(text,text,numeric,text,date) from public, anon;
revoke all on function public.submit_workhub_job_proposal(uuid,text,numeric) from public, anon;
revoke all on function public.toggle_workhub_job_save(uuid) from public, anon;
revoke all on function public.list_my_saved_workhub_jobs() from public, anon;
grant execute on function public.create_workhub_job(text,text,numeric,text,date) to authenticated;
grant execute on function public.submit_workhub_job_proposal(uuid,text,numeric) to authenticated;
grant execute on function public.toggle_workhub_job_save(uuid) to authenticated;
grant execute on function public.list_my_saved_workhub_jobs() to authenticated;

-- Exclude expired jobs from the public opportunity feed.
create or replace function public.list_workhub_jobs(p_search text default null, p_sort text default 'new')
returns setof public.workhub_jobs
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select j.*
  from public.workhub_jobs j
  where j.status='published'
    and (j.deadline is null or j.deadline >= current_date)
    and (
      nullif(btrim(p_search),'') is null
      or j.title ilike '%' || btrim(p_search) || '%'
      or j.category ilike '%' || btrim(p_search) || '%'
      or j.description ilike '%' || btrim(p_search) || '%'
    )
  order by
    case when p_sort='budget_desc' then j.budget end desc nulls last,
    case when p_sort='new' then j.created_at end desc nulls last,
    j.created_at desc;
$$;

revoke all on function public.list_workhub_jobs(text,text) from public, anon;
grant execute on function public.list_workhub_jobs(text,text) to authenticated;
