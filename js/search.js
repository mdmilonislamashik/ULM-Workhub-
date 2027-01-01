document.addEventListener('DOMContentLoaded',()=>{
  const input=document.getElementById('searchInput'), grid=document.getElementById('searchGrid'), suggestions=document.getElementById('suggestions'), status=document.getElementById('searchStatus');
  if(!input||!grid)return;
  let timer=0,request=0,filter='all',cache=[];
  const img=x=>x?.poster_path?`https://image.tmdb.org/t/p/w185${x.poster_path}`:(x?.poster_url||'');
  const title=x=>x?.title||x?.name||'Untitled';
  function render(items){ if(!items.length){grid.innerHTML='<div class="empty">No results found. Try another title, actor or genre.</div>';return;} if(window.SFComponents?.render){SFComponents.render('searchGrid',items.slice(0,24));return;} grid.innerHTML=items.slice(0,24).map(x=>`<article class="movie-card"><img src="${img(x)}" alt=""><h3>${title(x)}</h3></article>`).join(''); }
  function suggest(items){ cache=items; suggestions.innerHTML=items.slice(0,7).map((x,i)=>`<div class="suggestion" data-i="${i}"><img src="${img(x)}" alt=""><div><strong>${title(x)}</strong><small>${x.media_type||'movie'} ${x.release_date||x.first_air_date||''}</small></div></div>`).join(''); suggestions.classList.toggle('show',items.length>0); }
  async function search(q){const id=++request;status.textContent='Searching…';try{let data;if(window.SF?.search)data=await SF.search(q,1);else {const r=await fetch(`/api/tmdb?type=search&q=${encodeURIComponent(q)}`);data=await r.json();} if(id!==request)return;let items=(data.results||[]).filter(x=>filter==='all'||x.media_type===filter||(!x.media_type&&filter==='movie'));status.textContent=`${items.length} result${items.length===1?'':'s'} for “${q}”`;render(items);suggest(items);}catch(e){if(id===request){status.textContent=e.message||'Search failed';grid.innerHTML='<div class="empty">Search service is temporarily unavailable.</div>';}}}
  input.addEventListener('input',()=>{clearTimeout(timer);const q=input.value.trim();if(q.length<2){suggestions.classList.remove('show');grid.innerHTML='';status.textContent='';return;}timer=setTimeout(()=>search(q),window.ULMFLIX_CONFIG?.SEARCH?.debounceMs||280);});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'){suggestions.classList.remove('show');search(input.value.trim());}if(e.key==='Escape')suggestions.classList.remove('show');});
  suggestions.addEventListener('click',e=>{const el=e.target.closest('.suggestion');if(!el)return;input.value=title(cache[Number(el.dataset.i)]);suggestions.classList.remove('show');search(input.value);});
  document.querySelectorAll('.search-tab').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.search-tab').forEach(x=>x.classList.remove('active'));b.classList.add('active');filter=b.dataset.type;if(input.value.trim())search(input.value.trim());}));
  document.getElementById('clearSearch')?.addEventListener('click',()=>{input.value='';grid.innerHTML='';status.textContent='';suggestions.classList.remove('show');input.focus();});
  document.addEventListener('click',e=>{if(!e.target.closest('.search-input-wrap'))suggestions.classList.remove('show');});
});
