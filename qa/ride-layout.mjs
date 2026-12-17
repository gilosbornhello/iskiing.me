import { strict as assert } from 'node:assert'
import { launch,surface,open,click,shot,errors } from './ride-qa.mjs'
const browser=await launch()
const measurements=[]
try {
  const desktop=!!process.env.RIDE_DESKTOP
  const page=await surface(browser,desktop?1360:390,desktop?800:844,!desktop,!desktop)
  const safe=process.env.RIDE_SAFE?await page.context().newCDPSession(page):null
  const query=process.env.RIDE_QUERY||'view=play&resort=chongli&route=8C&gear=board&at=.12&time=sunset'
  const name=process.env.RIDE_NAME||(process.env.RIDE_WEBKIT?'wk':'layout')
  await open(page,query)
  const measure=async (id,insets)=>{
    const data=await page.evaluate(({top,right,bottom,left})=>{
      const targets=[...document.querySelectorAll('#ride :is(button,input,a)')].filter(n=>{
        const rect=n.getBoundingClientRect()
        return rect.width>0 && rect.height>0 && getComputedStyle(n).visibility==='visible'
      })
      const bad=[],out=[],overlap=[]
      targets.forEach(n=>{
        const r=n.getBoundingClientRect()
        const middle=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
        if (r.left<left-.5 || r.top<top-.5 || r.right>innerWidth-right+.5 || r.bottom>innerHeight-bottom+.5) out.push(n.outerHTML.slice(0,100))
        if (!middle || !n.contains(middle)) bad.push([n.getAttribute('aria-label')||n.innerText,middle?.outerHTML?.slice(0,70)])
      })
      const parts=[...document.querySelectorAll('#ride :is(.rd-title,.rd-tools,.rd-next,.rd-timing,.rd-gauge,.rd-overview,.rd-actions,.rd-start .rd-primary,.rd-thumbs button,.rd-keyboard,.rd-joy button,.rd-stance,.rd-lift)')]
        .filter(p=>p.offsetWidth>0 && p.offsetHeight>0 && getComputedStyle(p).visibility==='visible')
      for (let i=0;i<parts.length;i++) for (let j=0;j<i;j++) {
        const a=parts[i].getBoundingClientRect(),b=parts[j].getBoundingClientRect()
        const w=Math.min(a.right,b.right)-Math.max(a.left,b.left), h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
        if (w>3 && h>3) overlap.push([parts[i].dataset.hold??parts[i].classList[0],parts[j].dataset.hold??parts[j].classList[0],Math.ceil(w),Math.ceil(h)])
      }
      return {bad,out,overlap}
    },insets)
    console.log('layout',id,JSON.stringify(data))
    measurements.push(data)
  }
  const sizes=process.env.RIDE_SIZES?JSON.parse(process.env.RIDE_SIZES):safe?
    [[393,852,59,0,34],[852,393,0,59,21],[375,812,44,0,34],[812,375,0,44,21],
      [360,800,31,0,24],[800,360,0,32,24],[640,320,0,24,16],[568,320,0,25,20]]:desktop?
    [[901,650],[960,540],[1024,768],[1100,640],[1131,728],[1170,660],[1280,720],[1366,768],[1440,900],[1680,1050]]:
    [[390,844],[320,568],[360,640],[393,852],[568,320],[667,375],[844,390],[932,430],[768,1024],[1024,768]]
  for (const [w,h,top=0,side=0,bottom=0] of sizes) {
    await page.setViewportSize({width:w,height:h})
    const insets={top,left:side,right:side,bottom}
    await safe?.send('Emulation.setSafeAreaInsetsOverride',{insets})
    await shot(page,name+'-'+w+'x'+h,210)
    await measure(w+'x'+h,insets)
  }
  await page.setViewportSize(desktop?{width:1280,height:720}:{width:390,height:844})
  if (!process.env.RIDE_FRAME) {
    await click(page,'start')
    await shot(page,name+'-riding',600)
    await click(page,'pause')
    await shot(page,name+'-pause')
    await click(page,'gear')
    await shot(page,name+'-kit')
    await click(page,'resume')
    await click(page,'trail')
    await shot(page,name+'-fork')
  }
  assert.deepEqual(errors,[])
  assert.equal(measurements.flatMap(d=>d.out).length,0,'off-screen controls')
  assert.equal(measurements.flatMap(d=>d.bad).length,0,'obscured controls')
  assert.equal(measurements.flatMap(d=>d.overlap).length,0,'overlapping panels')
}finally { await browser.close() }
