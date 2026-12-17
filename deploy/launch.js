// Small, independent of Three.js. Starts reading the mountain even on slow
// connections while the engine is still on its way. No user identifiers.
;(()=>{
  const script=document.currentScript
  const {starter,detail,starterSize,detailSize,home}=script.dataset
  const box=document.getElementById('loader')
  const bar=box.querySelector('progress')
  const number=box.querySelector('.load-number')
  const phase=box.querySelector('strong')
  const note=box.querySelector('.load-note')
  const tip=box.querySelector('.load-tip')
  const query=new URLSearchParams(location.search)
  const view=query.get('view')||home
  const level=query.get('resort')
  const plan=view==='plan'
  const globe=!!home&&['earth','map','passport','expedition','search','trials','guide','cinema'].includes(view)
  const local=!plan&&!globe&&(!home||level==='yunding'||(!level&&view!=='mountain'))
  const tips=globe?['拖动地球，找找下一座想去的雪山','搜雪场名，可以直接飞到山脚','完成一趟下滑，在「我的雪季」留下足迹']:
    ['双指放大雪场，看看林间的滑手','点一条雪道，跟着滑手穿过弯道','换到第一视角，看雪道在脚下展开','试试从山脚坐缆车回到山顶']
  let turn=0,percent=0,finished=false
  const hints=setInterval(()=>{ if(!box.hidden)tip.textContent=tips[++turn%tips.length] },3200)
  tip.textContent=tips[0]
  function show(value,title,sub){
    if(finished)return
    const n=Math.min(100,Math.round(value*100))
    if(n>=percent){
      percent=n
      bar.value=value
      number.textContent=n+'%'
      box.style.setProperty('--done',n+'%')
      if(title&&phase.textContent!==title)phase.textContent=title
      if(sub!==undefined&&note.textContent!==sub)note.textContent=sub
    }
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
  // Some private webviews acknowledge CacheStorage.put but discard it on
  // navigation. Use a bounded, two-record IndexedDB store with native HTTP
  // caching underneath. The fingerprint is checked before every reuse.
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
  async function remember(url,bytes){
    const key=url===starter?'starter':'detail'
    try{
      await storage(key,'put',{url,bytes})
      try{localStorage.setItem('iskiing.saved.'+key,url)}catch{}
    }catch{} // HTTP caching still works in a private or quota-limited webview.
  }
  async function get(url,n,first){
    if(first)show(.06,'正在检查本机缓存','相同版本的雪场可以直接复用')
    try{
      let possible=true
      try{possible=localStorage.getItem('iskiing.saved.'+(first?'starter':'detail'))===url}catch{}
      const key=first?'starter':'detail'
      const saved=possible&&await quick(storage(key,'get'),650)
      if(saved&&saved.url===url){
        const buf=saved.bytes
        if(ok(buf,n)){
          if(first){box.dataset.source='local';show(.77,'已从缓存恢复雪场','本机加速 · 无需重新下载地形')}
          return buf
        }
        await storage(key,'delete')
      }
    }catch{}
    // A pre-compressed server response may not expose its decoded length.
    // Use the byte count from the build manifest instead of Content-Length.
    if(first)show(.08,'正在加载雪场','地形与三维引擎并行加载')
    const controller=typeof AbortController==='undefined'?null:new AbortController()
    let timer
    function refresh(){
      clearTimeout(timer)
      timer=setTimeout(()=>controller?.abort(),16000)
    }
    refresh()
    try{
      const res=await fetch(url,{cache:'force-cache',signal:controller?.signal})
      if(!res.ok)throw Error('资源暂时不可用')
      const reader=res.body?.getReader?.()
      let buf
      if(!reader)buf=await res.arrayBuffer()
      else{
        const all=new Uint8Array(n)
        let pos=0
        while(true){
          const {value,done}=await reader.read()
          if(done)break
          refresh()
          if(pos+value.length>n){await reader.cancel();throw Error('资源长度异常')}
          all.set(value,pos)
          pos+=value.length
          if(first){
            const ratio=pos/n
            const message=ratio<.42?'正在读取雪场地形':ratio<.82?'正在载入建筑与索道':'正在读取雪道与林地'
            show(.08+.67*ratio,message,'已读取 '+readable(pos)+' / '+readable(n))
          }
        }
        buf=all.buffer
      }
      if(!ok(buf,n))throw Error('雪场数据不完整')
      if(first){
        const item=performance.getEntriesByName?.(new URL(url,location.href).href)?.slice(-1)[0]
        const hit=item?.transferSize===0&&item?.decodedBodySize>0
        box.dataset.source=hit?'http':'network'
        show(.77,hit?'已从浏览器缓存恢复雪场':'雪场数据已就绪',hit?'本机加速 · 已复用地形':'正在准备三维画面')
      }
      void remember(url,buf)
      return buf
    }finally{clearTimeout(timer)}
  }
  window.snowLaunch={
    show,
    first:local&&starter?get(starter,+starterSize,true).catch(()=>null):null,
    more:()=>get(detail,+detailSize,false),
    clear:()=>storage('starter','delete').catch(()=>{}),
  }
  if(plan)show(.1,'正在绘制雪道图','只需加载平面地图')
  else if(!local)show(.08,globe?'正在展开地球':'正在定位雪场',globe?'按需加载雪场资料':'优先复用本机资源')
})()
