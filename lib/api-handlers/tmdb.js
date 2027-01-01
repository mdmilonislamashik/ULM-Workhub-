const { json } = require('./_supabase');
module.exports = async (req,res)=>{
  try {
    if(req.method !== 'GET') return json(res,405,{error:'Method not allowed'});
    const key = process.env.TMDB_API_KEY;
    if(!key) return json(res,503,{error:'TMDB_API_KEY is not configured in Vercel Environment Variables.'});
    const type = String(req.query?.type || 'trending');
    const page = Math.max(1, Number(req.query?.page || 1));
    const q = String(req.query?.q || '').trim();
    let path = type === 'search' ? `/search/multi?query=${encodeURIComponent(q)}&include_adult=false&language=en-US&page=${page}` : `/trending/movie/week?language=en-US&page=${page}`;
    if(type==='popular') path=`/movie/popular?language=en-US&page=${page}`;
    if(type==='now_playing') path=`/movie/now_playing?language=en-US&page=${page}`;
    if(type==='upcoming') path=`/movie/upcoming?language=en-US&page=${page}`;
    if(type==='top_rated') path=`/movie/top_rated?language=en-US&page=${page}`;
    if(type==='details') path=`/movie/${encodeURIComponent(req.query?.id||'')}?language=en-US&append_to_response=videos,credits`;
    const r=await fetch(`https://api.themoviedb.org/3${path}`,{headers:{Authorization:`Bearer ${key}`,Accept:'application/json'}});
    const data=await r.json(); return json(res,r.status,data);
  } catch(e){ return json(res,500,{error:e.message||'TMDB proxy failed'}); }
};
