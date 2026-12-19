"""Check the release artifacts without editing any of them or opening external links."""
from hashlib import sha256
from pathlib import Path, PurePosixPath
from zipfile import ZipFile
from urllib.parse import urlsplit,unquote
import argparse
import gzip
import json
import posixpath
import re
import stat

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"release"
PRESENT="云顶本地演示"
SITE="www.iskiing.me"
DEMO=PRESENT+".zip"
SOURCE="iskiing.me-source.zip"
PORTABLE="云顶滑雪公园.html"
FILMS={"云顶一分钟.mp4","云顶Blender展播.mp4"}


def digest(stream):
    h=sha256()
    while chunk:=stream.read(1024*512):
        h.update(chunk)
    return h.hexdigest()


def local(path):
    with path.open("rb") as f:
        return digest(f)


def safe(name):
    p=PurePosixPath(name)
    assert name and p.as_posix()==name and not p.is_absolute() and ".." not in p.parts,name
    assert not any(part in {".git",".venv","node_modules","__pycache__",".ssh",".DS_Store"}
                   or part.startswith(".env") for part in p.parts),name
    assert p.suffix.lower() not in {".key",".pem",".p12",".pfx",".pyc",".log",".tmp"},name


def manifest(text):
    entries={}
    for line in text.splitlines():
        code,name=line.split("  ",1)
        safe(name)
        assert name not in entries and re.fullmatch(r"[0-9a-f]{64}",code),name
        entries[name]=code
    return entries


def inventory(z,prefix=""):
    out={}
    for item in z.infolist():
        safe(item.filename)
        assert item.filename.startswith(prefix) and item.file_size>0,item.filename
        name=item.filename[len(prefix):]
        assert not item.is_dir() and stat.S_ISREG(item.external_attr>>16),name
        assert name not in out,name
        with z.open(item) as f:
            out[name]=digest(f)
    return out


def check_docs(z,contents):
    n=0
    for name in contents:
        if not (name.endswith(".md") or name=="docs/云顶项目说明.html"):
            continue
        raw=z.read("iskiing.me/"+name).decode("utf-8")
        links=re.findall(r"\]\(([^)]*)\)",raw) if name.endswith(".md") else re.findall(r'(?:href|src)="([^"]+)"',raw)
        for href in links:
            url=urlsplit(href)
            if url.scheme or not url.path:
                continue
            target=posixpath.normpath(posixpath.join(posixpath.dirname(name),unquote(url.path)))
            assert target in contents,(name,target)
            n+=1
    print("Source documentation local links",n)


def verify(require_movies):
    hashes=manifest((OUT/"SHA256SUMS").read_text())
    for name,code in hashes.items():
        assert local(OUT/name)==code,name
    for name in [DEMO,SOURCE,PORTABLE,SITE+"-static.zip",SITE+"-tencent.zip","开始演示.html"]:
        assert name in hashes,name
    if require_movies:
        assert FILMS<=set(hashes)
    with ZipFile(OUT/SOURCE) as z:
        data=inventory(z,"iskiing.me/")
        check_docs(z,data)
        assert {"Yunding-1000.blend","打开云顶模型.command","index.html","public/resorts/yunding/model.glb",
                "output/pdf/云顶雪道全图.pdf","output/pdf/云顶微缩雪场项目说明.pdf","atelier/data/yunding/runs.csv"}<=set(data)
        assert z.getinfo("iskiing.me/打开云顶模型.command").external_attr>>(16)&0o111
        assert {n for n in data if n.endswith(".zip")}=={"public/global/open-slopes.zip"}
        assert {"public/global/sites/chongli.bin","public/global/catalog.bin","public/globe.jpg",
                "src/earth/index.ts","src/ride/index.ts","src/lodge/index.ts"}<=set(data)
        for name,code in data.items():
            assert not name.startswith(("build/","release/","dist/")),name
            assert not name.endswith(".mp4") or name in {"public/films/descent.mp4","public/films/miniature.mp4"},name
            assert code==local(ROOT/name),"Updated since packaging: "+name
        print("Source files",len(data))
    with ZipFile(OUT/DEMO) as z:
        data=inventory(z,PRESENT+"/")
        checks=manifest(z.read(PRESENT+"/SHA256SUMS").decode("utf-8"))
        data.pop("SHA256SUMS")
        assert data==checks
        for name,code in data.items():
            assert hashes.get(name)==code,name
        assert set(data)=={n for n in hashes if not n.endswith(".zip")},set(data)^set(hashes)
        assert PORTABLE in data and "开始演示.html" in data
        standalone=z.read(PRESENT+"/"+PORTABLE)
        embedded=re.findall(rb'id="asset:/resorts/([^/"]+)/',standalone)
        assert set(embedded)=={b"yunding"} and len(standalone)<14*1024*1024
        if require_movies:
            assert FILMS<=set(data)
        print("Offline presentation items",len(data))
    with ZipFile(OUT/(SITE+"-tencent.zip")) as z, ZipFile(OUT/(SITE+"-static.zip")) as flat:
        payload=inventory(z,SITE+"/")
        files=inventory(flat)
        assert files=={n[13:]:digest for n,digest in payload.items() if n.startswith("payload/site/")}
        assert files=={f.relative_to(ROOT/"dist").as_posix():local(f) for f in (ROOT/"dist").rglob("*")
                       if f.is_file() and f.name!=".DS_Store"}
        assert not any(n.endswith((".blend",".py",".md")) for n in files)
        assert {n for n in files if n.endswith((".mp4",".zip"))}=={"films/descent.mp4","films/miniature.mp4","global/open-slopes.zip"}
        assert {"global/sites/chongli.bin","global/catalog.bin","global/credits.html","global/kits.glb","planet/credits.txt","global/transport/routes.bin","index.html.gz"}<=set(files)
        for name in files:
            if name.endswith(".gz"):
                assert sha256(gzip.decompress(flat.read(name))).hexdigest()==files[name[:-3]],name
        assert "global/transport/xp.bin" not in files
        assert "global/cabins.glb.gz" in files and "globe.jpg" in files
        assert sum(k.startswith("global/sites/") for k in files)==4834
        assert flat.read("featured.pdf").startswith(b"%PDF-")
        assert files["featured.pdf"]==local(ROOT/"public/featured.pdf")
        exhibits={k.split("/")[1] for k in files if k.startswith("resorts/") and k.endswith("/thumb.webp")}
        completed=json.loads((ROOT/"src/data/completed.json").read_text())
        world=json.loads(flat.read("lodge/world.json"))["rows"]
        assert len(world)==completed["total"] and len(exhibits)==len(world)+9 and "chongli" not in exhibits
        assert {a["id"] for a in world}=={id for id in exhibits if not id.startswith("nz-")}
        assert files["lodge/resorts.csv"]==local(ROOT/"public/lodge/resorts.csv")
        for base in ("index","carve/index"):
            entry=flat.read(base+".html")
            for lang in ("zh","en","ja","es","ar"):
                path=base+"."+lang+".html"
                assert flat.read(path)==entry.replace(b'<html ',('<html data-region-lang="'+lang+'" ').encode(),1)
                assert flat.getinfo(path+".gz").file_size<15360
        for id in json.loads((ROOT/"atelier/world/verified.json").read_text()):
            path="resorts/"+id+"/program.json"
            assert files[path]==local(ROOT/"public"/path)
        maps={}
        for key in exhibits:
            name="lodge/"+key+".json"
            if name not in files:
                continue
            data=json.loads(flat.read(name))
            if "places" not in data:
                continue
            maps[key]=data
            assert files[name]==local(ROOT/"public"/name)
            assert data["places"] and data["attribution"] and data["license"]
            if flat.getinfo(name).file_size>=850:
                assert name+".gz" in files,name
        assert len(maps)==84
        assert sum(len(d["places"]) for d in maps.values())==946
        assert sum(len(d["features"]) for d in maps.values())==1948
        for key in exhibits|{"chongli"}:
            for part in ["atlas.json","locator.webp","cover.webp","atlas.json.gz"]:
                assert "resorts/"+key+"/"+part in files,(key,part)
        assert len([k for k in exhibits if k.startswith("nz-")])==9
        for key in (k for k in exhibits if k.startswith("nz-")):
            for part in ["scenario.json","trace.bin","site.bin"]:
                assert "resorts/"+key+"/"+part in files,(key,part)
        assert sum(k.endswith(".webp") and k.startswith("trials/") for k in files)>=18
        print("Equivalent site payloads",len(files))
    print("Verified all",len(hashes),"checksums and four archives")


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--films",action="store_true")
    verify(parser.parse_args().films)
