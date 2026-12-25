import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from cabin import *; from control import *; from lobby import *; from machine import geared,gearless,sheave,ropes,motor,brake,beams
import json
OUT=HERE+'/out/'
name,q=sys.argv[-2],sys.argv[-1]
def start(w=1280,h=720,hi=44,lo=20,pct=56):
    s=reset(w,h,max(26,int(hi*0.6)) if q=='hi' else lo)
    if q!='hi': s.render.resolution_percentage=pct
    return s,M()
def done(pins=None):
    render(OUT+name+('' if q=='hi' else '_lo')+'.png')
    if pins: json.dump({k:project(v) for k,v in pins.items()},open(OUT+name+'.json','w'))

def elevator_machine():
    s,mm=start(); world('#cfd8e4','#8b97a6',0.18)
    geared(mm,0.25,0,0); machine_room(mm,[(-0.24,-0.33,0.11,0.19),(0.34,-0.33,0.11,0.19)],cabs=(-0.42,0.46),winx=2.75)
    quiet(area((-2.0,-2.4,2.7),(0.2,0,0.4),1.6,120,'#fff2e2'),True); quiet(area((2.9,-1.2,2.3),(0.3,0,0.5),1.2,60,'#d9e6ff'),True); quiet(area((1.7,2.5,2.0),(0.2,0,0.5),1.0,45,'#e6f0ff'))
    camera((-0.98,-1.98,0.86),(0.10,0.10,0.50),lens=33,fstop=3.0,focus=(0.05,-0.30,0.5)); done()

def cabin_decor():
    s,mm=start(hi=56); world('#f1f4f8','#cfd8e3',0.25); interior(mm)
    lobby_behind(mm); quiet(area((0.2,-1.5,2.0),(0,0.9,1.1),1.2,26,'#fff3e4'))
    camera((0.50,-0.20,1.33),(-0.15,1.0,1.33),lens=17.5,shift=(0,-0.015)); done()

def lobby_behind(mm):
    """what the mirror and the steel see: a warm lobby"""
    m=imgmat('wMar',TEX+'marble.webp',0.45,0.0,0.18,coat=0.5); box((6,0.1,3.2),(0,-4.2,1.5),m,bevel=0); box((6,4.4,0.05),(0,-2.1,-0.03),imgmat('fMar2',TEX+'marble.webp',0.5,0,0.08,coat=0.6),bevel=0)
    box((6,4.4,0.05),(0,-2.1,3.0),mat('lc','#efe9df',0,0.8),bevel=0); 
    for x in (-3,3): box((0.1,4.4,3.2),(x,-2.1,1.5),mat('lw','#d8cfc2',0,0.7),bevel=0)
    for x in (-1.4,0,1.4): box((0.12,1.8,0.02),(x,-2.4,2.96),mat('ll','#fff0da',emit=9),bevel=0)
    box((1.1,0.06,2.2),(1.2,-4.13,1.1),mm.dark,bevel=0.005); 

def control_card():
    s,mm=start(hi=48); world('#d6dde6','#9aa5b2',0.35); cabinet(mm)
    box((6,0.05,4),(0,0.06,1.5),mat('wallc','#8b97a3',0,0.8,bump=0.2,bscale=50),bevel=0)
    quiet(area((-0.9,-1.5,2.4),(0,0,1.3),0.9,26,'#fff3e4')); quiet(area((1.2,-1.2,1.7),(0,0,1.3),0.8,13,'#dbe8ff')); quiet(area((0.0,-0.9,0.4),(0,0,1.1),0.7,5,'#e8f0ff'))
    camera((0.34,-1.12,1.60),(0.015,-0.03,1.425),lens=41,fstop=4.5,focus=(-0.09,-0.03,1.52)); done()

def fig_machines():
    s,mm=start(1200,640,hi=40,pct=60); s.view_settings.exposure=0.1; world('#eef3f9','#bccadb',0.55)
    f=mat('studio','#eef2f7',0.0,0.55); box((14,14,0.2),(0,0,-0.15),f,bevel=0); box((14,0.2,8),(0,3.2,3.9),f,bevel=0)
    A=geared(mm,-0.58,0.25,0); B=gearless(mm,0.80,0.0,0)
    for x,y in ((-1.07,-0.08),(-0.49,-0.08),(0.632,-0.215),(0.968,-0.215)): box((0.10,0.18,0.004),(x,y,-0.048),mm.rubber,bevel=0)
    area((-2.6,-3.0,3.2),(0,0,0.4),2.4,230,'#fff6ea'); area((3.2,-2.0,2.4),(0.2,0,0.4),1.8,110,'#e2ecff'); area((0.2,1.9,3.4),(0,0.2,0.4),1.8,120)
    camera((-0.35,-3.9,1.50),(0.005,0,0.335),lens=60)
    done({('a'+k):v for k,v in A.items()}|{('b'+k):v for k,v in B.items()})

def elevator_prices():
    s,mm=start(hi=60); world('#f4f1ec','#d8cfc2',0.30); interior(mm,back='walnut',floor='granite',lit='1',copkw=dict(display='1'))
    f=landing(mm,openf=0.86,disp='1',x0=-2.6,x1=2.6); cabin_front(mm,openf=0.90); hall(mm,x0=-2.6,x1=2.6)
    plant((-1.18,-0.62,0),1.05); area((0.0,-2.2,2.70),(0,-1.2,0),2.2,95,'#fff0dc'); quiet(area((-1.7,-3.2,2.2),(0.2,0,1.2),1.2,40,'#e9f1ff'))
    s.view_settings.exposure=0.38
    camera((-1.02,-3.45,1.42),(0.13,0.0,1.03),lens=27,fstop=5.6,focus=(0,-0.2,1.2)); done()

if __name__=='__main__': globals()[name]()
