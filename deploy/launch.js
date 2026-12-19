// Runs with the first document, before deferred modules. No analytics or user IDs.
;(()=>{
  const {starter,detail,starterSize,detailSize,files,layers}=document.currentScript.dataset
  const chunks=JSON.parse(files),versions=JSON.parse(layers)
  const box=document.getElementById('loader')
  const bar=box.querySelector('progress')
  const number=box.querySelector('.load-number')
  const phase=box.querySelector('strong')
  const note=box.querySelector('.load-note')
  const tip=box.querySelector('.load-tip')
  const quickLink=box.querySelector('.light-map')
  const badge=box.querySelector('.load-speed')
  const again=box.querySelector('.load-again')
  const speed=label=>{
    badge.hidden=false
    if(badge.lastElementChild.textContent!==label)badge.lastElementChild.textContent=label
  }
  const demo=document.currentScript.dataset.demo
  if(demo){
    // Normalize the printed link to the ordinary player URL without a reload.
    // All in-game relative links and the refresh button then work as usual.
    const chosen=new URLSearchParams(location.search).get('lang')
    const destination='/?'+demo+(chosen?'&lang='+encodeURIComponent(chosen):'')
    try{ history.replaceState(history.state,'',destination) }
    catch{ location.replace(destination);return }
  }
  const query=new URLSearchParams(location.search)
  // A short label keeps first paint in the chosen language until the screen
  // dictionary is available, including on a slow first visit from WeChat.
  let stored
  try{stored=localStorage.getItem('iskiing.language')}catch{}
  const initial={zh:null,en:['Loading…','Retry','Connection interrupted'],ja:['読み込み中…','再試行','接続が切れました'],es:['Cargando…','Reintentar','Sin conexión'],ar:['جارٍ التحميل…','إعادة المحاولة','انقطع الاتصال']}
  let early
  for(const candidate of [query.get('lang'),stored,document.documentElement.dataset.regionLang,...(navigator.languages?.length?navigator.languages:[navigator.language]),'en']){
    const code=candidate?.toLowerCase().split(/[-_]/)[0]
    if(!Object.hasOwnProperty.call(initial,code))continue
    early=initial[code]
    if(early){
      box.dataset.initial=early[0]
      again.textContent=early[1]
      bar.setAttribute('aria-label',early[0])
      document.title='iskiing.me'
      document.documentElement.lang=code
      document.documentElement.dir=code==='ar'?'rtl':'ltr'
    }
    break
  }
  const raw=query.get('resort')
  const level=raw==='langshan'?'w1101207107':raw==='jikepulin'?'hemu':raw
  // Only a preload hint. The entry module checks the verified model index.
  const known=level&&level!=='yunding'&&/^[a-z0-9][a-z0-9-]{0,47}$/.test(level)
  const view=query.get('view')||(known||level==='yunding'||['route','spin','map','cinema','paused','framing'].some(k=>query.has(k))?'resort':'earth')
  const plan=view==='plan',play=view==='play'||view==='race',lodge=view==='mountain'
  const collection=['world','china','running','featured','buddy'].includes(view)
  const area=lodge||play?level||(lodge?'chongli':'yunding'):known?level:'yunding'
  const resource='/resorts/'+area+'/'
  const atlas=view==='map'||view==='search'
  const globe=atlas||['earth','passport','expedition','trials','guide','cinema','challenge','preferences','favorites'].includes(view)
  const local=!collection&&!plan&&!globe&&area==='yunding'
  const flatOnly=!collection&&!globe&&!plan&&(lodge||play||known)&&area!=='yunding'&&(typeof WebGL2RenderingContext==='undefined'||typeof WebAssembly==='undefined')
  const saving=navigator.connection?.saveData||/^(slow-)?[23]g$/i.test(navigator.connection?.effectiveType)||/NetType\/[23]G\b/i.test(navigator.userAgent)
  const tips=demo?['跟她刻两个弯，滑动雪面就能接管','向左右滑动转弯，向下滑动刹车','想再看一次示范，点「巡航」']:collection?['点自动展播，跟着缆车和滑手上下山','选三维沙盘，自己转动整座雪场','平面雪道图适合网络较慢时查看']:globe?['拖动地球，找找下一座想去的雪山','搜雪场名，可以直接飞到山脚','完成一趟下滑，在「我的雪季」留下足迹']:
    play?['左右转弯，上推加速，下拉刹车','打开镜头菜单，可以回看刚才的滑行','中途切换单板或双板，进度会保留','在岔路前点路牌，换一条雪道']:
    ['双指放大雪场，看看林间的滑手','点一条雪道，跟着滑手穿过弯道','换到第一视角，看雪道在脚下展开','试试从山脚坐缆车回到山顶']
  if(!collection&&!globe&&area==='yunding')box.querySelector('.load-area').textContent='中国 · 崇礼'
  if(collection){
    box.querySelector('.load-area').textContent=view==='buddy'?'滑雪搭子体验':view==='china'?'中国微缩雪场':view==='featured'?'雪场精选':'全球雪场名单'
    quickLink.hidden=true
  }else if(globe){
    box.classList.add('world-loading')
    quickLink.textContent='打开云顶平面图 →'
  }else if(!local&&!plan){
    quickLink.href=(known?'?view=plan&resort=':'?view=map&preview=1&resort=')+encodeURIComponent(area)
    quickLink.textContent='先看平面雪道图 →'
  }else if(plan)quickLink.hidden=true
  let turn=0,percent=0,finished=false
  let lastChange=Date.now()
  speed(saving?'省流模式':'按需加载')
  const hints=setInterval(()=>{
    if(!box.hidden){
      if(local&&!play&&!box.querySelector('.light-exhibit')){
        const lite=document.createElement('a')
        lite.className='light-map light-exhibit'
        lite.href='?view=resort&resort=genting&paused=0'
        lite.textContent='打开轻量版云顶沙盘 →'
        quickLink.before(lite)
      }
      const slow=Date.now()-lastChange>9000
      again.hidden=!slow
      tip.textContent=slow?'网络较慢，可以继续等待或重新加载':tips[++turn%tips.length]
    }
  },3200)
  tip.textContent=tips[0]
  // If the external module itself fails, its error handler cannot run.
  window.addEventListener('error',e=>{
    if(e.target?.matches?.('script[type=module][src]')&&!finished){
      finished=true
      clearInterval(hints)
      if(early){
        box.dataset.initial=early[2]
        again.hidden=false
        return
      }
      delete box.dataset.initial
      speed('连接中断')
      phase.textContent='未能打开页面'
      note.textContent='请检查网络连接后重试'
      tip.textContent=''
      again.hidden=false
    }
  },true)
  function show(value,title,sub){
    if(finished)return
    const n=Math.min(100,Math.round(value*100))
    if(n<percent||value<bar.value)return
    if(n!==percent){lastChange=Date.now();again.hidden=true}
    percent=n
    bar.value=value
    number.textContent=n+'%'
    box.style.setProperty('--done',n+'%')
    if((sub&&sub.includes('本机加速'))||(title&&title.includes('缓存恢复')))speed('本机加速')
    if(title&&phase.textContent!==title)phase.textContent=title
    if(sub!==undefined&&note.textContent!==sub)note.textContent=sub
    if(n===100){clearInterval(hints);finished=true}
  }
  const observe=new MutationObserver(()=>{
    if(box.hidden||!box.isConnected){show(1,'已就绪','');clearInterval(hints);observe.disconnect()}
  })
  observe.observe(box,{attributes:true,attributeFilter:['hidden']})
  observe.observe(box.parentNode,{childList:true})
  const readable=n=>n>=1000000?(n/1000000).toFixed(2)+' MB':Math.ceil(n/1000)+' KB'
  const ok=(b,n)=>b instanceof ArrayBuffer&&b.byteLength===n&&new DataView(b).getUint32(0)===0x534b4931
  function quick(p,ms){
    return Promise.race([p,new Promise(resolve=>setTimeout(resolve,ms))])
  }
  // Separate slots for shared assets and a small rotating set for mountains.
  // HTTP caching is sufficient when private browsing or a quota blocks IDB.
  function storage(key,op,value) {
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('iskiing.mountains',1)
      req.onerror=req.onblocked=()=>reject(Error('缓存不可用'))
      req.onupgradeneeded=()=>req.result.createObjectStore('packs')
      req.onsuccess=()=>{
        const db=req.result
        try{
          const tx=db.transaction('packs',op==='get'?'readonly':'readwrite')
          const table=tx.objectStore('packs')
          const io=op==='put'?table.put(value,key):table[op](key)
          tx.oncomplete=()=>resolve(io.result)
          tx.onerror=tx.onabort=()=>reject(Error('缓存读写失败'))
        }catch(e){reject(e)}
        finally{db.close()}
      }
    })
  }
  function checksum(bytes){
    let hash=2166136261
    for(const n of new Uint8Array(bytes))hash=Math.imul(hash^n,16777619)
    return hash
  }
  async function remember(key,url,bytes){
    if(!key)return
    try{
      await storage(key,'put',{url,bytes,check:checksum(bytes)})
      try{localStorage.setItem('iskiing.saved.'+key,url)}catch{}
    }catch{}
  }
  async function cached(key,url,valid){
    try{
      try{if(localStorage.getItem('iskiing.saved.'+key)!==url)return}catch{}
      const saved=await quick(storage(key,'get'),450)
      if(saved&&saved.url===url){
        const buf=saved.bytes
        if(buf instanceof ArrayBuffer&&valid(buf)&&(saved.check==null||saved.check===checksum(buf)))return buf
        void storage(key,'delete').catch(()=>{})
      }
    }catch{}
  }
  function observed(url){
    const item=performance.getEntriesByName?.(new URL(url,location.href).href)?.slice(-1)[0]
    return item?.transferSize===0&&item?.decodedBodySize>0?'http':'network'
  }
  // Use decoded sizes for precompressed content. Unknown-size files report
  // completed stages instead of guessing bytes from a compressed length.
  async function transfer(url,n,report,signal,cache='force-cache'){
    const ctl=new AbortController()
    const stop=()=>ctl.abort()
    let timer
    function refresh(){
      clearTimeout(timer)
      timer=setTimeout(stop,16000)
    }
    if(signal?.aborted)stop()
    signal?.addEventListener('abort',stop,{once:true})
    refresh()
    try{
      const res=await fetch(url,{cache,signal:ctl.signal})
      if(!res.ok)throw Object.assign(Error('资源暂时不可用 ('+res.status+')'),{status:res.status})
      if(!n&&!res.headers.has('Content-Encoding')){
        const bytes=Number(res.headers.get('Content-Length'))
        if(bytes>0&&bytes<8000000)n=bytes
      }
      if(!n||!res.body?.getReader)return await res.arrayBuffer()
      const reader=res.body.getReader()
      const all=new Uint8Array(n)
      let pos=0
      while(true){
        const {value,done}=await reader.read()
        if(done)break
        refresh()
        if(pos+value.length>n){await reader.cancel();throw Error('资源长度异常')}
        all.set(value,pos)
        pos+=value.length
        if(report)report(pos,n)
      }
      if(pos!==n)throw Error('资源不完整')
      return all.buffer
    }finally{
      clearTimeout(timer)
      signal?.removeEventListener('abort',stop)
    }
  }
  async function get(url,n,first){
    const key=first?'starter':'detail'
    if(first)show(.06,'正在检查本机缓存','相同版本的雪场可以直接复用')
    const saved=await cached(key,url,b=>ok(b,n))
    if(saved){
      if(first){box.dataset.source='local';show(.77,'已从缓存恢复雪场','本机加速 · 无需重新下载地形')}
      return saved
    }
    if(first)show(.08,'正在加载雪场','地形与三维引擎并行加载')
    const buf=await transfer(url,n,first?(pos,total)=>{
      const ratio=pos/total
      const message=ratio<.42?'正在读取雪场地形':ratio<.82?'正在载入建筑与索道':'正在读取雪道与林地'
      show(.08+.67*ratio,message,'已读取 '+readable(pos)+' / '+readable(total))
    }:null)
    if(!ok(buf,n))throw Error('雪场数据不完整')
    if(first){
      box.dataset.source=observed(url)
      const hit=box.dataset.source==='http'
      show(.77,hit?'已从浏览器缓存恢复雪场':'雪场数据已就绪',hit?'本机加速 · 已复用地形':'正在准备三维画面')
    }
    void remember(key,url,buf)
    return buf
  }
  const site=area.startsWith('nz-')?resource+'site.bin':'/global/sites/'+area+'.bin',kit='/global/kits.glb',catalog='/global/catalog.bin'
  function slot(path){
    if(path===kit)return 'kit'
    if(path===catalog)return 'catalog'
    if(path===resource+'atlas.json')return 'plan'
    if(path===site||path.startsWith('/global/sites/')){
      let hash=0
      for(const c of path)hash=Math.imul(hash,31)+c.charCodeAt(0)
      return 'site'+(hash&7)
    }
  }
  let kitFraction=0,siteFraction=0,codeFraction=0
  function progress(path,amount,source){
    if(finished)return
    if(plan&&path.endsWith('/atlas.json')){
      show(.12+.56*amount,source?'雪道图已就绪':'正在读取雪道图',source&&source!=='network'?'本机加速 · 已复用线路资料':'优先加载雪道和索道位置')
      return
    }
    if(path===catalog){
      show(.1+.55*amount,source?'雪场目录已就绪':'正在读取全球雪场目录',source&&source!=='network'?'本机加速 · 已复用目录':'先加载名称和位置，选中后再读取地形')
      return
    }
    if(!play&&!lodge&&!known)return
    if(path==='code')codeFraction=Math.max(codeFraction,amount)
    else if(path===kit)kitFraction=Math.max(kitFraction,amount)
    else if(path===site)siteFraction=Math.max(siteFraction,amount)
    else return
    const ready=siteFraction===1&&kitFraction===1
    const reused=[box.dataset.kit,box.dataset.site].filter(s=>s==='http'||s==='local').length
    const msg=ready?'正在准备三维画面':siteFraction===1?'正在载入滑手与缆车':path==='code'&&!siteFraction?'正在启动滑雪引擎':'正在读取雪场地形'
    const status=reused===2?'本机加速 · 已复用地形、滑手和缆车':
      reused?'本机加速 · 已复用'+(box.dataset.kit&&box.dataset.kit!=='network'?'滑手和缆车':'雪场地形'):
      ready?'雪场资源已就绪':path===kit?'已读取 '+readable(amount*versions[kit][1])+' / '+readable(versions[kit][1]):'只加载你选择的雪场'
    show(.07+.21*codeFraction+.08*siteFraction+.14*kitFraction,msg,status)
  }
  function revision(path){
    return versions[path]||versions[path.startsWith('/resorts/')?'/resorts/':path.slice(0,path.lastIndexOf('/')+1)]
  }
  function versioned(path){
    const spec=revision(path)
    return spec?path+'?v='+spec[0]:path
  }
  async function asset(path,signal){
    const spec=revision(path)
    if(!spec)return fetch(path,{signal})
    const n=spec[1],url=versioned(path)
    const key=slot(path)
    if(!key)return fetch(url,{signal,cache:'force-cache'})
    const valid=b=>{
      if(b.byteLength<12||n&&b.byteLength!==n)return false
      const header=new DataView(b)
      return path===kit?header.getUint32(0)===0x676c5446&&header.getUint32(8,true)===b.byteLength:
        header.getUint16(0)===0x1f8b||header.getUint8(0)===123
    }
    let buf=await cached(key,url,valid),source='local'
    if(!buf){
      const report=(pos,total)=>progress(path,pos/total)
      try{
        buf=await transfer(url,n,report,signal)
        if(!valid(buf))throw Error('资源不完整')
      }catch(e){
        if(signal?.aborted||e.status>=400&&e.status<500)throw e
        if(!finished){speed('自动重试');note.textContent='连接暂时中断，正在重新读取资源'}
        await new Promise(r=>setTimeout(r,360))
        buf=await transfer(url,n,report,signal,'reload')
        if(!valid(buf))throw Error('资源不完整')
        if(!finished)speed('已恢复')
      }
      source=observed(url)
      void remember(key,url,buf)
    }
    const label=key.startsWith('site')?'site':key
    box.dataset[label]=source
    progress(path,1,source)
    return new Response(buf)
  }
  // Hand the early request to its consumer once, including when the network
  // finishes before JS evaluation. Cancellable previews never share a signal.
  const primed=new Map()
  function prime(path){
    const p=asset(path)
    p.catch(()=>{})
    primed.set(path,p)
  }
  function layer(path,signal){
    if(!signal&&primed.has(path)){
      const p=primed.get(path)
      primed.delete(path)
      return p
    }
    return asset(path,signal)
  }
  function preload(list){
    const targets=new Set(list.flatMap(k=>chunks[k]||[k]))
    let loaded=0,reused=0
    for(const url of targets){
      const link=document.createElement('link')
      const image=url.split('?')[0].endsWith('.webp'),css=url.endsWith('.css')
      link.rel=image||css?'preload':'modulepreload'
      if(image){
        link.as='image'
        link.fetchPriority=url===chunks.globe[0]?'high':plan?'auto':'low'
      }
      else{
        link.crossOrigin='anonymous'
        if(css)link.as='style'
      }
      link.href=url
      if(!collection&&!globe&&!local&&!plan)link.onload=()=>progress('code',++loaded/targets.size)
      if(globe&&!atlas)link.onload=()=>{
        loaded++
        if(observed(url)==='http')reused++
        const text=reused?'本机加速 · 已复用 '+reused+' 项资源':saving?'省流模式 · 只加载轻量图层':'高清图层稍后补齐'
        show(.09+.58*loaded/targets.size,loaded<targets.size*.55?'正在展开地球':'正在点亮雪场标记','已就绪 '+loaded+' / '+targets.size+' 项 · '+text)
      }
      document.head.append(link)
    }
  }
  window.snowLaunch={
    show,layer,versioned,saving,
    engine:()=>progress('code',1),
    first:local?get(starter,+starterSize,true).catch(()=>null):null,
    more:()=>get(detail,+detailSize,false),
    clear:()=>storage('starter','delete').catch(()=>{}),
  }
  if(view==='buddy'){
    show(.08,'正在准备搭子体验','仅含虚构资料，演示不会扣款')
    preload(['buddy'])
  }else if(collection){
    show(.08,'正在打开雪场图鉴','按需加载封面，选中后再读取三维地形')
    if(view==='world')preload(['collection','world'])
    else if(view==='running'){
      prime(catalog)
      preload(['collection','running'])
    }else{
      const zone=view==='china'?'CN':query.get('zone')
      const hero=zone==='CN'?'chongli':zone==='EU'?'dolomiti':zone==='NA'?'whistler':zone==='NZ'?'cardrona':'niseko'
      preload(['collection',versioned('/resorts/'+hero+'/cover.webp')])
    }
  }else if(flatOnly){
    show(.08,'正在切换平面图','当前浏览器不支持三维画面，可沿雪道预览')
  }else if(globe){
    if(view==='earth'||view==='map')box.style.setProperty('--globe-preview','url("'+chunks.globe[0]+'")')
    if(atlas){
      show(.08,'正在打开雪场目录','优先复用本机保存的地图资料')
      prime(catalog)
    }else show(.08,'正在展开地球','先加载地表预览，选定雪场再下载地形')
    preload([...(view==='earth'||view==='map'?[chunks.globe[0]]:[]),'earth',...(view==='earth'?['globe']:['panel']),...(atlas?['directory']:[]),...(view==='map'?['map']:[])])
  }else{
    if(plan){
      show(.1,'正在绘制雪道图','只需加载平面地图')
      prime(resource+'atlas.json')
    }
    else if(!local&&/^[a-z0-9][a-z0-9-]{0,47}$/.test(area)){
      show(.06,'正在检查本机缓存','滑手和缆车可以跨雪场复用')
      prime(site)
      prime(kit)
    }
    preload(plan?['plan',versioned(resource+'locator.webp')]:['main',...(lodge?['lodge']:play?['ride']:known?['exhibit','exhibitData']:['exhibit']),...(!local&&!plan?['model']:[])])
  }
})()
