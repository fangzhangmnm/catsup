import sys,numpy as np; sys.path.insert(0,sys.argv[2]); from recolor import *
from PIL import Image,ImageDraw
D=sys.argv[1]+"/"
def comps(m): # atlas 上连着的一块 = 一张 chart 的代用品
    h,w=m.shape; lab_=np.zeros((h,w),int)-1; n=0
    for y in range(h):
        for x in range(w):
            if m[y,x] and lab_[y,x]<0:
                st=[(y,x)]; lab_[y,x]=n
                while st:
                    a,b=st.pop()
                    for c,d in((a+1,b),(a-1,b),(a,b+1),(a,b-1)):
                        if 0<=c<h and 0<=d<w and m[c,d] and lab_[c,d]<0: lab_[c,d]=n; st.append((c,d))
                n+=1
    return lab_[m],n
def km(f,wt,k):
    c=[f[np.argmax(wt)]]
    while len(c)<k: c.append(f[np.argmax(np.min([((f-x)**2).sum(1) for x in c],0)*np.sqrt(wt))])
    c=np.array(c)
    for _ in range(50):
        a=((f[:,None]-c[None])**2).sum(2).argmin(1)
        c=np.array([np.average(f[a==i],axis=0,weights=wt[a==i]) if (a==i).any() else c[i] for i in range(k)])
    return a
def with_regions(l,rid,n,k):
    f=feat(l); nodes=[];wt=[];own=np.zeros(len(l),int)     # 每一块先自己分 2–3 色，再把各块的颜色跨块并成 k 个色块
    for r in range(n):
        ix=np.where(rid==r)[0]
        if len(ix)<3: own[ix]=-1; continue
        a=km(f[ix],np.ones(len(ix)),min(3,len(ix))); 
        dom=np.median(f[ix],0)
        for j in range(3):
            q=ix[a==j]
            if len(q): own[q]=len(nodes); c=f[q].mean(0); near=np.linalg.norm(c-dom)<.09; nodes.append(np.r_[c,(dom if near else c)*1.0]); wt.append(len(q))   # 离这一块的主色近 = 跟主色走
    nodes=np.array(nodes); b=km(nodes,np.array(wt,float),k); out=np.where(own>=0,b[np.maximum(own,0)],0); return out
im,m=load("red1.png"); l=lab(im[m,:3]); rid,n=comps(m); k=5
A=((feat(l)[:,None]-feat(groups(l,k)[0])[None])**2).sum(2).argmin(1); B=with_regions(l,rid,n,k)
def show(a):
    o=im.copy(); cols=np.array([np.median(im[m][a==i],0) if (a==i).any() else [0]*4 for i in range(k)]); o[m]=cols[a]; return Image.fromarray(o.astype("uint8")).resize((630,632),0)
sh=Image.new("RGB",(1950,680),"#eee"); d=ImageDraw.Draw(sh)
for i,(t,x) in enumerate([("original",Image.fromarray(im.astype("uint8")).resize((630,632),0)),("5 swatches, color only",show(A)),("5 swatches, color + region",show(B))]): sh.paste(x,(10+i*645,36),x); d.text((10+i*645,10),t,fill="black")
sh.save(sys.argv[3]+"/regions.png"); print(n)
