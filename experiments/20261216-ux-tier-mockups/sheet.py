# experiments/20261216-ux-tier-mockups/sheet.py —— 拼图：一台机器一排，写上说明。created 2026-12-16 by Claude Opus 5.5
# 用法：python3 sheet.py <拍出来的图的文件夹> <输出文件夹>
import sys,glob
from PIL import Image,ImageDraw,ImageFont
src,out=sys.argv[1:3]
f=[p for p in glob.glob('/usr/share/fonts/**/*',recursive=True)+glob.glob('/mnt/c/Windows/Fonts/msyh*') if p.lower().endswith(('.ttc','.ttf','.otf')) and any(k in p for k in('NotoSansCJK-Regular','msyh.ttc','wqy','SourceHanSans'))][0]
F=lambda s: ImageFont.truetype(f,s)
def sheet(name,title,box,cells,cols):
    w,h=box[2]-box[0],box[3]-box[1]; g=24; th=96; ch=120; rows=-(-len(cells)//cols)
    W=Image.new('RGB',(cols*w+(cols+1)*g,th+rows*(h+ch)+g),'#ffffff'); d=ImageDraw.Draw(W); d.text((g,20),title,font=F(48),fill='#111')
    for i,(p,a,b) in enumerate(cells):
        x=g+(i%cols)*(w+g); y=th+(i//cols)*(h+ch); d.text((x,y+4),a,font=F(38),fill='#111'); d.text((x,y+58),b,font=F(28),fill='#555')
        W.paste(Image.open(f'{src}/{p}.png').convert('RGB').crop(box),(x,y+ch-14))
    W.save(f'{out}/{name}.png'); print(name,W.size)
sheet('1-GBA','GBA',(200,100,1560,1220),[('gbaA','A 不像素化','模型是像素，点线面和把手是正常分辨率'),('gbaB','B 像素化、不量化','和模型一样的像素格，颜色不减'),('gbaC','C 像素化、量化','和模型一样的像素格，颜色也减到 15 位')],3)
sheet('2-1bit','1-bit 线稿',(260,60,1660,1300),[('bitA','A 不像素化','正常分辨率、原来的颜色'),('bitB','B 像素化、不量化','像素格、原来的颜色'),('bitC','C 像素化、量化','只有墨和纸两色')],3)
sheet('3-casio','卡西欧（单色屏）',(80,220,1920,1180),[('casA','A 不像素化','正常分辨率、原来的颜色'),('cas_gray','B1 像素化，只有深浅','编辑辅助可以用中间的灰，没有颜色'),('cas_one','B2 像素化，只多一种蓝','选中的是蓝，别的用深浅'),('cas_full','B3 像素化，颜色全开','选中的蓝 + 把手的红绿蓝黄')],2)
