import { defineConfig } from 'vite'
import { cpSync, mkdirSync } from 'node:fs'

// The offline edition ships the original, single-file Yunding exhibit. The web
// edition loads the globe, atlas, lodge and ride code only for the chosen view.
export default defineConfig(({mode})=>{
  const standalone=mode==='miniature'
  return {
    plugins:standalone?[{
      name:'portable-yunding',
      transformIndexHtml:{
        order:'pre',
        handler(html){
          return html.replace('src="/src/entry.ts"','src="/src/main.ts"')
            .replace('<title>iSkiing · 环球雪境 3D</title>','<title>云顶滑雪公园 · 崇礼 | iSkiing 微缩雪场</title>')
            .replace('全球雪场</span>','中国 · 崇礼</span>')
            .replace(/<meta property="og:[^>]*>/g,'')
        }
      },
      writeBundle({dir}){
        if(!dir)return
        mkdirSync(dir,{recursive:true})
        for(const name of ['resorts','credits.txt','mountain.svg','preview.jpg']){
          cpSync('public/'+name,dir+'/'+name,{recursive:true})
        }
      },
    }]:[],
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
            {name:'common',minShareCount:2,test:/@oxc-project.+helpers\/esm\/|\/(?:node_modules\/lucide\/|src\/(?:account|data\/assets|global\/(?:catalog|payload)|ride\/types)\.ts$)/},
            {name:'base',test:/\/src\/(?:data\/resorts|scene\/path|ui\/(?:icons|chrome))\.ts$|\/src\/styles\/base\.css/},
            {name:'geometry',test:/\/src\/scene\/(?:field|instances|motion|pipe|ambience|sound)\.ts$|\/three\/build\/three\.core\.js$/},
            {name:'mountain-tools',test:/\/src\/(?:global\/(?:site|facilities|miniatures)|ride\/sky|lodge\/(?:junctions|network))\.ts$/},
          ],
        }}}
      }),
    },
  }
})
