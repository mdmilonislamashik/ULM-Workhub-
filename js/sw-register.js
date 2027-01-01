// Optional service-worker registration. The app remains fully functional without one.
(()=>{
  if(!('serviceWorker' in navigator)) return;
  window.addEventListener('load',()=>{
    fetch('/sw.js',{method:'HEAD',cache:'no-store'}).then(r=>{
      if(r.ok) return navigator.serviceWorker.register('/sw.js',{scope:'/'});
    }).catch(()=>{});
  });
})();
