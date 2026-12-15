import zipfile,io,sys
from PIL import Image,ImageDraw
D=sys.argv[1]+"/"
def thumb(im,s=420):
    im=im.convert("RGBA"); bg=Image.new("RGBA",im.size,(255,255,255,255)); bg.alpha_composite(im); bg=bg.convert("RGB"); bg.thumbnail((s,s)); return bg
ims=[]
for n in ["turtle","red","bear"]:
    z=zipfile.ZipFile(D+n+".zip"); k=0
    for i in z.infolist():
        if i.filename.endswith(".ora"):
            o=zipfile.ZipFile(io.BytesIO(z.read(i))); im=Image.open(io.BytesIO(o.read("mergedimage.png"))).convert("RGBA")
            if not im.getextrema()[3][1]: # 合成图是空的 → 拿最底一层
                im=Image.open(io.BytesIO(o.read([x for x in o.namelist() if x.startswith("data/")][0]))).convert("RGBA")
            im.save(f"{D}{n}{k}.png"); ims.append((f"{n}{k} {im.size}",thumb(im))); k+=1
    t=Image.open(io.BytesIO(z.read("thumbnail.jpg"))); t.save(D+n+"_thumb.png"); ims.append((n+" thumb",thumb(t)))
im=Image.open(D+"klee0.png"); ims.append((f"klee {im.size} {im.mode}",thumb(im)))
W=5;H=(len(ims)+W-1)//W; sh=Image.new("RGB",(W*430,H*450),"#ccc"); d=ImageDraw.Draw(sh)
for i,(t,im) in enumerate(ims):
    x,y=(i%W)*430,(i//W)*450; sh.paste(im,(x+5,y+20)); d.text((x+5,y+4),t,fill="black")
sh.save(D+"../sheet.png")
