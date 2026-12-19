# 全球自动跟滑雪场名单

[按国家或地区选雪场](https://www.iskiing.me/?view=world) · [下载完整 CSV](https://www.iskiing.me/lodge/resorts.csv) · [查看仓库中的名单](../public/lodge/resorts.csv)

打开 CSV，按「国家和地区」或「地区码」筛选，再打开同一行的体验链接。想从云顶开始，可以在第一列搜「密苑云顶」，也可以直接[环游云顶](https://www.iskiing.me/?view=loop&resort=genting&paused=0)。

| 想做什么 | 选择哪一列 |
| --- | --- |
| 看滑手下山、搭乘上山设施、再次下滑，途中可以接管 | 自动跟滑 |
| 一直看同一座雪场上下山 | 自动环游 |
| 从不同机位看全场 | 展播 |
| 跟在单板滑手身后看换刃 | 单板刻滑 |
| 查看线路和地形 | 雪道图、场内地图、三维沙盘 |

「自动跟滑」对应网页的「连滑」，完成推荐行程后会停下。若设备无法显示三维场景，可以先打开「雪道图」。部分表格软件把网址显示为纯文本，复制整个单元格到浏览器即可。

## 收录范围

3.0 版的 1,000 座雪场覆盖 61 个国家和地区。其中[中国 71 座](https://www.iskiing.me/?view=world&country=CN)、[日本 102 座](https://www.iskiing.me/?view=world&country=JP)、[欧洲 525 座](https://www.iskiing.me/?view=world&region=EU)、[北美洲 200 座](https://www.iskiing.me/?view=world&region=NA)、[新西兰 21 座](https://www.iskiing.me/?view=world&country=NZ)。其余 81 座分布在其他地区。精选页保留原先的五组专题，包含单独标注的模拟体验。

每行对应一座有名称、地形、雪道和上山设施的独立场区。沿用[五区精选](全球精选雪场.md)中有原始下坡轨迹的雪场，新增候选根据地图线路、地形高差和地区覆盖选取。万龙和密苑云顶分开列出，合图不另计。共用线路的重复场区和另行设计的新西兰模拟雪线也不计入。

新增雪场要在手机和电脑两档地形中分别跑完单板、双板推荐行程，并检查单板刻滑起点到该段终点的轨迹。验收程序使用模拟器的滑行和换乘逻辑。仅能显示移动滑手与载具的记录仍可在[地图场区名录](https://www.iskiing.me/?view=running)查找。

本次以已有的 132 座为基准，补齐 868 座。两档地形各跑三种行程，共 6,000 次自动模拟。选站与轨迹检查见 [选站规则](../atelier/world/select.mjs)与[行程模拟](../atelier/world/simulate.mjs)，原有雪场的复测见 [world-originals.mjs](../qa/world-originals.mjs)。每座雪场使用自己的线路、地形和镜头，建筑与专题指南仅在资料齐备时提供。自动验收覆盖行程逻辑，浏览器另做代表性站点的交互验证。

雪场名称优先使用站内中文名，缺少译名时保留原文。「地图原名」保留快照提供的多语标注。「雪道段数」按地图分段计，一条雪道可能分成多段。「上山线数」包括空中索道、拖牵和魔毯等。里程、高差及模拟换乘仅供游戏参考。实际营业情况和现场路线请向雪场核实。

资料来自 OpenSkiData、OpenSkiMap.org、© OpenStreetMap 贡献者等。详见[数据来源与许可](https://www.iskiing.me/global/credits.html)和[快照说明](全球雪场数据.md)。

## 从已发布的数据复测

下列检查读取仓库内的文件，无需下载地图，也不依赖生成时的缓存。先验证名单和镜头引用，再按需复测某几站或全部行程。全量模拟耗时较长，可用 `SHARDS` 设置分组总数，以从零开始的 `SHARD` 选择分组。

```sh
node --import tsx atelier/completed.mjs --check
node --import tsx --test qa/world-catalogue.test.mjs
ONLY=genting,niseko,perisher,yongpyong node --import tsx qa/world-originals.mjs
node --import tsx qa/world-originals.mjs --all
```

## 更新下载文件

在正式名单组装完成后，从项目根目录执行以下命令。导出顺序与网页的国家和地区列表一致，文件采用带 BOM 的 UTF-8 编码和 CRLF 换行。

```sh
node --import tsx atelier/world/catalogue.mjs
node --import tsx atelier/world/catalogue.mjs --check
node --import tsx --test qa/world-catalogue.test.mjs
```

本地试排可给生成和检查命令加 `--preview`。该选项跳过正式验收名单比对。发布前请去掉该参数，重新生成并检查。
