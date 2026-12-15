# 用法：python3 headcmp.py 输出.png "views 文件=标签" ...   每行取方位 45 90 225 270 四格（HEADINGS=1 出的 views）
import sys, glob
from PIL import Image, ImageDraw, ImageFont
fs=glob.glob('/usr/share/fonts/**/*CJK*',recursive=True); f=ImageFont.truetype(fs[0],26)
out_path=sys.argv[1]; rows=[a.split('=',1) for a in sys.argv[2:]]
W,H,pad=720,480,40; cells={45:(1,0),90:(0,1),225:(1,2),270:(0,3)}
out=Image.new('RGB',(W*4+24,pad+(H+pad)*len(rows)),(30,30,30)); d=ImageDraw.Draw(out)
for j,h in enumerate([45,90,225,270]): d.text((j*(W+8)+8,6),f'方位 +{h}°',fill=(230,230,230),font=f)
for i,(k,n) in enumerate(rows):
  im=Image.open(k)
  for j,h in enumerate([45,90,225,270]):
    c,r=cells[h]; x=8+c*728; y=30+r*510; out.paste(im.crop((x,y,x+W,y+H)),(j*(W+8),pad+i*(H+pad)+pad))
  d.text((8,pad+i*(H+pad)+6),n,fill=(255,220,120),font=f)
out.save(out_path)
