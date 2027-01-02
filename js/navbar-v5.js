(() => {
"use strict";
const OWNER_EMAIL="ulmworkhub@gmail.com";
function installAuthGate(){
 const p=(location.pathname||"/").replace(/\/+$/,"")||"/";
 const publicPaths=new Set(["/","/welcome.html","/login.html","/register.html","/reset-password.html","/auth-callback.html","/privacy.html","/terms.html","/about.html","/contact.html","/dmca.html","/menu.html"]);
 if(publicPaths.has(p)||p.startsWith("/api/"))return;
 if(window.__ULM_AUTH_GATE__)return;window.__ULM_AUTH_GATE__=true;
 const style=document.createElement("style");style.textContent="html.ulm-auth-pending body{visibility:hidden!important}#ulmAuthGateLoader{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:radial-gradient(circle at 50% 38%,#17294a 0,#080e1b 56%,#050810 100%);color:#eef7ff;font-family:system-ui,sans-serif}#ulmAuthGateLoader .card{display:grid;justify-items:center;gap:13px;padding:26px 32px;border:1px solid #ffffff22;border-radius:22px;background:#101b2bdc}#ulmAuthGateLoader img{width:68px;height:68px}#ulmAuthGateLoader i{width:28px;height:28px;border:3px solid #ffffff22;border-top-color:#54dff5;border-radius:50%;animation:ulmGateSpin .75s linear infinite}@keyframes ulmGateSpin{to{transform:rotate(360deg)}}";document.head.appendChild(style);
 document.documentElement.classList.add("ulm-auth-pending");
 const loader=document.createElement("div");loader.id="ulmAuthGateLoader";loader.innerHTML='<div class="card"><img src="/assets/brand/ulm-workhub-mark.svg" alt=""><i></i><strong>ULM WORKHUB</strong><small>অ্যাকাউন্ট যাচাই হচ্ছে…</small></div>';document.documentElement.appendChild(loader);
 (async()=>{try{const ready=await authReady();if(!ready)throw new Error("Authentication service unavailable");let {data,error}=await window.SF_SUPABASE.auth.getSession();if(error&&!data?.session?.user){await new Promise(resolve=>setTimeout(resolve,900));const retry=await window.SF_SUPABASE.auth.getSession();data=retry.data;error=retry.error;}if(error&&!data?.session?.user)throw error;if(!data?.session?.user){const target=location.pathname+location.search+location.hash;let welcomeSeen=false;try{welcomeSeen=sessionStorage.getItem("ulmWelcomeSeen")==="1";}catch(e){}if(p==="/index.html"&&!welcomeSeen){location.replace("/welcome.html");return;}location.replace("/login.html?redirect="+encodeURIComponent(target));return;}loader.remove();document.documentElement.classList.remove("ulm-auth-pending");}catch(error){console.error("ULM access gate:",error);loader.innerHTML='<div class="card"><img src="/assets/brand/ulm-workhub-mark.svg" alt=""><strong>সেশন যাচাই করা যাচ্ছে না</strong><small>ইন্টারনেট সংযোগ বা Auth সার্ভিসে সাময়িক সমস্যা হতে পারে। আপনার অ্যাকাউন্ট থেকে লগআউট করা হয়নি।</small><button id="ulmAuthRetry" type="button" style="padding:10px 18px;border:0;border-radius:10px;background:#54dff5;color:#07111d;font-weight:800">আবার চেষ্টা করুন</button></div>';loader.querySelector("#ulmAuthRetry")?.addEventListener("click",()=>location.reload());}})();
}


function installPageLoader(){
 if(window.__ULM_PAGE_LOADER__)return;window.__ULM_PAGE_LOADER__=true;
 const style=document.createElement("style");style.id="ulm-page-loader-style";style.textContent=`
 #ulmPageLoader{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:radial-gradient(circle at 50% 38%,#17294a 0,#080e1b 56%,#050810 100%);opacity:0;visibility:hidden;pointer-events:none;transition:opacity .18s ease,visibility .18s ease}
 #ulmPageLoader.is-active{opacity:1;visibility:visible;pointer-events:auto}
 #ulmPageLoader .loader-card{display:grid;justify-items:center;gap:14px;padding:28px 34px;border:1px solid #ffffff1c;border-radius:24px;background:#101b2bdc;box-shadow:0 24px 80px #0009;backdrop-filter:blur(16px)}
 #ulmPageLoader img{width:68px;height:68px;filter:drop-shadow(0 8px 20px #22c8e855);animation:ulmLogoFloat 1.4s ease-in-out infinite}
 #ulmPageLoader .loader-ring{width:28px;height:28px;border:3px solid #ffffff22;border-top-color:#54dff5;border-right-color:#8d7aff;border-radius:50%;animation:ulmSpin .75s linear infinite}
 #ulmPageLoader strong{font:800 13px/1.2 system-ui,sans-serif;letter-spacing:.16em;color:#eef7ff}
 #ulmPageLoader small{font:11px system-ui,sans-serif;color:#8fa5c0}
 @keyframes ulmSpin{to{transform:rotate(360deg)}}@keyframes ulmLogoFloat{50%{transform:translateY(-4px) scale(1.03)}}
 @media(prefers-reduced-motion:reduce){#ulmPageLoader *{animation:none!important;transition:none!important}}
 `;document.head.appendChild(style);
 const overlay=document.createElement("div");overlay.id="ulmPageLoader";overlay.setAttribute("role","status");overlay.setAttribute("aria-live","polite");
 overlay.innerHTML='<div class="loader-card"><img src="/assets/brand/ulm-workhub-mark.svg" alt=""><div class="loader-ring"></div><strong>ULM WORKHUB</strong><small>Loading your workspace…</small></div>';
 (document.body||document.documentElement).appendChild(overlay);overlay.classList.add("is-active");
 let hideTimer;const show=()=>{clearTimeout(hideTimer);overlay.classList.add("is-active");};
 const hide=()=>{overlay.classList.remove("is-active");};
 window.ULMShowPageLoader=show;window.ULMHidePageLoader=hide;
 window.addEventListener("pageshow",hide);window.addEventListener("load",()=>hide());
 document.addEventListener("click",event=>{
  const link=event.target.closest("a[href]");if(!link)return;
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  if(link.target&&link.target!=="_self"||link.hasAttribute("download"))return;
  let url;try{url=new URL(link.href,location.href)}catch{return}
  if(url.origin!==location.origin||url.pathname===location.pathname&&url.search===location.search&&url.hash)return;
  show();hideTimer=setTimeout(hide,1400);
 },true);
 document.addEventListener("submit",event=>{
  const form=event.target;if(!(form instanceof HTMLFormElement))return;
  if(form.checkValidity())show();
 },true);
}

const primary=[
["Home","/index.html","⌂"],["Opportunity Center","/opportunity-center.html","🌐"],["Jobs","/jobs.html","💼"],["Earn","/earn-hub.html","💰"],
["Projects","/projects.html","📁"],["Marketplace","/marketplace.html","🛒"],["Games","/games.html","🎮"],
["Wallet","/wallet.html","💳"],["Payment Center","/payment-center.html","▣"],["Dashboard","/dashboard.html","◉"],
["Features","/features.html","✦"],["Support","/support.html","🛟"],["Code Lab","/games.html#code-lab","⌘"]
];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const path=()=>location.pathname.replace(/\/$/,"") || "/";
function loadScript(src){return new Promise((resolve,reject)=>{const url=new URL(src,document.baseURI).href;if([...document.scripts].some(s=>s.src===url))return resolve();const s=document.createElement("script");s.src=src;s.onload=resolve;s.onerror=reject;document.head.appendChild(s);});}
async function authReady(){if(window.SFAuth&&window.SF_SUPABASE)return true;try{if(!window.supabase)await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2");if(!window.ULM_WORKHUB_CONFIG&&!window.ULMFLIX_CONFIG)await loadScript("/js/config.js");if(!window.SF_SUPABASE)await loadScript("/js/supabase-client.js");if(!window.SFAuth)await loadScript("/js/auth.js");return !!(window.SFAuth&&window.SF_SUPABASE);}catch(e){console.warn("WorkHub auth unavailable",e);return false;}}
function styles(){if(document.getElementById("ulm-nav-v3"))return;const s=document.createElement("style");s.id="ulm-nav-v3";s.textContent=`
[data-site-nav] .logo{display:flex;align-items:center;gap:10px;min-width:0}
[data-site-nav] .logo-mark{width:42px;height:42px;display:block;object-fit:contain;filter:drop-shadow(0 5px 12px #20c9f455)}
[data-site-nav] .logo-copy{display:flex;flex-direction:column;line-height:1.05;white-space:nowrap}
[data-site-nav] .logo-copy strong{font-size:17px;font-weight:950;color:#f7faff}
[data-site-nav] .logo-copy em{font-style:normal;color:#54dff5}
[data-site-nav] .logo-copy small{font-size:9px;letter-spacing:.06em;color:#91a8c3;margin-top:4px}
[data-site-nav] .desktop-nav{gap:clamp(8px,1.25vw,17px);font-size:13px}
[data-site-nav] .menu-trigger{font-size:19px}
[data-site-nav] .nav-right{display:flex;align-items:center;gap:10px;flex:0 0 auto}
[data-site-nav] .ulm-search-trigger{width:42px;height:42px;border:1px solid rgba(120,190,255,.28);border-radius:12px;background:#0d1b2b;color:#effaff;font-size:25px;line-height:1;cursor:pointer;display:grid;place-items:center}
[data-site-nav] .ulm-search-panel{position:fixed;right:12px;left:auto;top:80px;z-index:2147482000;display:flex;align-items:center;gap:8px;width:min(390px,calc(100vw - 24px));max-width:calc(100vw - 24px);box-sizing:border-box;padding:10px;transform:none;margin:0;border:1px solid #29445d;border-radius:14px;background:#0b1726;box-shadow:0 18px 55px #0009}
[data-site-nav] .ulm-search-panel[hidden]{display:none}
[data-site-nav] .ulm-search-panel input{display:block;min-width:0;width:100%;max-width:100%;flex:1;box-sizing:border-box;outline:none;padding:11px 12px;border:1px solid #34506b;border-radius:9px;background:#07111d;color:#fff;font:inherit}
[data-site-nav] .ulm-search-panel button{border:0;border-radius:9px;padding:0 14px;background:#22c8df;color:#062033;font-weight:800}
[data-site-nav] .account-name{display:none!important}
[data-site-nav] .profile-fallback{width:42px;height:42px;display:grid;place-items:center;border:1px solid rgba(120,190,255,.28);border-radius:50%;background:#0d1b2b;color:#effaff;font-size:21px;text-decoration:none}
[data-site-nav] .profile-menu-button{width:42px;height:42px;padding:0;border:1px solid rgba(120,190,255,.28);border-radius:50%;background:#0d1b2b;color:#effaff;font-size:20px;display:grid;place-items:center}
[data-site-nav] .site-menu{width:min(350px,calc(100vw - 24px));max-height:min(78vh,680px);overflow:auto}
[data-site-nav] .menu-group-label{padding:12px 12px 5px;color:#7f91a8;font-size:10px;font-weight:900;letter-spacing:.14em;text-transform:uppercase}
[data-site-nav] .site-menu-links{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:9px}
[data-site-nav] .site-menu-links a{display:flex;align-items:center;gap:8px;padding:11px 9px;border-radius:10px;color:#cbd7e6;font-size:13px}
[data-site-nav] .site-menu-links a span:first-child{width:20px;text-align:center}
[data-site-nav] .site-menu-links a:hover,[data-site-nav] .site-menu-links a.active{background:#202d40;color:white}
[data-site-nav] .more-toggle{display:flex;align-items:center;justify-content:space-between;width:calc(100% - 18px);margin:4px 9px 10px;padding:12px;border:1px solid #344255;border-radius:10px;background:#151f2d;color:#eef6ff;font-weight:800}
[data-site-nav] .more-links[hidden],[data-site-nav] .site-menu[hidden]{display:none}
[data-site-nav] .more-links{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:0 9px 10px}
[data-site-nav] .more-links a{padding:10px 8px;border-radius:9px;color:#bdcadd;font-size:12px}
[data-site-nav] .more-links a:hover{background:#202d40;color:#fff}
[data-site-nav] .profile-dropdown{position:absolute;right:0;top:50px;width:250px;padding:10px;background:#111a27;border:1px solid #344255;border-radius:14px;box-shadow:0 18px 55px #0007;z-index:1200}
[data-site-nav] .profile-dropdown[hidden]{display:none}
[data-site-nav] .profile-dropdown a,[data-site-nav] .profile-dropdown button{display:block;width:100%;padding:10px;border:0;border-radius:9px;background:transparent;color:#edf5ff;text-align:left;font:inherit;cursor:pointer}
[data-site-nav] .profile-dropdown a:hover,[data-site-nav] .profile-dropdown button:hover{background:#202d40}
[data-site-nav] .account-meta{padding:8px 10px 12px;margin-bottom:6px;border-bottom:1px solid #344255;overflow-wrap:anywhere}
[data-site-nav] .account-meta small{display:block;color:#9aabc0;margin-top:4px}
[data-site-nav] .logout{color:#ff8992!important}
@media(max-width:980px){[data-site-nav] .desktop-nav{display:none}}
@media(max-width:520px){[data-site-nav] .ulm-search-panel{top:72px;right:8px;width:calc(100vw - 16px);max-width:calc(100vw - 16px)}[data-site-nav] .logo-mark{width:38px;height:38px}[data-site-nav] .logo-copy strong{font-size:15px}[data-site-nav] .logo-copy small{font-size:8px}[data-site-nav] .site-menu{right:3%;top:68px}[data-site-nav] .nav-right{gap:6px}[data-site-nav] .ulm-search-trigger{width:38px;height:38px}[data-site-nav] .menu-trigger{width:38px;height:38px}}
`;document.head.appendChild(s);}
function build(){installPageLoader();const nav=document.querySelector("[data-site-nav]");if(!nav||nav.dataset.ready==="3")return;nav.dataset.ready="3";styles();const p=path();const link=([label,href,icon])=>'<a class="'+(p===href||(href!=="/"&&p.endsWith(href))?"active":"")+'" href="'+href+'"><span>'+icon+'</span><span>'+label+'</span></a>';
nav.innerHTML='<a class="logo" href="/index.html" aria-label="ULM WorkHub home"><img class="logo-mark" src="/assets/brand/ulm-workhub-mark.svg" alt="" width="42" height="42"><span class="logo-copy"><strong>ULM <em>WorkHub</em></strong></span></a><div class="desktop-nav">'+primary.slice(0,7).map(x=>'<a class="'+(p===x[1]||(x[1]!=="/"&&p.endsWith(x[1]))?"active":"")+'" href="'+x[1]+'">'+x[2]+' '+x[0]+'</a>').join("")+'</div><div class="nav-right"><button class="ulm-search-trigger" id="ulmSearchTrigger" type="button" aria-label="Search" aria-expanded="false">⌕</button><div id="navAuth"><a class="profile-fallback" href="/index.html" aria-label="Go to homepage to sign in">👤</a></div><button class="menu-trigger" id="menuTrigger" type="button" aria-label="Open menu" aria-expanded="false">☰</button></div><form class="ulm-search-panel" id="ulmSearchPanel" action="/marketplace.html" method="get" hidden><input name="q" type="search" placeholder="Search jobs, services and products…" aria-label="Search WorkHub"><button type="submit">Search</button></form><div class="site-menu" id="siteMenu" hidden><div class="site-menu-head"><b>Explore WorkHub</b><button class="menu-close" id="menuClose" type="button" aria-label="Close menu">×</button></div><div class="menu-group-label">WorkHub workspace</div><div class="site-menu-links">'+primary.map(link).join("")+'</div><div class="menu-group-label">Account & help</div><div class="site-menu-links"><a href="/privacy.html"><span>🔒</span><span>Privacy</span></a><a href="/terms.html"><span>📄</span><span>Terms</span></a></div></div>';
const menu=nav.querySelector("#siteMenu"),trigger=nav.querySelector("#menuTrigger"),searchTrigger=nav.querySelector("#ulmSearchTrigger"),searchPanel=nav.querySelector("#ulmSearchPanel");
const setMenu=o=>{menu.hidden=!o;trigger.setAttribute("aria-expanded",String(o));};
trigger.addEventListener("click",()=>{if(window.ULMShowPageLoader)window.ULMShowPageLoader();window.location.href="/menu.html";});nav.querySelector("#menuClose").addEventListener("click",()=>setMenu(false));
searchTrigger.addEventListener("click",()=>{searchPanel.hidden=!searchPanel.hidden;searchTrigger.setAttribute("aria-expanded",String(!searchPanel.hidden));if(!searchPanel.hidden)searchPanel.querySelector("input").focus();});
document.addEventListener("click",e=>{if(!menu.hidden&&!menu.contains(e.target)&&!trigger.contains(e.target))setMenu(false);if(!searchPanel.hidden&&!searchPanel.contains(e.target)&&!searchTrigger.contains(e.target)){searchPanel.hidden=true;searchTrigger.setAttribute("aria-expanded","false");}});
nav.querySelectorAll('a[href="/games.html#code-lab"]').forEach(a=>a.addEventListener("click",e=>{if(/\/games\.html$/i.test(location.pathname)&&typeof window.ULMWorkHubOpenCodeLab==="function"){e.preventDefault();setMenu(false);window.ULMWorkHubOpenCodeLab();}}));
updateAuthUI();bindAuthState();}
async function bindAuthState(){if(window.__ULM_NAV_AUTH_STATE_BOUND__)return;const ok=await authReady();if(!ok||!window.SF_SUPABASE)return;window.__ULM_NAV_AUTH_STATE_BOUND__=true;window.SF_SUPABASE.auth.onAuthStateChange(()=>{window.setTimeout(()=>updateAuthUI(),0);});}
async function updateAuthUI(){const host=document.getElementById("navAuth");if(!host)return;const ok=await authReady();let user=null;if(ok){try{user=await window.SFAuth.current();}catch(e){console.warn("Could not read WorkHub session",e);}}
if(!user){host.innerHTML='<a class="profile-fallback" href="/index.html" aria-label="Go to homepage to sign in">👤</a>';return;}
let cached={};try{cached=JSON.parse(localStorage.getItem("ULMFlix_current_user")||"{}");}catch{}
const email=String(user.email||"").trim().toLowerCase();const admin=email===OWNER_EMAIL||user.app_metadata?.role==="admin";
const identity=(user.identities||[]).find(item=>item.provider==="google")?.identity_data||{};
const name=esc(user.display_name||user.user_metadata?.full_name||user.user_metadata?.name||cached.name||email.split("@")[0]||"User");
const avatar=esc(user.avatar||user.avatar_url||user.user_metadata?.avatar_url||user.user_metadata?.picture||identity.avatar_url||identity.picture||identity.photo_url||cached.avatar||"/assets/brand/ulm-workhub-mark.svg");
host.innerHTML='<div class="account-menu" style="position:relative"><button id="profileMenuBtn" type="button" aria-label="Account menu" aria-expanded="false" style="background:none;border:0;cursor:pointer;display:flex;align-items:center;gap:8px;color:inherit"><img src="'+avatar+'" alt="Profile picture" onerror="this.onerror=null;this.src=\'/assets/brand/ulm-workhub-mark.svg\'" style="width:38px;height:38px;border-radius:50%;object-fit:cover;border:2px solid #55dff5"><span class="account-name">'+name+'</span></button><div id="profileDropdownMenu" class="profile-dropdown" hidden><div class="account-meta"><b>'+name+'</b><small>'+esc(email)+'</small></div><a href="/profile.html">◎ My Profile</a><a href="/premium-profile.html">★ Premium Profile</a><a href="/dashboard.html">◉ Dashboard</a>'+(admin?'<a href="/admin/">⚙ Owner Console</a>':"")+'<button id="logoutBtn" class="logout" type="button">↪ Logout</button></div></div>';
const b=host.querySelector("#profileMenuBtn"),d=host.querySelector("#profileDropdownMenu"),out=host.querySelector("#logoutBtn");b.addEventListener("click",e=>{e.stopPropagation();d.hidden=!d.hidden;b.setAttribute("aria-expanded",String(!d.hidden));});document.addEventListener("click",e=>{if(!d.hidden&&!d.contains(e.target)&&!b.contains(e.target)){d.hidden=true;b.setAttribute("aria-expanded","false");}});
out.addEventListener("click",async()=>{out.disabled=true;out.textContent="Logging out…";try{if(window.SFAuth?.logout)await window.SFAuth.logout();}catch(e){console.error("WorkHub logout failed",e);out.disabled=false;out.textContent="↪ Logout";return;}["ULM WorkHub_current_user","ULMFlix_current_user","ULMFlix_user"].forEach(k=>localStorage.removeItem(k));sessionStorage.removeItem("ulm-workhub-return-to");location.replace("/login.html");});}
document.addEventListener("DOMContentLoaded",build);
})();

/* Performance defaults for content images; preserve the first image as eager/LCP. */
function applyImageLoadingHints(){
 const images=document.querySelectorAll("img:not([loading])");
 images.forEach((img,index)=>{img.loading=index===0?"eager":"lazy";img.decoding="async";});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",applyImageLoadingHints,{once:true});
else applyImageLoadingHints();

function loadWorkHubQualityStyles(){
 if(document.querySelector('link[data-ulm-quality-styles]'))return;
 const link=document.createElement("link");
 link.rel="stylesheet";
 link.href="/css/quality.css";
 link.dataset.ulmQualityStyles="1";
 document.head.appendChild(link);
}
loadWorkHubQualityStyles();
