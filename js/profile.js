(() => {
  'use strict';
  const MAX = 5 * 1024 * 1024;
  const TYPES = new Set(['image/jpeg','image/png','image/webp','image/gif']);
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const message = (text, error=false) => {
    const el = $('profileMessage'); if (!el) return;
    el.textContent = text; el.hidden = false; el.className = `profile-message ${error ? 'error' : 'success'}`;
  };
  async function client(){ return window.SF_SUPABASE || null; }
  async function load(){
    const s = await client(); if (!s) return;
    const {data:{user}} = await s.auth.getUser();
    if (!user) { $('profileEditor').hidden = true; return; }
    const {data:p,error} = await s.from('profiles').select('display_name,username,phone,country_code,city,bio,avatar_url,role').eq('id',user.id).maybeSingle();
    if (error) { message(error.message,true); return; }
    const name = p?.display_name || user.user_metadata?.name || user.email?.split('@')[0] || 'My Profile';
    $('profileName').textContent = name; $('profileEmail').textContent = user.email || '';
    if (p?.avatar_url) { $('profileAvatar').src = p.avatar_url; $('avatarPreview').src = p.avatar_url; }
    $('editName').value = name; $('editUsername').value = p?.username || '';
    $('editPhone').value = p?.phone || ''; $('editCountry').value = p?.country_code || 'BD';
    $('editCity').value = p?.city || ''; $('editBio').value = p?.bio || '';
    $('profileRole').textContent = p?.role === 'admin' ? 'Administrator' : 'Member';
    $('adminProfileCard').hidden = p?.role !== 'admin';
  }
  async function upload(){
    const file = $('avatarFile')?.files?.[0]; if (!file) return null;
    if (!TYPES.has(file.type)) throw new Error('Please choose JPG, PNG, WEBP or GIF.');
    if (file.size > MAX) throw new Error('Profile picture must be 5 MB or smaller.');
    const s = await client(); const {data:{user}} = await s.auth.getUser();
    if (!user) throw new Error('Please sign in first.');
    const ext = ({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'})[file.type];
    const path = `${user.id}/avatar-${Date.now()}.${ext}`;
    const {error} = await s.storage.from('avatars').upload(path,file,{upsert:false,contentType:file.type,cacheControl:'3600'});
    if (error) throw error;
    const {data:pub} = s.storage.from('avatars').getPublicUrl(path);
    return {path,url:pub.publicUrl};
  }
  async function save(){
    const s = await client(); if (!s) throw new Error('Supabase is not connected.');
    const {data:{user}} = await s.auth.getUser(); if (!user) throw new Error('Please sign in first.');
    const name = $('editName').value.trim(); if (name.length < 2) throw new Error('Name must contain at least 2 characters.');
    $('saveProfile').disabled = true; message('Saving profile…');
    let avatar = null;
    try {
      avatar = await upload();
      const {error} = await s.rpc('update_my_profile',{p_display_name:name,p_username:$('editUsername').value.trim()||null,p_phone:$('editPhone').value.trim()||null,p_country_code:$('editCountry').value.trim().toUpperCase()||'BD',p_city:$('editCity').value.trim()||null,p_bio:$('editBio').value.trim()||null,p_avatar_url:avatar?.url||null});
      if (error) { if (avatar?.path) await s.storage.from('avatars').remove([avatar.path]).catch(()=>{}); throw error; }
      await s.auth.updateUser({data:{name,avatar_url:avatar?.url || undefined}});
      $('avatarFile').value = '';
      if (avatar) $('profileAvatar').src = avatar.url;
      $('profileName').textContent = name;
      localStorage.removeItem('ULMFlix_current_user'); localStorage.removeItem('ULMFlix_user');
      if (window.SFAuth?.current) await window.SFAuth.current();
      message('Profile saved successfully.');
    } finally { $('saveProfile').disabled = false; }
  }
  document.addEventListener('DOMContentLoaded',()=>{
    $('avatarFile')?.addEventListener('change',e=>{ const f=e.target.files?.[0]; if(f && f.size<=MAX && TYPES.has(f.type)) $('profileAvatar').src=URL.createObjectURL(f); $('avatarPreview').src=$('profileAvatar').src; });
    $('profileForm')?.addEventListener('submit',e=>{e.preventDefault();save().catch(err=>message(err.message||'Could not save profile.',true));});
    load().catch(err=>message(err.message||'Could not load profile.',true));
  });
})();
