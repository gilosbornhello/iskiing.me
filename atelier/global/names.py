"""Curated Chinese search aliases, keyed by source identity (not daily content hash)."""
from __future__ import annotations

import re

COUNTRIES = dict(pair.split(":", 1) for pair in """
AD:安道尔 AL:阿尔巴尼亚 AM:亚美尼亚 AR:阿根廷 AT:奥地利 AU:澳大利亚 AX:奥兰群岛 AZ:阿塞拜疆
BA:波黑 BE:比利时 BG:保加利亚 BR:巴西 BY:白俄罗斯 CA:加拿大 CH:瑞士 CL:智利 CN:中国 CY:塞浦路斯
CZ:捷克 DE:德国 DK:丹麦 EE:爱沙尼亚 ES:西班牙 FI:芬兰 FR:法国 GB:英国 GE:格鲁吉亚 GL:格陵兰
GR:希腊 HR:克罗地亚 HU:匈牙利 IE:爱尔兰 IL:以色列 IN:印度 IR:伊朗 IS:冰岛 IT:意大利 JP:日本
KG:吉尔吉斯斯坦 KP:朝鲜 KR:韩国 KZ:哈萨克斯坦 LB:黎巴嫩 LI:列支敦士登 LS:莱索托 LT:立陶宛
LV:拉脱维亚 MA:摩洛哥 ME:黑山 MK:北马其顿 MN:蒙古国 MX:墨西哥 NL:荷兰 NO:挪威 NZ:新西兰 PK:巴基斯坦
PL:波兰 PT:葡萄牙 RO:罗马尼亚 RS:塞尔维亚 RU:俄罗斯 SE:瑞典 SI:斯洛文尼亚 SJ:斯瓦尔巴和扬马延
SK:斯洛伐克 TR:土耳其 UA:乌克兰 US:美国 UZ:乌兹别克斯坦 XK:科索沃 ZA:南非
""".split())

CHINESE = {
    "Anhui": "安徽", "Beijing": "北京", "Chongqing": "重庆", "Gansu": "甘肃", "Guangdong": "广东",
    "Guangxi Zhuang": "广西", "Guizhou": "贵州", "Hebei": "河北", "Heilongjiang": "黑龙江",
    "Henan": "河南", "Hubei": "湖北", "Hunan": "湖南", "Inner Mongolia": "内蒙古", "Jiangsu": "江苏",
    "Jiangxi": "江西", "Jilin": "吉林", "Liaoning": "辽宁", "Ningxia Hui": "宁夏", "Qinghai": "青海",
    "Shaanxi": "陕西", "Shandong": "山东", "Shanxi": "山西", "Sichuan": "四川", "Tianjin": "天津",
    "Xinjiang Uyghur": "新疆", "Yunnan": "云南", "Zhejiang": "浙江", "Dipu": "递铺", "Fuxin": "阜新",
    "Jixian": "蓟州", "Shangzhi": "尚志", "Shenyang": "沈阳", "Xining": "西宁", "Zhangjiakou": "张家口",
}

# OSM ways/relations, or 's' + Skimap.org ID if there is no OSM area.
# Columns: public slug, preferred title, optional locality display, extra searchable aliases.
FEATURES = {
    "w533578599": ("wanlong", "万龙", "张家口 · 崇礼", "万龙滑雪场 万龙度假天堂 Wanlong 云龙通"),
    "w533579023": ("genting", "密苑云顶", "张家口 · 崇礼", "云顶滑雪公园 云顶乐园 Genting Yunding 云龙通"),
    "w507703932": ("thaiwoo", "太舞", "张家口 · 崇礼", "泰舞 Thaiwoo"),
    "w920010114": ("fulong", "富龙", "张家口 · 崇礼", "Fulong"),
    "w1313133992": ("xueruyi", "雪如意", "张家口 · 崇礼", "Xueruyi"),
    "w920010115": ("cuiyunshan", "翠云山银河", "张家口 · 崇礼", "Galaxy"),
    "w920010506": ("changchengling", "长城岭", "张家口 · 崇礼", "Changchengling"),
    "w920010113": ("shixuechuan", "拾雪川", "张家口 · 崇礼", "Shixuechuan"),
    "w533580382": ("dolomiti-china", "多乐美地", "张家口 · 崇礼", "Dolomiti"),
    "w997113561": ("xiaohaituo", "国家高山滑雪中心", "延庆", "小海陀 雪飞燕 冬奥"),
    "w46999143": ("nanshan", "南山", "密云", "Nanshan"),
    "w1127891843": ("hemu", "禾木 · 吉克普林", "阿勒泰", "Hemu Jikepulin 吉克普林 喀纳斯"),
    "w1290860691": ("koktokay", "可可托海", "阿勒泰", "Koktokay Keketuohai 富蕴"),
    "w913214961": ("jiangjunshan", "将军山", "阿勒泰", "Jiangjunshan Altay"),
    "w1350547403": ("silk-road", "丝绸之路", "乌鲁木齐", "Silk Road"),
    "w1232164322": ("beidahu", "北大湖", "吉林", "北大壶 Beidahu"),
    "w1236753988": ("songhua", "松花湖", "吉林", "万科松花湖 Songhua"),
    "w1350577159": ("yabuli", "亚布力阳光", "尚志", "Yabuli 哈尔滨"),
    "s12787": ("changbaishan", "长白山国际度假区", "白山", "Changbaishan 万达"),
    "w1354178778": ("xiling", "西岭雪山", "成都", "Xiling"),
    "w1444644800": ("qianhai", "前海冰雪世界", "深圳", "室内 雪馆 Qianhai Shenzhen"),
    "r16275599": ("guangzhou", "融创雪世界", "广州", "室内 雪馆 热雪奇迹 Guangzhou"),
    "r14756845": ("niseko", "二世古联合", "", "北海道 新雪谷 ニセコ Niseko"),
    "w488305112": ("zao", "藏王温泉", "", "山形 蔵王 樹氷 树冰 Zao"),
    "w771668333": ("hakuba", "白马八方尾根", "", "白马谷 白馬谷 长野 Hakuba"),
    "w598421263": ("furano", "富良野", "", "北海道 Furano"),
    "w938550591": ("nozawa", "野泽温泉", "", "长野 Nozawa"),
    "w377688820": ("yongpyong", "龙平", "", "平昌 Yongpyong"),
    "w474288286": ("whistler", "惠斯勒黑梳山", "", "惠斯勒 惠斯勒黑山 威士拿 不列颠哥伦比亚"),
    "w739168515": ("banff", "班夫阳光村", "", "阿尔伯塔 班芙 落基山"),
    "w1138470815": ("sun-peaks", "太阳峰", "", "加拿大"),
    "w531009607": ("vail", "韦尔", "", "维尔 科罗拉多"),
    "w918681867": ("park-city", "帕克城", "", "犹他 盐湖城"),
    "w1254863688": ("big-sky", "大天空", "", "蒙大拿"),
    "w682241434": ("deer-valley", "鹿谷", "", "犹他"),
    "w540681046": ("zermatt", "采尔马特", "", "马特洪峰 马特洪山 策马特 阿尔卑斯"),
    "w660203241": ("verbier", "韦尔比耶 · 四峡谷", "", "韦比尔 阿尔卑斯"),
    "r3545276": ("trois-vallees", "三峡谷", "", "三山谷 三谷 高雪维尔 梅里贝尔 阿尔卑斯"),
    "r19457834": ("portes-du-soleil", "太阳门", "", "阿尔卑斯"),
    "w1227560922": ("paradiski", "天堂滑雪区", "", "阿尔卑斯"),
    "w45421423": ("tignes", "蒂涅 · 瓦勒迪泽尔", "", "阿尔卑斯"),
    "r13798382": ("dolomiti", "多洛米蒂", "", "多洛米蒂超级雪场 多罗米蒂 阿尔卑斯"),
    "w539407909": ("arlberg", "阿尔贝格", "", "阿尔卑斯 圣安东"),
    "r8896547": ("amade", "阿玛德", "", "阿尔卑斯"),
    "r17228758": ("are", "奥勒", "", "Are"),
    "r6929820": ("rosa", "罗莎庄园", "", "索契 罗萨胡托"),
    "r6946649": ("gudauri", "古道里", "", "高加索"),
    "w1107815765": ("levi", "列维", "", "拉普兰"),
    "w1210019615": ("trysil", "特吕西尔", "", "Trysil"),
    "w482928467": ("cardrona", "卡德罗纳", "", "皇后镇 瓦纳卡"),
    "r6451819": ("coronet-peak", "皇冠峰", "", "皇后镇"),
    "w482928468": ("remarkables", "卓越山", "", "皇后镇"),
    "w178133225": ("perisher", "佩里舍", "", "佩里雪"),
    "w499034347": ("thredbo", "斯雷德博", "", "Thredbo"),
    "w28707473": ("catedral", "大教堂山", "", "巴里洛切 安第斯"),
    "w934046989": ("castor", "卡斯托尔山", "", "乌斯怀亚 火地岛"),
    "r3917252": ("valle-nevado", "雪谷", "", "安第斯 圣地亚哥"),
    "w608654682": ("afriski", "非洲滑雪场", "", "莱索托 马洛蒂"),
    "w608655628": ("tiffindell", "蒂芬德尔", "", "Tiffindell"),
}


def clean(text):
    # Legacy panels use HTML interpolation. Keep source strings literal and inert.
    raw = str(text or "").translate(str.maketrans('<>"&\'\u0060', "＜＞＂＆’｀"))
    return " ".join(re.sub(r"[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069]", " ", raw).split())


def short_ref(source):
    sid = source["id"]
    if source["type"] == "skimap.org":
        return "s" + str(sid)
    kind, n = sid.split("/")
    return kind[0] + n


def labels(area, fallback):
    places = area["places"] or [{}]
    place = places[0]
    loc = place.get("localized", {}).get("en", {})
    raw = clean(area["name"])
    code = place.get("iso3166_1Alpha2") or {
        "Germundö Alpin": "AX", "将军石滑雪场": "CN", "Nedover Alpinbakke": "SJ",
    }.get(raw, "ZZ")
    primary = short_ref(area["sources"][0]) if area["sources"] else "t" + fallback
    region, city = clean(loc.get("region")), clean(loc.get("locality"))
    local_names = [n.strip() for n in raw.split(",") if n.strip()]
    aliases = [raw, clean(loc.get("country")), region, city]
    name = local_names[0] if local_names else ""
    if code == "CN":
        region, city = CHINESE.get(region, region), CHINESE.get(city, city)
        name = next((n for n in local_names if re.search("[\u4e00-\u9fff]", n)), name)
        if raw == "将军石滑雪场":
            region, city = "辽宁", "大连"
    if primary in FEATURES:
        slug, name, town, terms = FEATURES[primary]
        city = town or city
        aliases.extend(terms.split())
    else:
        slug = primary
    country = COUNTRIES.get(code) or clean(loc.get("country")) or "位置待核"
    if not name:
        name = f"{city or region or country} · 未命名 {slug[-5:]}"
    local = next((n for n in local_names if n != name and re.search('[A-Za-z]', n)), raw or name)
    return {
        "id": slug, "name": name, "local": local, "country": country, "code": code,
        "region": region, "city": city, "named": bool(raw),
        "aliases": list(dict.fromkeys(alias for alias in aliases if alias and alias not in [name, local, region, city, country])),
    }
