import sys,io,zipfile,numpy as np
from PIL import Image,ImageDraw
sys.path.insert(0,sys.argv[2]); from recolor import *
D=sys.argv[1]+"/"; O=sys.argv[3]+"/"
import recolor
CASES={ # 图, 组数, [(名字, {组: 新颜色})]
 "turtle":("turtle0.png",6,[("sea",{0:"3f86a6",1:"274a66"}),("desert",{0:"c98a4b",1:"7a4428",3:"f0dfb0"}),("magma",{0:"3b3a44",1:"1f1d26",3:"ff7a2e",2:"8a5a4a"})]),
 "red":("red1.png",7,[("blue",{2:"3f6fc4",3:"39466f"}),("forest",{2:"4f9a63",3:"4a5a3c",1:"b9744a"}),("night",{2:"7b4fb0",3:"43335f",1:"c9ccdc",6:"d8607a"})]),
 "bear":("bear1.png",5,[("polar",{0:"a9b4bd",1:"c9d0d4",2:"5b6874"}),("red",{0:"9a4a25",1:"b0703f",2:"45180c"}),("moss",{0:"4e5f3c",1:"75805a",2:"22301c"})]),
 "klee":("klee0.png",8,[("blue",{1:"2f5fb3",7:"2f5fb3"}),("green",{1:"3f8a55",7:"3f8a55"}),("black",{1:"3a3640",7:"3a3640"})]),
}
def flat(im,h):
    bg=Image.new("RGBA",im.size,(236,236,236,255)); bg.alpha_composite(im); w=round(im.width*h/im.height); return bg.convert("RGB").resize((w,h),Image.NEAREST if im.height<400 else Image.LANCZOS)
def bar(cen,sh,w,h=26):
    b=Image.new("RGB",(w,h)); d=ImageDraw.Draw(b); s=np.maximum(sh,.03); s=s/s.sum(); x=0
    for c,f in zip(hexs(cen),s): d.rectangle([x,0,x+f*w,h],fill="#"+c); x+=f*w
    return b
rows=[]
for n,(f,k,vs) in CASES.items():
    im,m=load(f); l=lab(im[m,:3]); g=groups(l,k); H=560 if n=="klee" else 400
    cells=[(n+" original",flat(Image.fromarray(im.astype("uint8"),"RGBA"),H),bar(g[0],g[1],300))]
    # 对照：整张转色相 120 度
    a=np.radians(200 if n in("klee","red") else 90); R=np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]]); hl=np.c_[l[:,0],l[:,1:]@R.T]
    cells.append(("whole-image hue shift",flat(apply(im,m,hl),H),None))
    for t,e in vs:
        o=recolor.recolor(im,m,g,e); c2=g[0].copy()
        for i,h in e.items(): c2[i]=lab(np.array([[int(h[j:j+2],16) for j in (0,2,4)]],float))[0]
        o.save(f"{O}{n}_{t}.png"); cells.append((t,flat(o,H),bar(c2,g[1],300)))
        if n!="klee": # 装回 .catsup：每张图每一层照同一份对应换
            zi=zipfile.ZipFile(D+n+".zip"); zo=zipfile.ZipFile(f"{O}{n}_{t}.catsup","w",zipfile.ZIP_STORED)
            for i in zi.infolist():
                b=zi.read(i)
                if i.filename.endswith(".ora"):
                    oi=zipfile.ZipFile(io.BytesIO(b)); bio=io.BytesIO(); oo=zipfile.ZipFile(bio,"w",zipfile.ZIP_STORED)
                    for q in oi.infolist():
                        x=oi.read(q)
                        if q.filename.startswith("data/"):
                            a2=np.array(Image.open(io.BytesIO(x)).convert("RGBA")).astype(float); mm=a2[...,3]>0
                            if mm.any():
                                ll=lab(a2[mm,:3]); ff=feat(ll); cc=groups.__globals__["feat"](g[0])
                                # 归属照原图的组中心
                                d=((ff[:,None]-cc[None])**2).sum(2); ww=1/(d+1e-6)**2; ww/=ww.sum(1,keepdims=True); nl=ll.copy()
                                for gi,h in e.items(): dd,w1=change(ll,g[0],ww,gi,h); nl=nl+dd*w1
                                bb=io.BytesIO(); apply(a2,mm,nl).save(bb,"PNG"); x=bb.getvalue()
                        oo.writestr(q.filename,x)
                    oo.close(); b=bio.getvalue()
                zo.writestr(i.filename,b)
            zo.close()
    rows.append(cells)
W=max(sum(c[1].width+14 for c in r) for r in rows); H=sum(max(c[1].height for c in r)+64 for r in rows)
sh=Image.new("RGB",(W,H),"#ececec"); d=ImageDraw.Draw(sh); y=0
for r in rows:
    x=8
    for t,i,b in r:
        d.text((x,y+4),t,fill="black"); sh.paste(i,(x,y+20)); 
        if b: sh.paste(b.resize((min(300,i.width),26)),(x,y+24+i.height))
        x+=i.width+14
    y+=max(c[1].height for c in r)+64
sh.save(O+"atlas.png"); print(sh.size)
