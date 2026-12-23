(() => {
 const key='bmc-shell-theme';
 const read=()=>{try{return localStorage.getItem(key)||'light'}catch{return 'light'}};
 const button=document.querySelector('#shell-theme-toggle');
 const syncFrames=()=>document.querySelectorAll('iframe').forEach(f=>{try{f.contentWindow.postMessage({type:'bmc-shell-theme',theme:document.documentElement.dataset.theme},location.origin)}catch{}});
 function apply(theme){
   theme=theme==='dark'?'dark':'light';document.documentElement.dataset.theme=theme;
   if(button){button.innerHTML=(theme==='light'?'<svg viewBox="0 0 24 24"><path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10Z"/></svg>深色':'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/></svg>浅色');button.setAttribute('aria-label',theme==='light'?'切换到深色模式':'切换到浅色模式');}
   try{localStorage.setItem(key,theme)}catch{}syncFrames();
 }
 button?.addEventListener('click',()=>apply(document.documentElement.dataset.theme==='light'?'dark':'light'));
 window.addEventListener('message',e=>{if(e.origin===location.origin&&e.data?.type==='bmc-shell-theme')apply(e.data.theme)});
 document.addEventListener('load',e=>{if(e.target.tagName==='IFRAME')syncFrames()},true);
 apply(read());
})();
