const UPSTREAM = "https://tvivu.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const HEADERS = {
  "User-Agent": UA,
  "Accept-Language": "en-US,en;q=0.9",
  "Referer": UPSTREAM + "/live-tv",
  "Origin": UPSTREAM
};
const memory = new Map();
const inflight = new Map();
const STALE_GRACE_MS = 24 * 60 * 60 * 1000;
const POPULAR = [
  ["premier-sports","Premier Sports","sports","GB","Sports","Live football and major UK sport"],
  ["eurosport-1-uk","Eurosport 1","sports","GB","Sports","European sport and live events"],
  ["eurosport-2-uk","Eurosport 2","sports","GB","Sports","European sport and live events"],
  ["ug-fifaplus","FIFA+","sports","UG","Sports","Football and tournament coverage"],
  ["nba-fast-channel","NBA FAST","sports","US","Sports","Basketball highlights and classic games"],
  ["moviesphere-live","MovieSphere","movies","US","Movies","Movies and cinema favourites"],
  ["action-movies-rakuten-tv-gb","Action Movies","movies","GB","Movies","Action and drama films"],
  ["bbc-drama","BBC Drama","series","GB","Series","British drama series"],
  ["afroland-drama","AfroLand Drama","series","NG","Series","African drama series"],
  ["cartoon-network-east","Cartoon Network","kids","US","Kids","Animation and family entertainment"],
  ["akili-kids","Akili Kids!","kids","KE","Kids","African kids learning and cartoons"],
  ["afrobeat-tv-entertainment","Afrobeat TV","music","GB","Music","Afrobeats and music videos"],
  ["trace-urban","TRACE Urban","music","US","Music","Hip-hop and R&B"],
  ["clubbing-tv","Clubbing TV","music","FR","Music","Electronic music and DJ sets"],
  ["adventure-earth","Adventure Earth","documentary","DE","Documentary","Nature and wildlife documentaries"],
  ["autentic-history","Autentic History","documentary","DE","Documentary","History and culture"],
  ["spark-tv","Spark TV Uganda","entertainment","UG","Entertainment","Ugandan entertainment"],
  ["ug-bukedde1","Bukedde 1 TV","news","UG","Entertainment","Ugandan news and entertainment"],
  ["ug-ntv","NTV Uganda","news","UG","Entertainment","Ugandan news and current affairs"],
  ["ug-galaxytv","Galaxy TV","entertainment","UG","Entertainment","East African entertainment"]
].map(function(x){return {slug:x[0],name:x[1],glyph:x[2],countryCode:x[3],bouquet:x[4],tagline:x[5]};});

const CUSTOM = [
  ["ug-citizentv","Citizen TV","https://live-onesignal.royalmedia.co.ke/live/jgB35emfPsiW5aFjKJjbjg.m3u8","news","KE"],
  ["ug-salttv","Salt TV","https://live.salttelevision.com/hls/3/stream.m3u8","series","UG"],
  ["spark-tv","Spark TV","https://ams-2629.antmedia.cloud/LiveApp/streams/spark2026.m3u8","series","UG"],
  ["ug-bukedde1","Bukedde 1 TV","https://stream.hydeinnovations.com/bukedde1flussonic/tracks-v1a1/index.m3u8","news","UG"],
  ["ug-ntv","NTV Uganda","https://ams-2629.antmedia.cloud/LiveApp/streams/abul2026.m3u8","news","UG"],
  ["ug-galaxytv","Galaxy TV","https://livestream.galaxytv.ug/jikonkone/playlist.m3u8","series","UG"],
  ["ug-bukedde2","Bukedde 2 TV","https://stream.hydeinnovations.com/bukedde2flussonic/tracks-v1a1/mono.m3u8","series","UG"],
  ["ug-sabcnews","SABC News","https://sabconetanw.cdn.mangomolo.com/news/smil:news.stream.smil/master.m3u8","news","ZA"],
  ["ug-capetowntv","Cape Town TV","https://cdn.freevisiontv.co.za/sttv/smil:ctv.stream.smil/playlist.m3u8","tv","ZA"],
  ["ug-tshwanetv","Tshwane TV","https://cdn.freevisiontv.co.za/sttv/smil:tshwane.stream.smil/playlist.m3u8","tv","ZA"],
  ["ug-sowetotv","Soweto TV","https://cdn.freevisiontv.co.za/sttv/smil:soweto.stream.smil/playlist.m3u8","tv","ZA"],
  ["ug-nrgradio","NRG Radio UG","https://live2.tensila.com/nrg-radio-v-1.nrgug/hls/live/mystream.m3u8","music","UG"],
  ["ug-babatv","Baba TV","https://babatv.co.ug/live/ch04/index.m3u8","series","UG"],
  ["ug-sudantv","Sudan TV","https://cdn-globecast.akamaized.net/live/eds/sudan_tv/hls_roku/index.m3u8","news","SD"],
  ["ug-france24","France 24","https://a-cdn.klowdtv.com/live2/france24_720p/playlist.m3u8","news","FR"],
  ["ug-fifaplus","FIFA+","https://a62dad94.wurl.com/master/f36d25e7e52f1ba8d7e56eb859c636563214f541/UmFrdXRlblRWLWV1X0ZJRkFQbHVzRW5nbGlzaF9ITFM/playlist.m3u8","sports","US"],
  ["ug-dw","DW","https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/stream04/streamPlaylist.m3u8","news","DE"],
  ["ug-ewtn","EWTN","https://cdn3.wowza.com/1/YW5wSWZiRGd2eFlU/bGV0aVBq/hls/live/playlist.m3u8","faith","US"],
  ["ug-ebstv","EBS TV Ethiopia","https://rpn.bozztv.com/ebstv/ebstv/index.m3u8","news","ET"]
].map(function(x){return {slug:x[0],name:x[1],url:x[2],glyph:x[3],countryCode:x[4],countryName:x[4]==="UG"?"Uganda":x[4]==="ZA"?"South Africa":""};});

function json(data,status,extra){
  const headers=new Headers({"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET,HEAD,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Range"});
  if(extra) new Headers(extra).forEach(function(v,k){headers.set(k,v);});
  return new Response(JSON.stringify(data),{status:status||200,headers:headers});
}
function sharedCacheKey(key){
  return new Request("https://m2a-tv-cache.invalid/"+encodeURIComponent(key));
}
async function readSharedCache(key){
  try{
    if(typeof caches==="undefined"||!caches.default)return null;
    const response=await caches.default.match(sharedCacheKey(key));
    if(!response)return null;
    const entry=await response.json();
    return entry&&entry.value!==undefined&&Number.isFinite(entry.until)?entry:null;
  }catch{return null;}
}
async function writeSharedCache(key,entry,ttl){
  try{
    if(typeof caches==="undefined"||!caches.default)return;
    await caches.default.put(sharedCacheKey(key),new Response(JSON.stringify(entry),{
      headers:{
        "Content-Type":"application/json; charset=utf-8",
        "Cache-Control":"public, max-age="+Math.ceil((ttl+STALE_GRACE_MS)/1000)
      }
    }));
  }catch{}
}
async function cached(key,ttl,loader){
  const now=Date.now();
  let item=memory.get(key);
  if(!item){item=await readSharedCache(key);if(item)memory.set(key,item);}
  if(item && now<item.until) return item.value;
  if(inflight.has(key)) return inflight.get(key);
  const task=(async function(){
    try{
      const value=await loader();
      if(value==null || (Array.isArray(value)&&value.length===0)) throw new Error("Upstream returned an empty "+key+" result");
      const entry={value:value,until:Date.now()+ttl,staleUntil:Date.now()+ttl+STALE_GRACE_MS};
      memory.set(key,entry);
      await writeSharedCache(key,entry,ttl);
      return value;
    }catch(error){
      if(item && now<(item.staleUntil||item.until+STALE_GRACE_MS)) return item.value;
      throw error;
    }finally{inflight.delete(key);}
  })();
  inflight.set(key,task);
  return task;
}
async function upstream(path,timeout){
  let lastError;
  for(let attempt=0;attempt<2;attempt++){
    const controller=new AbortController();
    const timer=setTimeout(function(){controller.abort();},timeout||12000);
    try{
      const response=await fetch(UPSTREAM+path,{headers:HEADERS,signal:controller.signal,redirect:"follow"});
      if(!response.ok) throw new Error("Upstream HTTP "+response.status+" for "+path);
      const text=await response.text();
      if(!text || /Just a moment|cf-chl-|Attention Required|Enable JavaScript and cookies/i.test(text)) throw new Error("Upstream returned a security challenge or empty page for "+path);
      return text;
    }catch(error){lastError=error;if(attempt===0) await new Promise(function(resolve){setTimeout(resolve,250);});}
    finally{clearTimeout(timer);}
  }
  throw lastError||new Error("Upstream request failed for "+path);
}
function decodeRsc(html){
  return Array.from(html.matchAll(/self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g),function(m){return m[1];})
    .join("").replace(/\\"/g,'"').replace(/\\\\/g,"\\");
}
function clean(value){
  return String(value||"").replace(/\\u0026/g,"&").replace(/\\u003c/g,"<").replace(/\\u003e/g,">").replace(/\\'/g,"'").trim();
}
function prettify(slug){
  const acronyms=new Set(["tv","hd","sd","uhd","4k","bbc","cnn","nbc","cbs","abc","fox","espn","nhk","dw","rt","tr","uk","us","usa","it","de","fr","es","gr","br","au","ca","jp","kr","in","ru","ua","pl","nl","se","no","dk","fi","pt","mx","ar","co","cl","pe","za","ae","sa","eg","id","my","th","vn","ph","pk","bd","lk","np","mtv","hbo","tnt","tbs","amc","fx","cbc","ctv","rai","zdf","ard","orf","srf","rtve","tf1","m6","nrk","svt","dr","yle","tvp","ert","iptv","live"]);
  return slug.split("-").filter(Boolean).map(function(p,i,a){
    const s=p.toLowerCase();
    if(i===a.length-1 && (s==="live" || /^[a-z]{2}$/.test(s)) && a.length>1) return s==="live"?"":"("+s.toUpperCase()+")";
    return acronyms.has(s)?s.toUpperCase():s.charAt(0).toUpperCase()+s.slice(1);
  }).filter(Boolean).join(" ");
}
function extractChannels(rsc){
  const out=[],seen=new Set();
  const re=/"slug":"([a-z0-9-]+)","name":"((?:[^"\\]|\\.)*)","glyph":"([a-z0-9-]+)","countryCode":"([A-Z0-9]*)"/g;
  let m;
  while((m=re.exec(rsc))!==null){
    if(seen.has(m[1])) continue;
    seen.add(m[1]);
    out.push({slug:m[1],name:clean(m[2])||prettify(m[1]),glyph:m[3]||"tv",countryCode:m[4]||""});
  }
  return out;
}
function extractMaxPage(source){
  let max=1;const re=/\?page=(\d+)/g;let m;
  while((m=re.exec(source))!==null){const p=parseInt(m[1],10);if(Number.isFinite(p)&&p>max&&p<10000)max=p;}
  return max;
}
function extractOnNow(rsc){
  const out=[],seen=new Set();
  const re=/"slug":"([a-z0-9-]+)","name":"((?:[^"\\]|\\.)*)","glyph":"([a-z0-9-]+)","countryCode":"([A-Z0-9]*)","title":"((?:[^"\\]|\\.)*)"(?:,"startsAt":"([^"]+)")?,"endsAt":"([^"]+)"/g;
  let m;
  while((m=re.exec(rsc))!==null){
    if(seen.has(m[1])) continue;
    seen.add(m[1]);
    const end=new Date(m[7]).getTime();
    out.push({slug:m[1],name:clean(m[2]),glyph:m[3]||"film",countryCode:m[4]||"",title:clean(m[5]),startsAt:m[6]||(Number.isFinite(end)?new Date(end-5400000).toISOString():new Date(Date.now()-2700000).toISOString()),endsAt:m[7]});
  }
  return out;
}
async function categories(){
  return cached("categories",3600000,async function(){
    const categoryHtml=await upstream("/tv-by-category"),rsc=decodeRsc(categoryHtml);
    if(!rsc) throw new Error("Category page contained no Next.js catalogue data");
    const out=[],seen=new Set();
    const re=/"href":"\/tv-by-category\/([a-z0-9-]+)"[\s\S]{0,1600}?"children":"([^"]+)"[\s\S]{0,160}?"children":"(\d[\d,]*)\s+channels"/g;
    let m;
    while((m=re.exec(rsc))!==null){if(seen.has(m[1]))continue;seen.add(m[1]);out.push({slug:m[1],name:m[2],count:parseInt(m[3].replace(/,/g,""),10)||0});}
    if(!out.length) throw new Error("Category catalogue parser found no categories");
    return out;
  });
}
async function regions(){
  return cached("regions",3600000,async function(){
    const countryHtml=await upstream("/tv-by-country"),rsc=decodeRsc(countryHtml);
    if(!rsc) throw new Error("Country page contained no Next.js catalogue data");
    let idx=rsc.indexOf('"continents":['),prefix='"continents":'.length;
    if(idx<0){idx=rsc.indexOf('"regions":[');prefix='"regions":'.length;}
    if(idx<0)throw new Error("Country page did not contain a regions list");
    const start=idx+prefix;let depth=0,end=-1,inside=false,escaped=false;
    for(let i=start;i<rsc.length;i++){
      const ch=rsc[i];
      if(escaped){escaped=false;continue;}
      if(ch==="\\"){escaped=true;continue;}
      if(ch==='"'){inside=!inside;continue;}
      if(inside)continue;
      if(ch==="[")depth++;
      if(ch==="]"){depth--;if(depth===0){end=i+1;break;}}
    }
    if(end<0)throw new Error("Country catalogue data was incomplete");
    try{const parsed=JSON.parse(rsc.slice(start,end));if(!Array.isArray(parsed)||!parsed.length)throw new Error("Country catalogue was empty");return parsed;}catch(error){throw new Error("Could not parse country catalogue: "+(error instanceof Error?error.message:"invalid data"));}
  });
}
async function languages(){
  return cached("languages",3600000,async function(){
    const html=await upstream("/tv-by-language"),out=[],seen=new Set();
    if(/Just a moment|cf-chl-|Attention Required/i.test(html)) throw new Error("Language catalogue returned a security challenge");
    const re=/href="\/tv-by-language\/([a-z0-9-]+)"[^>]*><span[^>]*>([^<]+)<\/span><span[^>]*>([\d,]+)<\/span><\/a>/g;
    let m;
    while((m=re.exec(html))!==null){if(seen.has(m[1]))continue;seen.add(m[1]);out.push({slug:m[1],name:m[2].trim(),count:parseInt(m[3].replace(/,/g,""),10)||0});}
    if(!out.length) throw new Error("Language catalogue parser found no languages");
    return out;
  });
}
async function catalog(){
  return cached("catalog",3600000,async function(){
    const xml=await upstream("/sitemap/channels/0.xml",20000),out=[];
    const re=/<loc>https:\/\/[^/]+\/watch\/([^<]+)<\/loc>/g;let m;
    while((m=re.exec(xml))!==null)out.push(m[1]);
    if(!out.length) throw new Error("Channel sitemap parser found no channel URLs");
    return Array.from(new Set(out));
  });
}
async function bootstrap(){
  return cached("bootstrap",900000,async function(){
    const results=await Promise.all([
      upstream("/live-tv"),upstream("/trending-tv").catch(function(){return ""}),
      upstream("/new-channels").catch(function(){return ""}),
      categories().catch(function(){return []}),regions().catch(function(){return []}),
      languages().catch(function(){return []}),catalog().catch(function(){return []})
    ]);
    const live=decodeRsc(results[0]),featured=extractChannels(live);
    const totalMarker=live.match(/"totalChannels":(\d+),"totalCountries":(\d+)/);
    if(!live || (!featured.length&&!totalMarker)) throw new Error("Live TV page contained no usable channel data; upstream markup may have changed");
    const trending=results[1]?extractChannels(decodeRsc(results[1])):[];
    const newChannels=results[2]?extractChannels(decodeRsc(results[2])):[];
    const total=totalMarker;
    return {
      totalChannels:Math.max(total?Number(total[1]):0,results[6].length),
      totalCountries:total?Number(total[2]):results[4].reduce(function(n,r){return n+(r.countries||[]).length;},0),
      onNow:extractOnNow(live),popularNow:POPULAR,featured:featured,trending:trending,newChannels:newChannels,
      categories:results[3],regions:results[4],languages:results[5]
    };
  });
}
function decodeUrl(raw){
  if(typeof raw!=="string"||!raw)return null;
  let value=raw;
  if(raw.charAt(0)==="~"){
    try{
      const b64=raw.slice(1).replace(/-/g,"+").replace(/_/g,"/");
      const binary=atob(b64),bytes=Uint8Array.from(binary,function(c){return c.charCodeAt(0);});
      value=new TextDecoder().decode(bytes);
    }catch{return null;}
  }
  try{const u=new URL(value);return u.protocol==="http:"||u.protocol==="https:"?u.toString():null;}catch{return null;}
}
async function detail(slug){
  return cached("detail:"+slug,300000,async function(){
    const custom=CUSTOM.find(function(c){return c.slug===slug;});
    if(custom && slug.indexOf("ug-")===0){
      return {ok:true,slug:custom.slug,name:custom.name,glyph:custom.glyph,countryCode:custom.countryCode,countrySlug:"uganda",countryName:custom.countryName,geoBlocked:false,viewerCountry:null,streams:[{id:slug+"-1",url:custom.url,streamType:"hls",quality:"HD",wallCodec:null,neverOk:false}]};
    }
    const response=await fetch(UPSTREAM+"/api/channels/"+encodeURIComponent(slug)+"/streams",{headers:Object.assign({},HEADERS,{Accept:"application/json, text/plain, */*",Referer:UPSTREAM+"/watch/"+encodeURIComponent(slug)})});
    if(!response.ok)throw new Error("Channel lookup failed ("+response.status+")");
    const raw=await response.json(),streams=[],seen=new Set();
    if(custom){seen.add(custom.url);streams.push({id:slug+"-custom-1",url:custom.url,streamType:"hls",quality:"HD",wallCodec:null,neverOk:false});}
    for(const s of raw.streams||[]){
      const url=decodeUrl(s.url);if(!url||seen.has(url))continue;seen.add(url);
      streams.push({id:(s.id||"feed")+"-"+(streams.length+1),url:url,streamType:s.streamType||"hls",quality:s.quality||null,wallCodec:s.wallCodec||null,neverOk:!!s.neverOk});
    }
    streams.sort(function(a,b){return ((a.neverOk?10:0)+(a.streamType==="hls"?0:5)+(a.url.indexOf("pxfy.dev")>=0?3:0)+(a.wallCodec?2:0))-((b.neverOk?10:0)+(b.streamType==="hls"?0:5)+(b.url.indexOf("pxfy.dev")>=0?3:0)+(b.wallCodec?2:0));});
    return {ok:!!raw.ok,slug:raw.slug||slug,name:raw.name||prettify(slug),glyph:raw.glyph||"tv",countryCode:raw.countryCode||"",countrySlug:raw.countrySlug||null,countryName:raw.countryName||null,geoBlocked:!!raw.geoBlocked,viewerCountry:raw.viewerCountry||null,streams:streams};
  });
}
function pagePayload(channels,page,total,label){
  const size=60,totalPages=Math.max(1,Math.ceil(total/size)),safe=Math.min(page,totalPages);
  return {channels:channels.slice((safe-1)*size,safe*size),page:safe,totalPages:totalPages,total:total,label:label};
}
async function channelList(url){
  const p=url.searchParams,collection=(p.get("collection")||"").trim(),category=(p.get("category")||"").trim(),country=(p.get("country")||"").trim(),language=(p.get("language")||"").trim(),q=(p.get("q")||"").trim().slice(0,100);
  const rawPage=parseInt(p.get("page")||"1",10),page=Math.max(1,Math.min(Number.isFinite(rawPage)?rawPage:1,500)),safe=/^[a-z0-9-]+$/;
  if(q.length>=2){
    let remote=[];
    try{const r=await fetch(UPSTREAM+"/api/search/suggest?q="+encodeURIComponent(q),{headers:Object.assign({},HEADERS,{Accept:"application/json"})});if(r.ok){const data=await r.json();remote=(data.channels||[]).map(function(c){return {slug:c.slug,name:c.name||prettify(c.slug),glyph:c.glyph||"tv",countryCode:c.countryCode||""};});}}catch{}
    const all=await catalog();
    const terms=q.toLowerCase().split(/\s+/).filter(Boolean),seen=new Set(remote.map(function(c){return c.slug;})),local=[];
    for(const slug of all){if(seen.has(slug))continue;const name=slug.replace(/-/g," ");if(terms.every(function(t){return name.includes(t);})){seen.add(slug);local.push({slug:slug,name:prettify(slug),glyph:"tv",countryCode:""});if(local.length>=120)break;}}
    const combined=remote.concat(local);return pagePayload(combined,page,combined.length,'Search: "'+q+'"');
  }
  if(category&&safe.test(category)){
    const html=await upstream("/tv-by-category/"+encodeURIComponent(category)+(page>1?"?page="+page:""));
    const rsc=decodeRsc(html),channels=extractChannels(rsc);
    if(!rsc || (!channels.length&&page===1)) throw new Error("Category page returned no parsable channel entries for "+category);
    const cats=await categories().catch(function(){return [];});
    const cat=cats.find(function(x){return x.slug===category;});
    return {channels:channels,page:page,totalPages:Math.max(page,extractMaxPage(rsc)),total:cat?cat.count:channels.length,label:cat?cat.name+" Channels":prettify(category)};
  }
  if(country&&safe.test(country)){
    const html=await upstream("/tv-by-country/"+encodeURIComponent(country)+(page>1?"?page="+page:""));
    const rsc=decodeRsc(html),channels=extractChannels(rsc);
    if(!rsc || (!channels.length&&page===1)) throw new Error("Country page returned no parsable channel entries for "+country);
    if(country==="uganda"&&page===1){
      const names=new Set(channels.map(function(c){return c.name.toLowerCase();})),slugs=new Set(channels.map(function(c){return c.slug;}));
      CUSTOM.forEach(function(c){if(!slugs.has(c.slug)&&!names.has(c.name.toLowerCase()))channels.unshift({slug:c.slug,name:c.name,glyph:c.glyph,countryCode:"UG",countryName:"Uganda"});});
    }
    const rs=await regions().catch(function(){return [];});
    const cnt=rs.flatMap(function(r){return r.countries||[];}).find(function(c){return c.slug===country;});
    return {channels:channels,page:page,totalPages:Math.max(page,extractMaxPage(rsc)),total:cnt?Math.max(cnt.count||0,channels.length):channels.length,label:cnt?cnt.flag+" "+cnt.name:prettify(country)};
  }
  if(language&&safe.test(language)){
    const html=await upstream("/tv-by-language/"+encodeURIComponent(language)+(page>1?"?page="+page:""));
    const rsc=decodeRsc(html),channels=extractChannels(rsc);
    if(!rsc || (!channels.length&&page===1)) throw new Error("Language page returned no parsable channel entries for "+language);
    const langs=await languages().catch(function(){return [];});
    const item=langs.find(function(x){return x.slug===language;});
    return {channels:channels,page:page,totalPages:Math.max(page,extractMaxPage(rsc)),total:item?item.count:channels.length,label:item?item.name+" Channels":prettify(language)};
  }
  const data=await bootstrap();
  if(collection==="trending")return {channels:data.trending,page:1,totalPages:1,total:data.trending.length,label:"Trending Live TV"};
  if(collection==="new")return {channels:data.newChannels,page:1,totalPages:1,total:data.newChannels.length,label:"New Channels"};
  if(collection==="all"){
    const all=await catalog(),slice=all.slice((page-1)*60,page*60).map(function(slug){return {slug:slug,name:prettify(slug),glyph:"tv",countryCode:""};});
    return {channels:slice,page:page,totalPages:Math.max(1,Math.ceil(all.length/60)),total:all.length,label:"Complete Channel Index"};
  }
  return {channels:data.featured,page:1,totalPages:1,total:data.featured.length,label:"Featured Live Broadcasts"};
}
function validStreamUrl(raw){
  let u;try{u=new URL(raw);}catch{return null;}
  if((u.protocol!=="http:"&&u.protocol!=="https:")||u.username||u.password)return null;
  const host=u.hostname.toLowerCase();
  if(!host||host==="localhost"||host.endsWith(".localhost")||host.endsWith(".local")||host.endsWith(".internal")||host==="0.0.0.0")return null;
  if(/^\d{1,3}(\.\d{1,3}){3}$/.test(host)){
    const octets=host.split(".").map(Number),a=octets[0],b=octets[1];
    if(octets.some(function(n){return n<0||n>255;})||a===0||a===10||a===127||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&b===168)||(a===100&&b>=64&&b<=127)||a>=224)return null;
  }
  if(host.startsWith("[")){
    const ip=host.slice(1,-1);
    if(ip==="::"||ip==="::1"||ip.startsWith("fc")||ip.startsWith("fd")||ip.startsWith("fe80")||ip.startsWith("::ffff:"))return null;
  }
  return u;
}
function proxiedUrl(target,base,origin){
  try{const u=new URL(target.trim(),base);if(u.protocol!=="http:"&&u.protocol!=="https:")return target;return origin+"/api/m2a/stream?url="+encodeURIComponent(u.toString());}catch{return target;}
}
function rewriteManifest(text,base,origin){
  return text.split(/\r?\n/).map(function(line){
    const t=line.trim();if(!t)return line;
    if(t.charAt(0)==="#")return line.replace(/URI="([^"]+)"/g,function(_,uri){return 'URI="'+proxiedUrl(uri,base,origin)+'"';});
    return proxiedUrl(t,base,origin);
  }).join("\n");
}
async function streamProxy(request,url){
  const raw=url.searchParams.get("url")||"";
  if(!raw||raw.length>2048)return json({error:"Missing or invalid stream URL."},400);
  const validated=validStreamUrl(raw);
  if(!validated)return json({error:"Stream URL is not allowed."},400);
  try{
    const requestHeaders={"User-Agent":UA,"Accept":"*/*"};
    const range=request.headers.get("Range");if(range)requestHeaders.Range=range;
    const response=await fetch(validated.toString(),{headers:requestHeaders,redirect:"follow"});
    if(!response.ok)return json({error:"Stream returned status "+response.status},response.status);
    const type=response.headers.get("content-type")||"application/octet-stream",finalUrl=response.url||validated.toString();
    const playlist=type.toLowerCase().includes("mpegurl")||type.toLowerCase().includes("m3u8")||new URL(finalUrl).pathname.toLowerCase().endsWith(".m3u8");
    const headers=new Headers({"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Range","Cache-Control":"no-store","Content-Type":type});
    if(playlist){
      const body=await response.text();
      if(body.length>5242880)return json({error:"Playlist exceeds size limit."},413);
      if(body.includes("#EXTM3U")){headers.set("Content-Type","application/vnd.apple.mpegurl; charset=utf-8");return new Response(rewriteManifest(body,finalUrl,new URL(request.url).origin),{status:200,headers:headers});}
      return new Response(body,{status:200,headers:headers});
    }
    ["content-length","content-range","accept-ranges"].forEach(function(k){const v=response.headers.get(k);if(v)headers.set(k,v);});
    return new Response(response.body,{status:response.status,headers:headers});
  }catch(e){return json({error:"Stream proxy error.",detail:e instanceof Error?e.message:"Unable to relay stream"},502);}
}
export default {
  async fetch(request){
    const url=new URL(request.url);
    if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET,HEAD,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Range"}});
    if(request.method!=="GET"&&request.method!=="HEAD")return json({error:"Method not allowed"},405);
    if(!url.pathname.startsWith("/api/m2a/"))return json({error:"Not found"},404);
    try{
      if(url.pathname==="/api/m2a/bootstrap")return json(await bootstrap());
      if(url.pathname==="/api/m2a/channels")return json(await channelList(url));
      if(url.pathname==="/api/m2a/catalog-slugs"){
        const slugs=Array.from(new Set(POPULAR.map(function(c){return c.slug;}).concat(CUSTOM.map(function(c){return c.slug;}),await catalog())));
        return json({slugs:slugs,total:slugs.length});
      }
      if(url.pathname==="/api/m2a/random"){
        const data=await bootstrap(),pool=data.featured.concat(data.trending,data.newChannels),unique=Array.from(new Map(pool.map(function(c){return [c.slug,c];})).values());
        if(!unique.length)return json({error:"No channels available."},404);
        for(let i=0;i<4;i++){const pick=unique[Math.floor(Math.random()*unique.length)];try{const d=await detail(pick.slug);if(d.streams.length)return json(d);}catch{}}
        return json(await detail(unique[0].slug));
      }
      const match=url.pathname.match(/^\/api\/m2a\/channels\/([a-z0-9-]+)$/);
      if(match)return json(await detail(match[1]));
      if(url.pathname==="/api/m2a/stream")return streamProxy(request,url);
      return json({error:"Not found"},404);
    }catch(e){
      return json({error:"Unable to load TV data.",detail:e instanceof Error?e.message:"Upstream error"},502);
    }
  }
};