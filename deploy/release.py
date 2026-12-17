#!/usr/bin/env python3
"""Offline, file-only release staging and atomic switching on the target Linux host.
No networking, DNS, package manager, firewall changes or web server reloads.
"""
from pathlib import Path
import argparse
import hashlib
import os
import re
import shutil
import tempfile
import uuid

HERE = Path(__file__).resolve().parent
MARKER = ".iskiing-www"
SIGNATURE = "iSkiing.me www managed static releases v1\n"
ID = re.compile(r"rel-[0-9a-f]{12}")


def fail(message):
    raise SystemExit(message)


def digest(path):
    result = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda:stream.read(1024*1024),b""):
            result.update(chunk)
    return result.hexdigest()


def verify(folder, full=False):
    manifest = folder/"SHA256SUMS"
    if not manifest.is_file() or manifest.is_symlink():
        fail("缺少校验清单")
    seen=set()
    for line in manifest.read_text(encoding="utf-8").splitlines():
        expected,sep,name = line.partition("  ")
        path=folder/name
        if not sep or not re.fullmatch(r"[a-f0-9]{64}",expected) or not name or name in seen:
            fail("无效文件清单")
        if path.is_symlink() or not path.is_file() or folder not in path.resolve().parents:
            fail("缺失或异常文件 "+name)
        if digest(path)!=expected:
            fail("文件校验失败 "+name)
        seen.add(name)
    required={"site/index.html","site/resorts/yunding/model.glb","site/resorts/yunding/atlas.json"}
    # Previous releases must remain selectable for an atomic rollback.
    # Enforce the global files on a new incoming bundle only.
    if full:
        required.update({"site/index.html.gz","site/globe.jpg","site/global/catalog.bin",
                         "site/global/sites/chongli.bin","site/global/kits.glb","site/global/cabins.glb",
                         "site/global/credits.html","site/global/open-slopes.zip","site/planet/credits.txt"})
        required={"payload/"+entry for entry in required}
    if not required<=seen:
        fail("缺少首页或雪场资源")
    base=folder if full else folder/"site"
    actual={p.relative_to(folder).as_posix() for p in base.rglob("*") if p.is_file() and p!=manifest}
    # macOS user-interface metadata is not part of the payload.
    actual={p for p in actual if Path(p).name!=".DS_Store" and "__pycache__" not in Path(p).parts}
    if actual!=seen:
        fail("包内文件和清单不一致 "+str(sorted(actual^seen)[:3]))
    return "rel-"+digest(manifest)[:12]


def check_base(folder,create=False):
    if folder.name!="www.iskiing.me" or folder.is_symlink() or not folder.is_absolute():
        fail("目标须为专用绝对路径，以 www.iskiing.me 结尾，且不能是符号链接。")
    if create:
        folder.mkdir(parents=True,exist_ok=True)
        if not any(folder.iterdir()):
            with (folder/MARKER).open("x",encoding="ascii") as out: out.write(SIGNATURE)
    stamp=folder/MARKER
    if not stamp.is_file() or stamp.is_symlink() or stamp.read_text(encoding="ascii")!=SIGNATURE:
        fail("目标路径未由本站管理。已停止以保护现有文件。")
    releases=folder/"releases"
    if releases.is_symlink():
        fail("版本目录不能为符号链接")
    if create:releases.mkdir(exist_ok=True)
    return releases


def current(folder,alias):
    path=folder/alias
    if not path.is_symlink():
        if path.exists():fail("现有路径不是本站软链 "+alias)
        return None
    value=os.readlink(path)
    if not value.startswith("releases/") or not ID.fullmatch(value[9:]):
        fail("拒绝替换外部链接 "+alias)
    return value[9:]


def select(folder,alias,release_id):
    current(folder,alias)
    temp=folder/(".next-"+uuid.uuid4().hex)
    temp.symlink_to("releases/"+release_id,target_is_directory=True)
    os.replace(temp,folder/alias)


def main():
    p=argparse.ArgumentParser(description="www.iskiing.me 静态站点版本管理")
    p.add_argument("action",choices=["check","stage","activate","rollback","status"])
    p.add_argument("version",nargs="?",help="activate 指定 stage 输出的版本标识")
    p.add_argument("--root",type=Path,default=Path("/srv/www.iskiing.me"))
    args=p.parse_args()
    if args.action in ("stage","check"):
        verify(HERE,True)
        release_id=verify(HERE/"payload")
        if args.action=="check":
            print("包内校验通过",release_id)
            return
    folder=args.root
    releases=check_base(folder,args.action=="stage")
    if args.action=="stage":
        dest=releases/release_id
        if dest.is_symlink():fail("异常的版本链接")
        if not dest.exists():
            with tempfile.TemporaryDirectory(prefix=".stage-",dir=releases) as tmp:
                work=Path(tmp)/"payload"
                shutil.copytree(HERE/"payload",work,ignore=shutil.ignore_patterns(".DS_Store"))
                if verify(work)!=release_id: fail("暂存后校验失败")
                for path in [work,*work.rglob("*")]:
                    path.chmod(0o755 if path.is_dir() else 0o644)
                work.rename(dest)
        if verify(dest)!=release_id:fail("已有版本校验失败")
        print("已暂存",release_id,"。未切换站点。")
        return
    old=current(folder,"current")
    previous=current(folder,"previous")
    if args.action=="status":
        print("当前",old or "未激活","上一个",previous or "无")
        return
    new=previous if args.action=="rollback" else args.version
    if not new or not ID.fullmatch(new):fail("请指定有效版本，或检查是否有可回滚的版本。")
    target=releases/new
    if target.is_symlink() or not target.is_dir() or verify(target)!=new:
        fail("版本不存在或校验失败")
    if old!=new:
        if old:select(folder,"previous",old)
        select(folder,"current",new)
    print("当前版本",new,"。未更改服务、域名或证书。")


if __name__=="__main__":
    main()
