import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from export import *
def sheet(names,out,cols=3,w=470):
    ims=[]
    for n in names:
        i=Image.open(DST+n+'.webp').convert('RGB'); i.thumbnail((w,520)); ims.append((n,i))
    rows=[ims[i:i+cols] for i in range(0,len(ims),cols)]; H=sum(max(i.height for _,i in r)+22 for r in rows); S=Image.new('RGB',(cols*(w+8),H),'white'); d=ImageDraw.Draw(S); y=0; f=ImageFont.load_default()
    for r in rows:
        for k,(n,i) in enumerate(r): S.paste(i,(k*(w+8),y)); d.text((k*(w+8)+4,y+i.height+4),n,fill=(120,0,0),font=f)
        y+=max(i.height for _,i in r)+22
    S.save(OUT+out,quality=86); print(S.size)
c=[v[0] for v in COVERS.values()]+['elevator-renovation-before-after']
sheet(c[:15],'c1.jpg'); sheet(c[15:],'c2.jpg'); g=[v[0] for v in FIGS.values()]+['elevator-panel-before-after']; sheet(g[:16],'g1.jpg',2,690) if 0 else None
sheet(g[:12],'g1.jpg',3,470); sheet(g[12:24],'g2.jpg',3,470); sheet(g[24:],'g3.jpg',3,470)
