"""Publish the derivative database, terrain source audit and lightweight credits.

Run after pack.py, catalogue.py, kits.mjs, roads.py and transport.py. Never add the meshes or DEM
payloads to the Open Database License download.
"""
from __future__ import annotations

import gzip
import hashlib
import json
import zipfile
from pathlib import Path

from catalogue import put
from sources import CREDIT, EXPORT, ODBL, STAGE, pack, save
from terrain import COP_TILE, COPERNICUS, TERRARIUM

HERE = Path(__file__).resolve().parent
ARCHIVE = "open-slopes.zip"
TOPO = "https://github.com/tilezen/joerd/blob/master/docs/attribution.md"
COP = "https://registry.opendata.aws/copernicus-dem/"


def digest(b):
    return hashlib.sha256(b).hexdigest()


def file_info(path):
    data = (EXPORT / path).read_bytes()
    return {"bytes": len(data), "sha256": digest(data)}


def check_inventory(folder, ids):
    expected = {str(key) + ".bin" for key in ids}
    actual = {file.name for file in (EXPORT / folder).glob("*.bin")}
    extras, missing = sorted(actual - expected), sorted(expected - actual)
    if extras or missing:
        raise ValueError(f"Unexpected {folder} inventory. Extra {extras[:8]}, missing {missing[:8]}. "
                         "Build into a clean ISKIING_GLOBAL_OUTPUT directory.")


def notice(date):
    return f"""爱滑雪么 · iskiing.me · 全球滑雪线路数据库 · {date}

{CREDIT}
{ODBL}

经筛选、投影、量化、命名和重排后的衍生数据库以开放数据库许可证 ODbL 1.0 提供。
来源为 https://openskidata.org/ 的公开日快照，原始数据哈希见 sources.json。
本包不含实景模型、地形栅格、图片和游戏。这里只收录能关联至包含下坡线的场区，
部分场区共享线路，不能把各场数字相加作为去重总数。请勿用作现场导航或开放状态依据。

catalog.json 为全部场区。areas 是普通场区，featured 是崇礼双场合图。
sources.json 为来源、快照、许可及统计。sites.ndjson 每行一座雪场。
previews.ndjson 为简图，北向上，坐标系 320 × 180。每条线含类型和二维坐标数组。
decode.py 为随附的 Python 3 解码示例，开放给公众使用、复制和修改。
解压后运行 python3 decode.py --site chongli > chongli.geojson 可得到一份标准经纬度线路图。
运行 python3 decode.py --all > all.geojson 转出所有真实场区。共享线路按所属场区分别输出。

每行数据的 origin 是 WGS84 [经度, 纬度]，metres 是每纬度、经度分别对应的米数。
r 为自高处到低处的下坡线，l 为自低处到高处的上山线。平线沿用源数据顺序。
每条记录为 [区域内编号, 名称, 类型, 三维长米, 水平长米, 补充信息, 所属场, 来源编号, 坐标差分]。
下坡线的类型为难度，补充信息为有无夜间照明。上山线的类型为设施类型，
补充信息依次是额定人数、运行秒数、是否有防风罩。未知数值为 null。
所属场为空时使用当前场区编号。来源编号 w/n/r 表示 OpenStreetMap 线、节点、关系，s 表示 Skimap.org。
坐标差分每三个整数一组，依次为向北、向东、海拔的增量，单位均为 0.1 米。
每条线从 [0,0,0] 开始累加。转经纬度时向东分量除以 metres[1] 后加到 origin[0]，
向北分量除以 metres[0] 后加到 origin[1]。海拔为累加后的绝对值，不需添加场区基准高程。
"""


def preview(data):
    kinds = ["easy", "intermediate", "advanced", "unknown", "lift"]
    out = []
    if data[0] != 1:
        raise ValueError("Unexpected preview schema")
    i = 1
    while i < len(data):
        count = data[i] & 31
        kind = kinds[data[i] >> 5]
        i += 1
        if i + count*2 > len(data) or count < 2:
            raise ValueError("Truncated preview")
        points = [[data[u]*1.25, data[u+1]*.75] for u in range(i, i+count*2, 2)]
        out.append([kind, points])
        i += count*2
    return out


def export():
    catalog = json.loads((EXPORT / "catalog.json").read_bytes())
    meta = json.loads((EXPORT / "sources.json").read_bytes())
    if catalog["license"] != ODBL or catalog["credit"] != CREDIT or catalog["date"] != meta["date"]:
        raise ValueError("Catalogue attribution or snapshot mismatch")
    date = catalog["date"]
    staged = [catalog["featured"], *catalog["areas"]]
    for folder in ("sites", "traces"):
        check_inventory(folder, (item["id"] for item in staged))
    transport = json.loads((EXPORT / 'transport/index.json').read_bytes())
    check_inventory("transport", ["world", "routes", *(s.lower() for s in transport["scopes"] if s != "*")])
    hashes = json.loads((STAGE / "tile-hashes.json").read_bytes())
    cop_hash = hashes.pop(COP_TILE + ".tif")
    terrain = {
        "description": "Reprojected and interpolated elevation grids and simplified terrain. Separate source terms apply.",
        "global": {
            "source": "https://registry.opendata.aws/terrain-tiles/",
            "terms": TOPO,
            "template": TERRARIUM + "{z}/{x}/{y}.png",
            "tiles": len(hashes),
            "sha256": digest(pack(sorted(hashes.items())).encode()),
        },
        "chongli": {
            "source": COP, "areas": ["chongli", "genting", "wanlong"],
            "url": f"{COPERNICUS}{COP_TILE}/{COP_TILE}.tif", "sha256": cop_hash,
        },
    }
    manifest = {
        "date": date, "v": catalog["v"], "credit": CREDIT, "license": ODBL,
        "source": meta["source"], "terms": "credits.html", "database": ARCHIVE,
        "terrain": terrain, "shared": {},
        "columns": ["id", "siteBytes", "siteSha256", "previewBytes", "previewSha256"],
        "files": [],
    }
    archive = EXPORT / ARCHIVE
    temp = archive.with_suffix(".partial")

    def entry(name):
        info = zipfile.ZipInfo(name, tuple(map(int, date.split("-"))) + (0, 0, 0))
        info.create_system = 3
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o100644 << 16
        return info

    with zipfile.ZipFile(temp, "w") as z:
        z.writestr(entry("README.txt"), notice(date).encode())
        z.writestr(entry("catalog.json"), (EXPORT / "catalog.json").read_bytes())
        z.writestr(entry("sources.json"), (EXPORT / "sources.json").read_bytes())
        z.writestr(entry("decode.py"), (HERE / "decode.py").read_bytes())

        with z.open(entry("sites.ndjson"), "w") as out:
            for area in staged:
                key = area["id"]
                encoded = (EXPORT / "sites" / (key+".bin")).read_bytes()
                model = json.loads(gzip.decompress(encoded))
                if model["date"] != date or model["area"] != area or model["license"] != ODBL or model["credit"] != CREDIT:
                    raise ValueError("Stale model for " + key)
                record = {k: model[k] for k in (
                    "v", "id", "sources", "origin", "metres", "span", "r", "l", "indoor",
                )}
                raw = (STAGE / "raw" / (key+".json")).read_bytes()
                if record != json.loads(raw):
                    raise ValueError("Source geometry mismatch for " + key)
                out.write(raw)
                trace = (EXPORT / "traces" / (key+".bin")).read_bytes()
                manifest["files"].append([key, len(encoded), digest(encoded), len(trace), digest(trace)])

        with z.open(entry("previews.ndjson"), "w") as out:
            for area in staged:
                key = area["id"]
                trace = (EXPORT / "traces" / (key+".bin")).read_bytes()
                out.write((pack({"id": key, "lines": preview(trace)}) + "\n").encode())

    with zipfile.ZipFile(temp) as z:
        if z.testzip() is not None:
            raise ValueError("ZIP integrity check failed")
    temp.replace(archive)
    page = (HERE / "credits.html").read_text()
    cn = transport['scopes']['CN']
    routes = transport['routes']
    for scope, entry_info in [*transport['scopes'].items(), ('routes', routes)]:
        path = 'transport/' + ('world' if scope == '*' else scope.lower()) + '.bin'
        info = file_info(path)
        if any(entry_info[k] != v for k,v in info.items()):
            raise ValueError('Stale transport file ' + path)
    for label, value in {
        "date": date, "areas": f'{len(catalog["areas"]):,}', "runs": f'{catalog["runs"]:,}',
        "lifts": f'{catalog["lifts"]:,}', "archive": ARCHIVE, "size": f'{archive.stat().st_size/1048576:.1f}',
        "credit": CREDIT, "license": ODBL, "terrain": TOPO, "cop": COP,
        "cnrail": f"{cn['rail'] + cn['highspeed']:,}", "cnfast": f"{cn['highspeed']:,}",
        "pairs": str(routes['pairs']), "roaddate": routes['date'],
    }.items():
        page = page.replace("{{" + label + "}}", value)
    if "{{" in page:
        raise ValueError("Unresolved page label")
    put(EXPORT / "credits.html", page.encode())
    for name in ["catalog.json", "catalog.bin", "sources.json", "kits.glb", "cabins.glb", "credits.html",
                 "transport/index.json", ARCHIVE]:
        manifest["shared"][name] = file_info(name)
    save(EXPORT / "manifest.json", manifest)
    print(len(staged), "models, archive", archive.stat().st_size, "bytes")
    print("Total published bytes", sum(f.stat().st_size for f in EXPORT.rglob("*") if f.is_file()))


if __name__ == "__main__":
    export()
