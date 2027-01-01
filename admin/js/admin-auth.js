(async()=>{
  const supabase=window.SF_SUPABASE;
  const goLogin=()=>location.replace('../login.html?redirect='+encodeURIComponent(location.pathname+location.search));
  const deny=(title,detail)=>{document.body.innerHTML='<main style="max-width:720px;margin:10vh auto;padding:32px;font-family:system-ui"><h1>'+title+'</h1><p style="line-height:1.6">'+detail+'</p><p><a href="../index.html">Back to ULM WorkHub</a></p></main>';};
  if(!supabase){deny('Supabase is not connected','The admin security layer could not initialize. Check js/supabase-config.js and reload.');return;}
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if(userError||!user){goLogin();return;}

  // Keep authorization compatible with both the v20 profile schema and the
  // newer v36 schema. The security decision is still based on profiles.role.
  const {data:profile,error:profileError}=await supabase
    .from('profiles')
    .select('role,display_name,avatar_url')
    .eq('id',user.id).maybeSingle();

  if(profileError){
    deny('Admin profile could not be loaded',
      'Your Auth account is signed in, but the WorkHub profile could not be read. Run the latest profile repair migration in supabase/migrations/20260812000013_workhub_admin_profile_repair.sql. Database error: '+(profileError.message||'unknown error'));
    return;
  }
  if(!profile){
    deny('Profile not found','Your Auth account is valid, but no WorkHub profile exists yet. Run the latest profile repair migration, then sign out and sign in again.');
    return;
  }
  if(profile.role!=='admin'){
    deny('Access denied','You are signed in as '+(user.email||'this account')+', but this account is not a WorkHub administrator. The admin panel only accepts accounts whose public.profiles.role is admin.');
    return;
  }

  // If the newer account_status column exists, require an active account.
  // If an older/v20 database does not have that column, role=admin remains
  // the authorization source instead of blocking the owner with a schema error.
  try{
    const {data:statusRow,error:statusError}=await supabase
      .from('profiles').select('account_status').eq('id',user.id).maybeSingle();
    if(!statusError && statusRow && statusRow.account_status && statusRow.account_status!=='active'){
      deny('Admin account is inactive','Your account has the admin role, but account_status is not active. Restore the account to active in the secured admin/database workflow.');
      return;
    }
  }catch(_){}

  window.SF_ADMIN_USER={...user,profile};
  document.documentElement.classList.add('admin-ready');
})();