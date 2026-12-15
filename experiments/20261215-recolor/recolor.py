# 研发轮第 0 次：palette-based recoloring。分组在 OKLab 里做，明度的权重压低（同一件衣服的亮部暗部归一组）。
import sys,numpy as np
from PIL import Image,ImageDraw
D=sys.argv[1]+"/"
M1=np.array([[.4122214708,.5363325363,.0514459929],[.2119034982,.6806995451,.1073969566],[.0883024619,.2817188376,.6299787005]])
M2=np.array([[.2104542553,.7936177850,-.0040720468],[1.9779984951,-2.4285922050,.4505937099],[.0259040371,.7827717662,-.8086757660]])
def lin(c): return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def enc(c): c=np.clip(c,0,1); return np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055)
def lab(rgb): return np.cbrt(lin(rgb/255)@M1.T)@M2.T
def rawrgb(l): return ((l@np.linalg.inv(M2).T)**3)@np.linalg.inv(M1).T
def rgb(l): # 出了 sRGB 就收饱和度，不夹三个通道
    l=l.copy(); l[:,0]=np.clip(l[:,0],0,1); s=np.ones(len(l)); lo=np.zeros(len(l)); hi=np.ones(len(l))
    ok=lambda t:np.all((lambda r:(r>=-1e-4)&(r<=1.0001))(rawrgb(np.c_[l[:,0],l[:,1:]*t[:,None]])),1)
    good=ok(s)
    for _ in range(14):
        m=(lo+hi)/2; g=ok(m); lo=np.where(g,m,lo); hi=np.where(g,hi,m)
    t=np.where(good,1,lo); return enc(rawrgb(np.c_[l[:,0],l[:,1:]*t[:,None]]))*255
WL=.35
def feat(l): return l*np.array([WL,1,1])
def groups(l,k):
    f=feat(l); rng=f[::max(1,len(f)//20000)]; c=[rng[np.argmax(((rng-rng.mean(0))**2).sum(1))]]
    while len(c)<k: c.append(rng[np.argmax(np.min([((rng-x)**2).sum(1) for x in c],0))])
    c=np.array(c)
    for _ in range(40):
        a=np.argmin(((rng[:,None]-c[None])**2).sum(2),1); c=np.array([rng[a==i].mean(0) if (a==i).any() else c[i] for i in range(k)])
    d=((f[:,None]-c[None])**2).sum(2); a=d.argmin(1); sh=np.bincount(a,minlength=k)/len(a); o=np.argsort(-sh); c=c[o]; d=d[:,o]
    w=1/(d+1e-6)**2; w/=w.sum(1,keepdims=True)   # 软的归属：两组之间的过渡色跟着一起过渡
    cen=np.array([np.median(l[d.argmin(1)==i],0) for i in range(k)]); return cen,sh[o],w
def change(l,cen,w,i,hex_):
    t=lab(np.array([[int(hex_[j:j+2],16) for j in (0,2,4)]],float))[0]; s=cen[i]
    cs,ct=np.hypot(*s[1:]),np.hypot(*t[1:]); ang=np.arctan2(t[2],t[1])-np.arctan2(s[2],s[1]); g=min(ct/max(cs,.02),3)
    R=np.array([[np.cos(ang),-np.sin(ang)],[np.sin(ang),np.cos(ang)]])
    # 明度：黑还是黑、白还是白，中间照组的中心挪（分段直线），组内先后不乱
    L=l[:,0]; s0=np.clip(s[0],.05,.95); L2=np.where(L<s0,L*t[0]/s0,1-(1-L)*(1-t[0])/(1-s0))
    n=np.c_[L2,(l[:,1:]@R.T)*g]
    return n-l, w[:,i:i+1]
def load(n): 
    im=np.array(Image.open(D+n).convert("RGBA")).astype(float); m=im[...,3]>0; return im,m
def apply(im,m,nl): o=im.copy(); o[m,:3]=rgb(nl); return Image.fromarray(np.round(o).clip(0,255).astype("uint8"),"RGBA")
def recolor(im,m,g,edits):
    l=lab(im[m,:3]); cen,sh,w=g; nl=l.copy()
    for i,h in edits.items(): d,ww=change(l,cen,w,i,h); nl=nl+d*ww
    return apply(im,m,nl)
def hexs(cen): r=rgb(cen); return ["%02x%02x%02x"%tuple(np.round(x).astype(int)) for x in r]
if __name__=="__main__":
    for n,k in [("turtle0.png",6),("red1.png",7),("bear1.png",5),("klee0.png",8)]:
        im,m=load(n); cen,sh,w=groups(lab(im[m,:3]),k); print(n,[(i,h,round(float(s),2)) for i,(h,s) in enumerate(zip(hexs(cen),sh))])
