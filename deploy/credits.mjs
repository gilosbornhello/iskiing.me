/** Keep full redistribution notices alongside the web build, including the offline edition. */
import {readFile,writeFile} from 'node:fs/promises'

const header=`爱滑雪么 · iskiing.me · 云顶滑雪公园微缩模型
资料快照 2026-12-16

本项目为独立制作的观赏模型。地形等比例缩小，建筑、树木、雪具、灯光、竞技场地和人物动作由程序建模。雪场运营信息以现场和官方公告为准。

地图与基础线形
© OpenStreetMap contributors
https://www.openstreetmap.org/copyright
Open Database License (ODbL) 1.0
https://opendatacommons.org/licenses/odbl/1-0/
包含 OSM 的线路和建筑数据库及其衍生线路数据以 ODbL 1.0 提供，可从「数据来源」下载或读取本站以下文件。
/resorts/yunding/survey.json
/resorts/yunding/atlas.json
survey.json 的二维坐标依次为北、西方向的地面米数。
atlas.json 使用北、上、东坐标，单位为实地米。高程零点 1570 米。
原点经度 115.418°，纬度 40.948°。地形高程和三维模型的各自来源声明独立保留。

地形
produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
Copernicus DEM GLO-30
https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM
https://registry.opendata.aws/copernicus-dem/

云顶雪道、索道、场地
https://www.chonglihuaxue.com/info.asp?id=239
https://www.chonglihuaxue.cn/info.asp?id=169
https://interstar-ids.com/xuechang/yunding
https://www.secretgardenresorts.com/cp/?lang=zh-cn
https://www.secretgardenresorts.com/gywm/?lang=zh-cn
https://www.sport.gov.cn/n20001280/n20067662/n20067613/c23782170/content.html
https://medias1.fis-ski.com/pdf/2022/SB/6072/2022SB6072RLQ.pdf
https://medias4.fis-ski.com/pdf/2022/FS/8075/2022FS8075RLQ.pdf
https://www.fis-ski.com/snowboard-park-and-pipe/news/2021-22/beijing-2022-slopestyle-course-revealed
https://www.olympic.sk/sites/default/files/field_media_file/2021-12/Freestyle%20Skiing%26Snowboard-Team%20Leaders%27%20Guide.pdf#page=81
https://assets.fis-ski.com/f/252177/9bd14f7a20/freestyle-course-standards-manual-2023.pdf#page=2
https://www.olympedia.org/results/19020142
https://www.olympedia.org/results/19020092
https://www.olympedia.org/results/19020050
https://www.olympedia.org/results/19020056
https://www.olympedia.org/results/19020062
https://www.olympedia.org/results/19020790
https://www.olympedia.org/results/19020670
https://www.ridgetide.cn/maps/yunding/

网站运行组件与字体的原始许可文本
Third-party notices
`
const notices=[['Three.js and bundled addons','three/LICENSE'],['Meshoptimizer decoder','meshoptimizer/LICENSE.md'],
  ['Lucide and Feather icons','lucide/LICENSE'],['Manrope','@fontsource-variable/manrope/LICENSE']]
let out=header
for(const [title,file] of notices){
  out+='\n---------- '+title+' ----------\n\n'+(await readFile('node_modules/'+file,'utf8')).trim()+'\n'
}
await writeFile('public/credits.txt',out)
