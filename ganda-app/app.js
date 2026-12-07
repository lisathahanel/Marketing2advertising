(() => {
  'use strict';
  const BASE = '/ganda';
  const BLOG = 'https://www.marketing2advertising.com';
  const MOVIE_LABEL = 'nakamovies';
  const SERIES_LABEL = 'nakaseries';
  const PAGE_SIZE = 150;
  const MAX_PAGES = 40;
  const CACHE_KEY = 'ganda_catalogue_v1';
  const CACHE_TTL = 10 * 60 * 1000;
  const VJ_FALLBACK = ['Vj Junior','Vj Emmy','Vj Mark','Vj KeVo','Vj Jingo','Vj Muba','Vj Ulio'];
  const appRoot = document.getElementById('app');
  let items = [];
  let loading = true;
  let error = '';
  let query = '';
  let filter = 'all';
  let genre = 'all';
  let currentPage = 1;
  let selectedPart = 0;
  let playerUnlocked = false;
  let refreshTimer = null;

  const esc = (v='') => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const decode = (s='') => { const t=document.createElement('textarea'); t.innerHTML=String(s); return t.value; };
  const plain = (s='') => decode(String(s).replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ')).trim();
  const slugify = (s='') => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const dateValue = s => { const d=new Date(s||0); return Number.isNaN(d.getTime())?0:d.getTime(); };
  const safeUrl = raw => { try { const u=new URL(decode(raw||''),BLOG); return ['http:','https:'].includes(u.protocol)?u.href:''; } catch { return ''; } };
  const imageUrl = raw => safeUrl(raw).replace(/\/(?:s|w)(?:72|80|100|160|200|320)(?:-[^/]+)?\//i,'/s1200/');
  const route = path => { const p=path.startsWith(BASE)?path.slice(BASE.length):path; return (p||'/').replace(/\/+$/,'')||'/'; };
  const link = (path, label, cls='') => '<a class="'+cls+'" href="'+BASE+(path==='/'?'/':path)+'" data-route="'+BASE+(path==='/'?'/':path)+'">'+label+'</a>';

  function jsonp(url, timeout=16000) {
    return new Promise((resolve,reject) => {
      const cb='__ganda_'+Date.now()+'_'+Math.random().toString(36).slice(2);
      const script=document.createElement('script');
      let done=false;
      const finish=(err,data)=>{ if(done)return; done=true; clearTimeout(timer); delete window[cb]; script.remove(); err?reject(err):resolve(data); };
      const timer=setTimeout(()=>finish(new Error('Catalogue request timed out')),timeout);
      window[cb]=data=>finish(null,data);
      script.onerror=()=>finish(new Error('Could not reach the Blogger catalogue'));
      script.src=url+(url.includes('?')?'&':'?')+'callback='+cb;
      script.async=true; document.head.appendChild(script);
    });
  }

  async function fetchLabel(label, type) {
    const getPage = start => jsonp(BLOG+'/feeds/posts/default/-/'+encodeURIComponent(label)+'?alt=json-in-script&max-results='+PAGE_SIZE+'&start-index='+start);
    const first=await getPage(1);
    const entries=first?.feed?.entry||[];
    const total=Number(first?.feed?.['openSearch$totalResults']?.$t)||entries.length;
    const pages=Math.min(MAX_PAGES,Math.ceil(total/PAGE_SIZE));
    const all=[...entries];
    for(let start=2;start<=pages;start+=3) {
      const starts=[start,start+1,start+2].filter(n=>n<=pages).map(n=>(n-1)*PAGE_SIZE+1);
      const batches=await Promise.all(starts.map(n=>getPage(n).then(x=>x?.feed?.entry||[]).catch(()=>[])));
      batches.forEach(batch=>all.push(...batch));
    }
    return all.map(entry=>parseEntry(entry,type)).filter(Boolean);
  }

  function extractPoster(entry, html) {
    const media=entry['media$thumbnail']?.url||'';
    const image=html.match(/<img\b[^>]*?(?:src|data-src)=["']([^"']+)["']/i);
    return imageUrl(media||image?.[1]||'');
  }

  function extractParts(html, poster, title, type) {
    const source=String(html||'').replace(/&#91;(\/ ?ddr45\/? )&#93;/gi,'[$1]').replace(/&#93;/g,']').replace(/&#91;/g,'[');
    const blocks=source.match(/\[\/?ddr45\/?\][\s\S]*?\[\/ddr45\/?\]/gi)||[];
    const found=[];
    const seen=new Set();
    const add=(raw, heading='')=>{
      let url=safeUrl(raw);
      if(!url||seen.has(url))return;
      seen.add(url);
      let kind='iframe';
      const u=new URL(url);
      const host=u.hostname.replace(/^www\./,'').toLowerCase();
      if(host==='youtu.be'||host==='youtube.com'||host==='m.youtube.com'||host==='youtube-nocookie.com') {
        let id=host==='youtu.be'?u.pathname.split('/').filter(Boolean)[0]:(u.pathname.match(/\/(?:embed|shorts)\/([^/?]+)/)||[])[1]||u.searchParams.get('v');
        if(id&&/^[\w-]{6,20}$/.test(id)){url='https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&rel=0';kind='youtube';}
      } else if (/\.(mp4|webm|ogg|m4v|mov)(?:$|\?)/i.test(u.pathname+u.search)) kind='video';
      found.push({url,kind,label:plain(heading)||((type==='series'?'Episode ':'Part ')+(found.length+1)),poster});
    };
    for(const block of blocks) {
      const inner=block.replace(/^\[\/?ddr45\/?\]/i,'').replace(/\[\/ddr45\/?\]$/i,'');
      const heading=(inner.match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i)||[])[1]||'';
      const attrs=[...inner.matchAll(/<(?:iframe|video|source)\b[^>]*?src\s*=\s*["']([^"']+)["'][^>]*>/gi)];
      if(attrs.length) attrs.forEach(m=>add(m[1],heading));
      else (inner.match(/https?:\/\/[^\s"'<>]+/gi)||[]).forEach(url=>add(url,heading));
    }
    return found.map((p,i)=>({...p,label:p.label||((type==='series'?'Episode ':'Part ')+(i+1)),number:i+1}));
  }

  function parseEntry(entry,type) {
    const rawTitle=decode(entry?.title?.$t||'').trim();
    const href=entry?.link?.find(x=>x.rel==='alternate')?.href||'';
    if(!rawTitle||!href)return null;
    let postUrl; try{postUrl=new URL(href);}catch{return null;}
    const path=postUrl.pathname;
    const match=path.match(/^\/(\d{4})\/(\d{2})\/([^/]+)/);
    if(!match)return null;
    const html=entry?.content?.$t||entry?.summary?.$t||'';
    const labels=(entry?.category||[]).map(x=>decode(x.term||'').trim()).filter(Boolean);
    const lower=labels.map(x=>x.toLowerCase());
    let vj=labels.find(x=>/^vj\s+/i.test(x))||((rawTitle.match(/\bVJ\s+[\w]+/i)||[])[0]||'');
    vj=vj?plain(vj).replace(/\bvj\b/i,'VJ ').replace(/\s+/g,' ').trim():'All VJs';
    const genres=labels.filter(x=>!['nakamovies','nakaseries','firimu','series'].includes(x.toLowerCase())&&!/^vj\s+/i.test(x));
    const title=rawTitle.replace(/\[(?:luganda(?:\s+translated)?|full\s+movie|hd|firimu)\]/gi,' ').replace(/\b(?:kali\s*mu\s*)?vj\s+[\w]+/gi,' ').replace(/\s+/g,' ').replace(/^[-–—|:\s]+|[-–—|:\s]+$/g,'').trim()||rawTitle;
    const poster=extractPoster(entry,html);
    const synopsis=plain(html.replace(/\[\/?ddr45\/?\][\s\S]*?\[\/ddr45\/?\]/gi,' ').replace(/<img\b[^>]*>/gi,' '));
    const parts=extractParts(html,poster,title,type);
    const pub=entry?.published?.$t||entry?.updated?.$t||new Date().toISOString();
    return {id:entry?.id?.$t||href,title,slug:match[3],year:match[1],month:match[2],type,postUrl:href,poster,published:pub,vj,genres,synopsis:synopsis.slice(0,700),parts};
  }

  async function loadCatalogue(force=false) {
    if(!force) {
      try {
        const saved=JSON.parse(localStorage.getItem(CACHE_KEY)||'null');
        if(saved?.items?.length) {
          items=saved.items;
          loading=false;
          render();
          if(Date.now()-saved.savedAt<CACHE_TTL) return;
        }
      } catch {}
    }
    loading=items.length===0; error=''; render();
    try {
      const [movies,series]=await Promise.all([fetchLabel(MOVIE_LABEL,'movie'),fetchLabel(SERIES_LABEL,'series')]);
      const byUrl=new Map();
      [...movies,...series].forEach(item=>byUrl.set(item.postUrl,item));
      items=[...byUrl.values()].sort((a,b)=>dateValue(b.published)-dateValue(a.published));
      localStorage.setItem(CACHE_KEY,JSON.stringify({items,savedAt:Date.now()}));
      error='';
    } catch(err) {
      error=err?.message||'Could not load the catalogue.';
      if(!items.length) {
        try { const saved=JSON.parse(localStorage.getItem(CACHE_KEY)||'null'); if(saved?.items?.length)items=saved.items; } catch {}
      }
    }
    loading=false; lastFetched=Date.now(); render();
  }

  function filteredItems() {
    const q=query.trim().toLowerCase();
    return items.filter(item=>{
      if(filter!=='all'&&item.type!==filter)return false;
      if(genre!=='all'&&!item.genres.some(g=>g.toLowerCase()===genre.toLowerCase()))return false;
      if(q&&!([item.title,item.vj,...item.genres,item.synopsis].join(' ').toLowerCase().includes(q)))return false;
      return true;
    });
  }

  function card(item) {
    const target=BASE+'/'+(item.type==='series'?'series':'movie')+'/'+encodeURIComponent(item.slug);
    const meta=[item.vj,item.genres[0]|| (item.type==='series'?'Series':'Movie'),item.year].filter(Boolean).join(' · ');
    return '<a class="poster-card" href="'+target+'" data-route="'+target+'"><div class="poster-wrap">'+
      (item.poster?'<img loading="lazy" src="'+esc(item.poster)+'" alt="'+esc(item.title)+'">':'<div class="poster-placeholder"><span>G</span></div>')+
      '<span class="type-tag">'+(item.type==='series'?'SERIES':'MOVIE')+'</span><span class="poster-play">▶</span></div>'+
      '<div class="poster-info"><h3>'+esc(item.title)+'</h3><p>'+esc(meta)+'</p></div></a>';
  }

  function header(active='') {
    return '<header class="topbar"><a class="wordmark" href="'+BASE+'/" data-route="'+BASE+'/"><span class="brand-mark">G</span><span>GANDA<small>CINEMA</small></span></a>'+
      '<nav class="main-nav">'+
      link('/','Discover',active==='home'?'active':'')+
      link('/movies','Movies',active==='movies'?'active':'')+
      link('/series','Series',active==='series'?'active':'')+
      link('/vjs','VJs',active==='vjs'?'active':'')+
      link('/discover','More sources',active==='discover'?'active':'')+
      '</nav><div class="header-search"><span>⌕</span><input id="search" type="search" value="'+esc(query)+'" placeholder="Search movies, series, VJs…" aria-label="Search catalogue"></div>'+
      '<button class="mobile-menu" id="mobile-menu" aria-label="Toggle navigation">☰</button></header>';
  }

  function shell(content,active='') {
    appRoot.innerHTML=header(active)+'<main>'+content+'</main><footer class="site-footer"><a class="wordmark" href="'+BASE+'/" data-route="'+BASE+'/"><span class="brand-mark">G</span><span>GANDA<small>CINEMA</small></span></a><p>Movies, VJs and series in one place.</p><small>Catalogue metadata is refreshed from the public Marketing2Advertising Blogger feeds. Media remains hosted by its respective source.</small><div class="footer-links"><a href="'+BLOG+'/">Marketing2Advertising</a><a href="'+BLOG+'/feeds/posts/default/-/nakamovies">Movie feed</a><a href="'+BLOG+'/feeds/posts/default/-/nakaseries">Series feed</a></div></footer>';
    bindCommon();
  }

  function hero(item) {
    const bg=item?.poster? 'style="background-image:linear-gradient(90deg,#101114 0%,rgba(16,17,20,.94) 35%,rgba(16,17,20,.35) 100%),linear-gradient(0deg,#101114 0%,transparent 55%),url(\''+esc(item.poster)+'\')"':'';
    return '<section class="hero" '+bg+'><div class="hero-inner"><span class="eyebrow">YOUR NEXT WATCH STARTS HERE</span><h1>Stories worth<br><em>staying in for.</em></h1><p>Explore fresh VJ movies, full series and the people behind the stories.</p><div class="hero-actions">'+
      (item?'<a class="btn btn-gold" href="'+BASE+'/'+(item.type==='series'?'series':'movie')+'/'+encodeURIComponent(item.slug)+'" data-route="'+BASE+'/'+(item.type==='series'?'series':'movie')+'/'+encodeURIComponent(item.slug)+'">Explore featured title <span>→</span></a>':'<button class="btn btn-gold" data-action="retry">Refresh catalogue <span>↻</span></button>')+
      '<a class="btn btn-ghost" href="'+BASE+'/movies" data-route="'+BASE+'/movies">Browse movies</a></div><div class="hero-stats"><span><b>'+items.length.toLocaleString()+'</b> titles indexed</span><i></i><span><b>'+new Set(items.map(x=>x.vj)).size+'</b> VJ collections</span><i></i><span><b>24/7</b> discovery</span></div></div><div class="hero-stamp"><span>G</span><small>Ganda<br>Selection</small></div></section>';
  }

  function renderHome() {
    const list=filteredItems();
    const genres=[...new Set(items.flatMap(x=>x.genres))].sort((a,b)=>a.localeCompare(b));
    const featured=items.find(x=>x.poster)||items[0];
    const start=(currentPage-1)*24;
    const pageItems=list.slice(start,start+24);
    const pages=Math.max(1,Math.ceil(list.length/24));
    const chips=genres.slice(0,16).map(g=>'<button class="chip '+(genre===g?'selected':'')+'" data-genre="'+esc(g)+'">'+esc(g)+'</button>').join('');
    const sectionTitle=filter==='movie'?'Movies':filter==='series'?'Series':'Explore the catalogue';
    shell(hero(featured)+
      '<section class="content-section"><div class="section-head"><div><span class="eyebrow">PICK YOUR MOOD</span><h2>Find your next favourite</h2></div><button class="text-button" data-action="refresh">↻ Refresh catalogue</button></div>'+
      '<div class="filter-bar"><div class="filter-tabs"><button class="tab '+(filter==='all'?'on':'')+'" data-filter="all">All titles</button><button class="tab '+(filter==='movie'?'on':'')+'" data-filter="movie">Movies</button><button class="tab '+(filter==='series'?'on':'')+'" data-filter="series">Series</button></div><span class="result-count">'+list.length.toLocaleString()+' titles</span></div>'+
      '<div class="genre-row"><button class="chip '+(genre==='all'?'selected':'')+'" data-genre="all">All genres</button>'+chips+'</div>'+
      (loading&&!items.length?'<div class="loading-grid">'+Array.from({length:12},()=>'<div class="skeleton"></div>').join('')+'</div>':
      error&&!items.length?'<div class="empty-state"><h3>Catalogue is temporarily unavailable</h3><p>'+esc(error)+'</p><button class="btn btn-gold" data-action="retry">Try again</button></div>':
      '<div class="grid-heading"><h3>'+sectionTitle+'</h3><span>Sorted by latest updates</span></div>'+
      (pageItems.length?'<div class="poster-grid">'+pageItems.map(card).join('')+'</div>':'<div class="empty-state"><h3>No titles match your search</h3><p>Try another title, VJ or genre.</p><button class="btn btn-ghost" data-action="clear">Clear filters</button></div>')+
      (pages>1?'<div class="pagination"><button data-page="'+(currentPage-1)+'" '+(currentPage===1?'disabled':'')+'>Previous</button><span>Page '+currentPage+' of '+pages+'</span><button data-page="'+(currentPage+1)+'" '+(currentPage===pages?'disabled':'')+'>Next</button></div>':''))+
      '</section><section class="feature-band"><div><span class="eyebrow">THE PEOPLE BEHIND THE VOICE</span><h2>Discover your favourite VJs.</h2><p>Find movies and series from the narrators you love.</p></div><a class="btn btn-ghost" href="'+BASE+'/vjs" data-route="'+BASE+'/vjs">Explore VJs →</a></section>',filter==='movie'?'movies':filter==='series'?'series':'home');
  }

  function renderDirectory() {
    const map=new Map();
    items.forEach(item=>{if(!item.vj||item.vj==='All VJs')return;const k=item.vj.toLowerCase();if(!map.has(k))map.set(k,{name:item.vj,items:[]});map.get(k).items.push(item);});
    const vjs=[...map.values()].sort((a,b)=>a.name.localeCompare(b.name));
    shell('<section class="inner-page"><div class="page-intro"><span class="eyebrow">THE VOICES OF THE CINEMA</span><h1>Meet the <em>VJs.</em></h1><p>Browse movie and series collections by Video Jockey.</p></div><div class="vj-grid">'+
      vjs.map(v=>'<a class="vj-card" href="'+BASE+'/vj/'+encodeURIComponent(slugify(v.name))+'" data-route="'+BASE+'/vj/'+encodeURIComponent(slugify(v.name))+'"><div class="vj-avatar">'+esc(v.name.split(/\s+/).pop().slice(0,1).toUpperCase())+'</div><div><h3>'+esc(v.name)+'</h3><p>'+v.items.length+' titles · '+v.items.filter(x=>x.type==='series').length+' series</p></div><span>→</span></a>').join('')+
      '</div></section>','vjs');
  }

  function renderDetail(item) {
    if(!item){shell('<section class="empty-state inner-page"><h2>Title not found</h2><p>It may have been removed or is not in the current catalogue.</p><a class="btn btn-gold" href="'+BASE+'/" data-route="'+BASE+'/">Back to Ganda</a></section>');return;}
    const target=BASE+'/'+(item.type==='series'?'series':'movie')+'/'+encodeURIComponent(item.slug);
    const parts=item.parts||[];
    const part=parts[selectedPart]||null;
    const related=items.filter(x=>x.postUrl!==item.postUrl&&(x.vj===item.vj||x.type===item.type)).slice(0,6);
    const background=item.poster?'style="background-image:linear-gradient(90deg,#101114 0%,rgba(16,17,20,.86) 50%,rgba(16,17,20,.35) 100%),linear-gradient(0deg,#101114 0%,transparent 70%),url(\''+esc(item.poster)+'\')"':'';
    const player=part&&playerUnlocked?(part.kind==='video'?'<video controls playsinline autoplay poster="'+esc(item.poster)+'" src="'+esc(part.url)+'"></video>':'<iframe src="'+esc(part.url)+'" title="'+esc(item.title)+'" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>'):'<div class="player-poster" '+(item.poster?'style="background-image:linear-gradient(0deg,rgba(0,0,0,.68),rgba(0,0,0,.15)),url(\''+esc(item.poster)+'\')"':'')+'><button class="big-play" data-action="play" '+(!part?'disabled':'')+' aria-label="Play selected part">▶</button><span>'+(part?'READY TO PLAY · '+esc(part.label):'NO EMBEDDED PLAYER FOUND')+'</span></div>';
    shell('<section class="detail-hero" '+background+'><div class="detail-back">'+link('/','← Back to Ganda','back-link')+'</div><div class="detail-overview">'+
      '<div class="detail-poster">'+(item.poster?'<img src="'+esc(item.poster)+'" alt="'+esc(item.title)+'">':'<div class="poster-placeholder">G</div>')+'</div>'+
      '<div class="detail-copy"><span class="eyebrow">'+(item.type==='series'?'Ganda Series':'Ganda Movie')+'</span><h1>'+esc(item.title)+'</h1><div class="detail-meta"><span>'+esc(item.year)+'</span><i></i><span>'+esc(item.vj)+'</span><i></i><span>'+esc(item.genres.slice(0,3).join(' · ')||'Cinema')+'</span></div><p>'+esc(item.synopsis||'Explore this title and its available viewing options on Ganda Cinema.')+'</p><div class="detail-actions"><button class="btn btn-gold" data-action="focus-player">▶ Watch now</button><a class="btn btn-ghost" href="'+esc(item.postUrl)+'" target="_blank" rel="noopener">Open original post ↗</a></div></div></div></section>'+
      '<section class="detail-body"><div class="watch-column"><div class="section-head"><div><span class="eyebrow">NOW SHOWING</span><h2>'+(item.type==='series'?'Choose an episode':'Choose a part')+'</h2></div><span class="result-count">'+parts.length+' available</span></div><div class="player-frame" id="player-frame">'+player+'</div>'+
      (parts.length?'<div class="episode-list">'+parts.map((p,i)=>'<button class="episode '+(i===selectedPart?'current':'')+'" data-part="'+i+'"><span class="episode-number">'+String(i+1).padStart(2,'0')+'</span><span class="episode-label">'+esc(p.label)+'</span><span class="episode-play">'+(i===selectedPart&&playerUnlocked?'Playing':'▶')+'</span></button>').join('')+'</div>':'<div class="source-note">No playable embed was found in this post. Use the original post link to view its available content.</div>')+
      '</div><aside class="detail-aside"><span class="eyebrow">TITLE INFORMATION</span><dl><div><dt>Type</dt><dd>'+ (item.type==='series'?'Series':'Movie')+'</dd></div><div><dt>Video Jockey</dt><dd>'+esc(item.vj)+'</dd></div><div><dt>Release year</dt><dd>'+esc(item.year)+'</dd></div><div><dt>Episodes / Parts</dt><dd>'+parts.length+'</dd></div><div><dt>Added</dt><dd>'+new Date(item.published).toLocaleDateString()+'</dd></div></dl><a class="source-link" href="'+esc(item.postUrl)+'" target="_blank" rel="noopener">View original Blogger post ↗</a></aside></section>'+
      (related.length?'<section class="content-section related-section"><div class="section-head"><div><span class="eyebrow">KEEP EXPLORING</span><h2>More to discover</h2></div></div><div class="poster-grid">'+related.map(card).join('')+'</div></section>':''));
    document.querySelector('[data-action="focus-player"]')?.addEventListener('click',()=>document.getElementById('player-frame')?.scrollIntoView({behavior:'smooth',block:'center'}));
  }

  function renderVjProfile(slug) {
    const matches=items.filter(x=>slugify(x.vj)===slug);
    if(!matches.length){renderDetail(null);return;}
    shell('<section class="inner-page"><div class="detail-back">'+link('/vjs','← All VJs','back-link')+'</div><div class="page-intro"><span class="eyebrow">VIDEO JOCKEY COLLECTION</span><h1>'+esc(matches[0].vj)+'<em>.</em></h1><p>'+matches.length+' titles in this collection.</p></div><div class="poster-grid">'+matches.map(card).join('')+'</div></section>','vjs');
  }

  function renderDiscover() {
    const sources=[
      ['Izengad','Movies, VJ collections, TV shows and live television.','https://izengad.com/'],
      ['Neto Watch','Open the separate Android entertainment app.','https://play.google.com/store/apps/details?id=com.neto.watch'],
      ['Your VJ','Open the official iPhone and iPad app listing.','https://apps.apple.com/ug/app/your-vj/id6450009705'],
      ['VjLuga','Explore its independent Ugandan VJ catalogue.','https://vjluga.com/'],
      ['Movviez Movies','Browse the Movviez movie listing.','https://movviez.com/movies.php#gsc.tab=0'],
      ['Movviez Series','Browse series and season listings.','https://movviez.com/series.php?sort=new#gsc.tab=0'],
      ['Movviez VJs','Browse the Movviez VJ directory.','https://movviez.com/allvjs.php#gsc.tab=0']
    ];
    shell('<section class="inner-page"><div class="page-intro"><span class="eyebrow">MORE PLACES TO EXPLORE</span><h1>Beyond <em>Ganda.</em></h1><p>Discover independent cinema catalogues and entertainment services. Each provider operates its own website or app.</p></div><div class="source-grid">'+sources.map(s=>'<a class="source-card" href="'+s[2]+'" target="_blank" rel="noopener noreferrer"><span class="source-icon">↗</span><h3>'+esc(s[0])+'</h3><p>'+esc(s[1])+'</p><span class="source-open">Visit source →</span></a>').join('')+'</div><p class="legal-note">These are independent third-party services, not confirmed Ganda partners. Their content, availability and access rules are controlled by their respective operators. Ganda does not re-host their media.</p></section>','discover');
  }

  function render() {
    const r=route(location.pathname);
    const parts=r.split('/').filter(Boolean);
    if(!parts.length||parts[0]==='movies'||parts[0]==='series') {
      if(parts[0]==='movies')filter='movie';
      else if(parts[0]==='series')filter='series';
      renderHome();return;
    }
    if(parts[0]==='vjs'){renderDirectory();return;}
    if(parts[0]==='vj'&&parts[1]){renderVjProfile(decodeURIComponent(parts[1]));return;}
    if((parts[0]==='movie'||parts[0]==='series')&&parts[1]) {
      const item=items.find(x=>x.slug===decodeURIComponent(parts[1])&&x.type===parts[0])||items.find(x=>x.slug===decodeURIComponent(parts[1]));
      renderDetail(item);return;
    }
    if(parts[0]==='discover'){renderDiscover();return;}
    renderHome();
  }

  function navigate(path) {
    if(!path.startsWith(BASE))path=BASE+(path.startsWith('/')?path:'/'+path);
    history.pushState({},'',path);
    selectedPart=0;playerUnlocked=false;
    if(path===BASE+'/movies')filter='movie';
    else if(path===BASE+'/series')filter='series';
    else if(!path.includes('/movie/')&&!path.includes('/series/'))filter='all';
    currentPage=1;render();window.scrollTo({top:0,behavior:'auto'});
  }

  function bindCommon() {
    appRoot.querySelectorAll('[data-route]').forEach(a=>a.addEventListener('click',e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      e.preventDefault();navigate(a.dataset.route);
    }));
    const search=appRoot.querySelector('#search');
    search?.addEventListener('input',e=>{query=e.target.value;currentPage=1;const pos=e.target.selectionStart;render();const next=appRoot.querySelector('#search');next?.focus();next?.setSelectionRange(pos,pos);});
    appRoot.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.filter;currentPage=1;render();}));
    appRoot.querySelectorAll('[data-genre]').forEach(b=>b.addEventListener('click',()=>{genre=b.dataset.genre;currentPage=1;render();}));
    appRoot.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>{currentPage=Math.max(1,Number(b.dataset.page));render();window.scrollTo({top:280,behavior:'smooth'});}));
    appRoot.querySelectorAll('[data-part]').forEach(b=>b.addEventListener('click',()=>{selectedPart=Number(b.dataset.part);playerUnlocked=false;render();document.getElementById('player-frame')?.scrollIntoView({behavior:'smooth',block:'center'});}));
    appRoot.querySelectorAll('[data-action]').forEach(b=>b.addEventListener('click',()=>{
      const action=b.dataset.action;
      if(action==='retry'||action==='refresh'){loadCatalogue(true);}
      if(action==='clear'){query='';genre='all';filter='all';currentPage=1;render();}
      if(action==='play'){playerUnlocked=true;render();}
    }));
    appRoot.querySelector('#mobile-menu')?.addEventListener('click',()=>appRoot.querySelector('.main-nav')?.classList.toggle('mobile-open'));
  }

  window.addEventListener('popstate',()=>{selectedPart=0;playerUnlocked=false;render();});
  window.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();appRoot.querySelector('#search')?.focus();}});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&Date.now()-lastFetched>CACHE_TTL)loadCatalogue(true);});
  let lastFetched=0;
  async function boot(){await loadCatalogue();lastFetched=Date.now();refreshTimer=setInterval(()=>{if(document.visibilityState==='visible')loadCatalogue(true);},CACHE_TTL);}
  boot();
})();