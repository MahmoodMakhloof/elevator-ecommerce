"""Turns a render into the picture the site serves: crop/size, Montra mark, numbered pins, WebP."""
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
import json,re
from PIL import Image,ImageDraw,ImageFont,ImageFilter
OUT=HERE+'/out/'
P1="0 0 192 144 192 304.3 160 280.3 160 200 0 80|406 0 214 144 214 304.3 246 280.3 246 200 406 80|0 107.5 88 173.5 88 349.5 0 283.5|110 190 138 211 138 387 110 366|406 107.5 318 173.5 318 349.5 406 283.5|296 190 268 211 268 387 296 366"
F=lambda w,s: ImageFont.truetype(FONTS+'Tajawal-%s.ttf'%w,s)
def mark(im,where='bl',pad=26,h=30):
    """small white Montra mark + address, soft shadow, readable on light and dark"""
    k=4; H=h*k; sc=H/387; w=int(406*sc); f=F('Bold',int(h*0.72)*k); t='montralift.com'; tw=int(f.getlength(t)); W=w+12*k+tw+4*k
    m=Image.new('L',(W+40*k,H+40*k),0); d=ImageDraw.Draw(m); o=20*k
    for p in P1.split('|'):
        v=[float(x) for x in p.split()]; d.polygon([(o+v[i]*sc,o+v[i+1]*sc) for i in range(0,len(v),2)],fill=255)
    b=f.getbbox(t); d.text((o+w+12*k,o+H/2-(b[1]+b[3])/2),t,font=f,fill=255)
    m=m.resize((m.width//k,m.height//k),Image.LANCZOS); sh=m.filter(ImageFilter.GaussianBlur(5)).point(lambda v:min(255,int(v*1.6)))
    x=pad-20 if 'l' in where else im.width-m.width-pad+20; y=im.height-m.height-pad+20 if 'b' in where else pad-20
    im.paste(Image.new('RGB',m.size,(8,16,30)),(x,y),sh.point(lambda v:int(v*0.50))); im.paste(Image.new('RGB',m.size,(255,255,255)),(x,y),m.point(lambda v:int(v*0.94)))
    return im
def pins(im,pts,r=24):
    """pts: list of (label,x,y[,dx,dy]) – a numbered disc at dx,dy from the point, with a leader and a dot"""
    k=3; L=Image.new('RGBA',(im.width*k,im.height*k),(0,0,0,0)); S=Image.new('L',L.size,0); d=ImageDraw.Draw(L); s=ImageDraw.Draw(S); f=F('ExtraBold',int(r*1.28)*k)
    for p in pts:
        n,x,y=p[:3]; dx,dy=(p[3],p[4]) if len(p)>4 else (0,0); X,Y=(x+dx)*k,(y+dy)*k; R=r*k
        if dx or dy:
            d.line([(x*k,y*k),(X,Y)],fill=(255,255,255,255),width=6*k); d.line([(x*k,y*k),(X,Y)],fill=(10,63,143,255),width=int(2.6*k)); q=5.5*k; d.ellipse([x*k-q-2*k,y*k-q-2*k,x*k+q+2*k,y*k+q+2*k],fill=(255,255,255,255)); d.ellipse([x*k-q,y*k-q,x*k+q,y*k+q],fill=(10,63,143,255))
        s.ellipse([X-R,Y-R+3*k,X+R,Y+R+5*k],fill=120)
    im.paste(Image.new('RGB',im.size,(6,14,30)),(0,0),S.resize(im.size,Image.LANCZOS).filter(ImageFilter.GaussianBlur(5)))
    for p in pts:
        n,x,y=p[:3]; dx,dy=(p[3],p[4]) if len(p)>4 else (0,0); X,Y=(x+dx)*k,(y+dy)*k; R=r*k
        d.ellipse([X-R,Y-R,X+R,Y+R],fill=(255,255,255,255)); q=R-3*k; d.ellipse([X-q,Y-q,X+q,Y+q],fill=(10,63,143,255)); t=str(n); b=d.textbbox((0,0),t,font=f); d.text((X-(b[0]+b[2])/2,Y-(b[1]+b[3])/2),t,font=f,fill=(255,255,255,255))
    L=L.resize(im.size,Image.LANCZOS); im.paste(L,(0,0),L); return im
def cover(name,size=(1280,720),where='bl',tone=1.0):
    im=Image.open(OUT+name+'.png').convert('RGB'); 
    if im.size!=size: im=im.resize(size,Image.LANCZOS)
    return mark(im,where)
def save(im,path,q=82): im.save(path,'WEBP',quality=q,method=6); return path
