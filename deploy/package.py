#!/usr/bin/env python3
"""Package only an allowlist of distributable files. Never archive the local home or environment."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
from hashlib import sha256
from base64 import b64encode
import os
import re
import shutil
import stat
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
RELEASE=ROOT/"release"
OUT=ROOT/"dist"
DEPLOY=ROOT/"deploy"
SOURCE_ROOTS=["src","public","atelier","qa","deploy","docs"]
SOURCE_FILES=[".gitignore","index.html","package.json","package-lock.json","tsconfig.json",
              "vite.config.ts","README.md","Yunding-1000.blend","打开云顶模型.command",
              "output/pdf/云顶微缩雪场项目说明.pdf","output/pdf/云顶雪道全图.pdf"]
NAME="www.iskiing.me"


def files(folder):
    for f in sorted(folder.rglob("*")):
        rel=f.relative_to(folder)
        if "__pycache__" in rel.parts or f.name==".DS_Store" or f.suffix==".pyc":continue
        if f.is_symlink():raise ValueError("禁止发布软链 "+str(rel))
        if f.is_file():yield f


def digest(p):
    hasher=sha256()
    with p.open("rb") as handle:
        while chunk:=handle.read(1024*1024):
            hasher.update(chunk)
    return hasher.hexdigest()


def checksums(paths,base,out):
    lines=[digest(p)+"  "+p.relative_to(base).as_posix() for p in paths if p!=out]
    out.write_text("\n".join(lines)+"\n",encoding="utf-8")


def archive(name,paths,base,prefix=""):
    target=RELEASE/name
    stage=target.with_suffix(".zip.tmp")
    with ZipFile(stage,"w",compression=ZIP_DEFLATED,compresslevel=8) as out:
        for path in paths:
            rel=path.relative_to(base).as_posix()
            entry=ZipInfo(prefix+rel,date_time=(2026,12,16,0,0,0))
            entry.create_system=3
            entry.external_attr=(stat.S_IFREG|(0o755 if path.suffix in (".sh",".command",".py") else 0o644))<<16
            out.writestr(entry,path.read_bytes(),compress_type=ZIP_DEFLATED,compresslevel=8)
    with ZipFile(stage) as z:
        if z.testzip():raise RuntimeError("ZIP integrity check failed")
    os.replace(stage,target)
    print(target.name,round(target.stat().st_size/1024**2,2),"MiB")
    return target


def presentation(media):
    """Make the same sibling links work in the local release and its portable copy."""
    maps=RELEASE/"图册与资料"
    maps.mkdir(exist_ok=True)
    docs=[(ROOT/"output"/"pdf"/"云顶雪道全图.pdf","云顶雪道全图.pdf"),
          (ROOT/"output"/"pdf"/"云顶微缩雪场项目说明.pdf","云顶微缩雪场项目说明.pdf"),
          (ROOT/"docs"/"雪道核对.csv","雪道核对.csv"),(ROOT/"docs"/"索道核对.csv","索道核对.csv"),
          (ROOT/"public"/"credits.txt","来源与许可.txt")]
    for src,name in docs:
        shutil.copyfile(src,maps/name)
    subprocess.run(["node",str(DEPLOY/"demo.mjs")],cwd=ROOT,check=True)
    local=[RELEASE/"开始演示.html"]+[maps/n for _,n in docs]
    paths=[RELEASE/"云顶滑雪公园.html"]+local+media
    with TemporaryDirectory(dir=ROOT/"build",prefix="presentation-") as tmp:
        root=Path(tmp)/"云顶本地演示"
        for source in paths:
            if source.is_symlink():raise ValueError("禁止发布软链")
            dst=root/source.relative_to(RELEASE)
            dst.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(source,dst)
        checksums(files(root),root,root/"SHA256SUMS")
        portable=archive("云顶本地演示.zip",files(root),Path(tmp))
    return local+[portable]


def package():
    RELEASE.mkdir(exist_ok=True)
    (ROOT/"build").mkdir(exist_ok=True)
    export=[RELEASE/"云顶滑雪公园.html"]
    with TemporaryDirectory(dir=ROOT/"build",prefix="package-") as tmp:
        base=Path(tmp)
        folder=base/NAME
        payload=folder/"payload"
        site=payload/"site"
        shutil.copytree(OUT,site,ignore=shutil.ignore_patterns(".DS_Store"))
        for f in ["release.py","preview.py","region_language.py","部署说明.md"]:
            shutil.copyfile(DEPLOY/f,folder/f)
        document=(site/"index.html").read_bytes()
        script=re.search(rb'<script data-loader data-rev="([a-f0-9]{16})"[^>]*>(.*?)</script>',document,re.DOTALL)
        assert script and script.group(1).decode()==digest(DEPLOY/"launch.js")[:16], "Rebuild after editing launch.js"
        launcher=script.group(2)
        csp_hash=b64encode(sha256(launcher).digest()).decode("ascii")
        for proto in ["http","https"]:
            config=(DEPLOY/(proto+".conf.in")).read_text(encoding="utf8")
            content=config.replace("{{SITE}}",(DEPLOY/"site.inc").read_text(encoding="utf8").rstrip())
            content=content.replace("{{LAUNCH_SHA}}",csp_hash)
            (folder/("nginx-"+proto+".conf")).write_text(content,encoding="utf8")
        checksums(files(site),payload,payload/"SHA256SUMS")
        checksums(files(folder),folder,folder/"SHA256SUMS")
        subprocess.run([sys.executable,str(folder/"release.py"),"check"],check=True)
        export.append(archive(NAME+"-tencent.zip",files(folder),base))
        export.append(archive(NAME+"-static.zip",files(site),site))
    if "--site-only" not in sys.argv:
        source=[ROOT/item for item in SOURCE_FILES]
        for directory in SOURCE_ROOTS:
            source.extend(p for p in files(ROOT/directory) if p.suffix.lower() not in [".mov",".mp4"] or p.parent==ROOT/"public"/"films")
        export.append(archive("iskiing.me-source.zip",source,ROOT,"iskiing.me/"))
    media=[RELEASE/f for f in ["云顶一分钟.mp4","云顶Blender展播.mp4"] if (RELEASE/f).is_file()]
    export.extend(media)
    if "--site-only" not in sys.argv:
        export.extend(presentation(media))
    checksums(export,RELEASE,RELEASE/"SHA256SUMS")


if __name__=="__main__":
    package()
