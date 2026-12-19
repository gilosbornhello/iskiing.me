import { defineConfig } from 'vite'
import { wordmark, pageTitle } from './src/brand.ts'
import { cpSync, mkdirSync } from 'node:fs'

// The offline edition ships the original, single-file Yunding exhibit. The web
// edition loads the globe, atlas, lodge and ride code only for the chosen view.
export default defineConfig(async ({mode,command})=>{
  const standalone=mode==='miniature'
  // The dev server must not restart every time a translator edits a row.
  const languages=new URL('./deploy/locales.ts',import.meta.url).href
  return {
    plugins:[!standalone&&command==='build'&&(await import(languages)).dictionaries(),{
      name:'site-brand',
      transformIndexHtml:{order:'pre',handler:html=>html.replace('<!-- wordmark -->',wordmark())}
    },standalone&&{
      name:'portable-yunding',
      transformIndexHtml:{
        order:'pre',
        handler(html){
          return html.replace('src="/src/entry.ts"','src="/src/main.ts"')
            .replace(/<title>[^<]*<\/title>/,'<title>'+pageTitle('云顶滑雪公园 · 崇礼')+'</title>')
            .replace(/<link rel="apple-touch-icon"[^>]*>/,'')
            .replace('全球雪场</span>','中国 · 崇礼</span>')
            .replace(/<meta property="og:[^>]*>/g,'')
        }
      },
      writeBundle({dir}){
        if(!dir)return
        mkdirSync(dir,{recursive:true})
        // The double-click demo is Yunding-only. Do not embed the entire web collection.
        for(const name of ['resorts/yunding','credits.txt','mountain.svg','preview.jpg']){
          cpSync('public/'+name,dir+'/'+name,{recursive:true})
        }
      },
    }],
    build: {
      target:['chrome90','safari15','firefox100'],
      chunkSizeWarningLimit:900,
      copyPublicDir:!standalone,
      manifest:!standalone,
      modulePreload:standalone?false:{polyfill:true},
      ...(standalone?{outDir:'build/miniature',emptyOutDir:true,rolldownOptions:{output:{codeSplitting:false}}}:{
        // A handful of icon exports and shared state shouldn't each cost a
        // separate round trip in WebViews with small connection pools.
        rolldownOptions:{output:{codeSplitting:{
          includeDependenciesRecursively:false,
          groups:[
            {name:'common',minShareCount:2,test:/@oxc-project.+helpers\/esm\/|\/(?:node_modules\/lucide\/|src\/(?:brand|account|data\/assets|global\/(?:catalog|payload)|ride\/types)\.ts$)/},
            {name:'base',test:/\/src\/(?:data\/resorts|scene\/path|ui\/(?:icons|chrome))\.ts$|\/src\/styles\/base\.css/},
            {name:'geometry',test:/\/src\/scene\/(?:field|instances|motion|pipe|ambience|sound)\.ts$|\/three\/build\/three\.core\.js$/},
            {name:'mountain-tools',test:/\/src\/(?:global\/(?:site|facilities|miniatures)|ride\/sky|lodge\/(?:junctions|network))\.ts$/},
          ],
        }}}
      }),
    },
  }
})
