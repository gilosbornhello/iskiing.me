"""Create a portable handoff from the two audited archives and both site ZIPs."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED
import os
import subprocess
import sys
import stat

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"output"
RELEASE=ROOT/"release"
FOLDER="爱滑雪么-iskiing.me"
BUNDLE=OUT/"爱滑雪么-iskiing.me完整交付.zip"
GUIDE="""爱滑雪么 · iskiing.me
━━━━━━━━━━━━━━━━━━━━━━━━━━━━

打开全球版
    在微信中点开 https://www.iskiing.me/ 或使用浏览器。
    地球上选一座雪场。「即刻开滑」从山顶出发，「全山连滑」先选线路。
    想要换板，点滑行中的雪板图标或按 B。滑行记录保存在当前浏览器。
    使用 Python 3 在本地预览时，先解压「部署包/www.iskiing.me-tencent.zip」，
    在解压出的 www.iskiing.me 文件夹运行 python3 preview.py --open。
    地图与滑行均为模拟。雪场快照不含实时开放状态，不可用于现场导航。

五区雪场图鉴
    打开「网站与模型/public/featured.pdf」，按地区或雪场选择入口。
    微信打开 https://www.iskiing.me/ ，点击首页的中国、日本、欧洲、北美或新西兰。
    中国 51 站，日本 30 站，欧洲 10 站，北美 20 站，新西兰 24 座雪场和 6 处模拟直升机滑雪区。
    点封面看 18 个镜头自动循环。「环游」会自动上山再下滑。「刻滑」跟随单板女生下山。
    「连滑」会自动完成一条推荐路线，转向或踩踏板可随时接管。
    「地点」可查地图标注。图册与资料里的海外地点表提供单独的地点链接和地图出处。
    「指南」列出本站环游经过的上山线和雪道。海外站另附雪场官网或山区资料。
    「网站与模型/docs/全球精选雪场.md」列出了逐场入口、排序与模拟范围。
    如附有「图册与资料/五区分享」文件夹，可从中取用短片、分区海报和文案。

看独立云顶演示
    解压整个文件夹，双击同级的「开始演示.html」。
    在首页选「自动展播」，18 段镜头从白天走到夜场。
    轻点画面或按 Esc 退出。打开「雪道索引」可按难度连播。
    拖动旋转，滚轮或双指缩放。空格暂停，Home 回全景。

    只需交互沙盘时，可单独带走「云顶滑雪公园.html」。
    需要支持 WebGL 2 的浏览器。设备不支持时可切到平面图。
    如手机限制本地文件，可先在电脑上演示。

看影片和图册
    「云顶一分钟.mp4」是网页展播剪辑，含 18 个镜头。
    「云顶Blender展播.mp4」按 11 个镜头分章，可开启中文字幕。
    「网站与模型/docs/云顶微缩雪场.mp4」为网页短片的 1080p 版。
    「图册与资料」含九页说明、A3 雪道图、雪道和索道表、资料来源。

编辑或重建
    从「网站与模型」进入。用 Blender 4.5 LTS 打开 Yunding-1000.blend。
    上方场景菜单可选「云顶展播 · 60 秒」，按时间轴播放按钮观看。
    README.md 说明开发、重建和测试。「docs/命题与验收.md」列出八个子任务。
    重新打包的文件在工程内生成的 release 目录，本层保留了交付时的成品。

网站部署
    「部署包/www.iskiing.me-tencent.zip」内含站点、Nginx 模板和部署说明。
    「部署包/www.iskiing.me-static.zip」仅含可上传到独立站点目录的静态文件。
    两份站点包选一份即可。服务器无需运行 Blender。
    部署时要一并更新首页脚本的安全策略，具体步骤见部署说明。

云顶微缩模型的比例和资料
    山体三个方向均按 1∶1000 制作，网页远景默认放大滑手与吊具。
    在「图层」中切换原比例。1G、6O 为推定，6K、6L 只展示连接段。
    场地和人流为模型模拟。实际开放情况以雪场公告为准，不用于现场导航。

核对文件
    解压后的 SHA256SUMS 覆盖本目录所有交付文件，清单自身除外。
    macOS 可在本目录的终端执行 shasum -a 256 -c SHA256SUMS。
"""


def build():
    subprocess.run([sys.executable,str(ROOT/"qa/release_integrity.py"),"--films"],cwd=ROOT,check=True)
    OUT.mkdir(exist_ok=True)
    temp=BUNDLE.with_suffix(".zip.tmp")
    hashes={}
    with ZipFile(temp,"w",compression=ZIP_DEFLATED,compresslevel=6) as target:
        def add(name,data,mode=0o644):
            assert name not in hashes and not name.startswith("/") and ".." not in Path(name).parts
            key=ZipInfo(FOLDER+"/"+name,date_time=(2026,12,16,0,0,0))
            key.create_system=3
            key.external_attr=(stat.S_IFREG|mode)<<16
            method=ZIP_STORED if name.endswith((".mp4",".zip")) else ZIP_DEFLATED
            target.writestr(key,data,compress_type=method,compresslevel=6 if method==ZIP_DEFLATED else None)
            hashes[name]=sha256(data).hexdigest()
        add("交付说明.txt",GUIDE.encode("utf-8-sig"))
        for archive,prefix,dest in [
            ("云顶本地演示.zip","云顶本地演示/",""),
            ("iskiing.me-source.zip","iskiing.me/","网站与模型/"),
        ]:
            with ZipFile(RELEASE/archive) as src:
                for info in src.infolist():
                    assert info.filename.startswith(prefix)
                    rel=info.filename[len(prefix):]
                    if rel=="SHA256SUMS":
                        continue
                    add(dest+rel,src.read(info),0o755 if (info.external_attr>>16)&0o111 else 0o644)
        add("网站与模型/docs/云顶微缩雪场.mp4",(ROOT/"docs/云顶微缩雪场.mp4").read_bytes())
        for extra in [OUT/"自运行雪场·全球精选.csv",OUT/"自运行雪场·海外地点.csv",RELEASE/"全球雪场"/"精选雪场图鉴·五区微信入口.jpg"]:
            if extra.is_file():
                add("图册与资料/"+extra.name,extra.read_bytes())
        posters=[f"{i:02d}-{name}·长按开滑.jpg" for i,name in enumerate(["中国","日本","欧洲","北美","新西兰"],1)]
        for name in ["朋友圈文案.txt","爱滑雪么·五区刻滑实录.mp4",*posters]:
            extra=RELEASE/"全球雪场"/name
            if extra.is_file() and not extra.is_symlink():
                add("图册与资料/五区分享/"+name,extra.read_bytes())
        for kind in ["tencent","static"]:
            f=RELEASE/("www.iskiing.me-"+kind+".zip")
            add("部署包/"+f.name,f.read_bytes())
        add("SHA256SUMS","".join(hashes[p]+"  "+p+"\n" for p in sorted(hashes)).encode())
    with ZipFile(temp) as z:
        assert len(z.namelist())==len(hashes)
        for name,expected in hashes.items():
            with z.open(FOLDER+"/"+name) as f:
                h=sha256()
                while chunk:=f.read(1024**2):
                    h.update(chunk)
                assert h.hexdigest()==expected,name
    os.replace(temp,BUNDLE)
    h=sha256()
    with BUNDLE.open("rb") as f:
        while chunk:=f.read(1024**2):
            h.update(chunk)
    BUNDLE.with_suffix(".zip.sha256").write_text(h.hexdigest()+"  "+BUNDLE.name+"\n",encoding="utf-8")
    print(BUNDLE.name,len(hashes),"entries",round(BUNDLE.stat().st_size/1024**2,2),"MiB")


if __name__=="__main__":
    build()
