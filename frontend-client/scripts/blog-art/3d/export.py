"""Finished pictures for the site: covers (mark only) and figures (numbered pins)."""
import json,os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from finish import *
DST=SITE+'/public/images/blog/'
COVERS={ # render -> (file, mark corner)
 'spare_parts_prices':('elevator-spare-parts','br'),'spare_parts_types':('elevator-parts-by-system','bl'),'genuine_parts':('genuine-elevator-parts','br'),'brands':('elevator-parts-brands-shelf','bl'),'when_to_replace':('worn-elevator-rope','tr'),
 'elevator_prices':('elevator-price-egypt','bl'),'installation_cost':('elevator-installation-site','br'),'elevator_types':('elevator-types-compared','br'),'elevator_machine':('elevator-machine-room','bl'),'fault_codes':('elevator-fault-code-display','br'),
 'maintenance':('elevator-maintenance-tools','br'),'license_':('elevator-operating-license','br'),'shaft_dimensions':('elevator-shaft-top-view','bl'),'doors':('elevator-doors-automatic-swing','br'),'home_elevator':('home-elevator-villa','br'),
 'cabin_decor':('elevator-cabin-walnut-decor','bl'),'external_panoramic':('panoramic-outdoor-elevator','bl'),'control_card':('elevator-control-panel-card','bl'),'access_control':('elevator-access-card-reader','bl'),'choose_company':('choose-elevator-company-checklist','bl'),
 'emergency':('elevator-emergency-button','br'),'hydraulic':('hydraulic-elevator-unit','bl'),'used_elevator':('used-elevator-machine','br'),'freight_car_lifts':('freight-elevator-loading','bl'),'machine_oil':('elevator-machine-oil','br'),
 'elderly_lift':('elevator-wheelchair-access','br'),'electricity':('elevator-electricity-panel','bl'),'old_building':('elevator-old-building-staircase','br'),'dumbwaiter_full':('dumbwaiter-kitchen','br')}
# figure -> (file, pins in the order of the article's list, crop box or None, mark corner)
FIGS={
 'f_parts':('elevator-parts-names',[('contactor',0,0),('lock',0,0),('rope',0,0),('sheave',0,0),('card',0,0),('battery',0,0),('button',0,0),('shoe',0,0),('encoder',0,0),('roller',0,0),('sensor',0,0)],(0,50,1280,820),'br'),
 'f_cutaway':('elevator-cutaway-parts',[('machine',176,-30),('cabinet',-176,-16),('governor',-200,40),('rails',-240,6),((579,600),268,-44),((640,1130),250,30),('cwt',196,0),('ldoor',-164,10),('buffer',284,8)],(176,24,936,1580),'bl',31),
 'f_genuine':('genuine-vs-copy-contactor',[('label',0,0),('screw',0,0),((800,405),0,0),((1010,470),0,0)],None,'br'),
 'f_nameplate':('elevator-machine-nameplate',[((386,371),-96,0),((386,417),-96,0),((386,461),-96,0),((386,505),-96,0),((386,548),-96,0),((386,592),-96,0),((386,636),-96,0)],None,'br',19),
 'f_rope':('worn-rope-signs',[('new',0,0),('broken',0,0),('rust',0,0),('rule',0,0)],None,'tl'),
 'f_price':('elevator-cost-items',[('machine',210,-26),('cabinet',-200,-10),('rails',-216,-20),((748,850),250,40),('cwt',204,-20),('ldoor',-150,6),('governor',-190,52),('buffer',300,16)],(330,0,1130,1180),'bl',31),
 'f_stages':('elevator-installation-stages',[('s1',0,0),('s2',0,0),('s3',0,0),('s4',0,0)],(0,20,1150,820),'tl'),
 'f_types':('elevator-drive-types',[('mr_machine',112,-14),('mr_cwt',92,0),('mrl_machine',112,-6),('hyd_unit',-118,34),('hyd_piston',118,0)],(170,40,1130,820),'br'),
 'fig_machines':('geared-vs-gearless-machine',[((590,110),0,0),((366,100),-86,-40),((150,150),-60,-62),((250,360),0,0),((66,500),0,40),((600,440),0,0),((1020,150),0,0),((828,250),-40,60),((1025,320),0,0)],None,'br'),
 'f_cabinet':('elevator-control-cabinet-parts',[('display',112,-6),('leds',-116,0),((868,104),104,-4),('breakers',0,0),('contactors',0,0),('relays',0,0),('trafo',0,0),('terminals',0,0)],None,'br'),
 'f_points':('elevator-machine-check-points',[('brake',-60,-74),((395,316),-40,-110),('sheave',0,0),('ropes',-100,-30),('motor',0,0),('pads',-104,24)],None,'br'),
 'f_safety':('elevator-safety-parts',[('governor',0,0),('buffer',0,0),('lock',0,0),('gear',0,0),('limit',0,0)],None,'br'),
 'f_plan':('elevator-shaft-plan-dimensions',[],None,'br'),'f_section':('elevator-shaft-section-dimensions',[],None,'br'),
 'f_header':('automatic-door-mechanism',[('motor',0,0),((470,240),0,-84),((770,286),-46,-108),('track',0,64),((700,341),-40,86),((608,338),-90,52),('coupler',84,24),('control',0,0),('panel',0,0)],None,'br'),
 'f_swing':('semi-automatic-elevator-door-parts',[('closer',0,0),('glass',0,0),('handle',-84,30),('frame',-90,0),('call',0,96),((528,1036),-104,-52)],(330,0,1280,1056),'br'),
 'f_home':('home-elevator-types',[((214,812),0,0),((638,806),0,0),((1060,790),0,0)],None,'tr'),
 'f_cabin':('elevator-cabin-parts',[((285,470),-108,8),('wall',0,0),('back',0,0),('mirror',0,0),('rail',0,0),((716,52),0,0),((640,872),0,0)],None,'br'),
 'f_pano':('panoramic-elevator-car',[((425,470),0,0),((914,430),120,-34),((690,592),0,0),('light',0,0),((443,190),-128,-60)],None,'br'),
 'f_card':('elevator-control-card-parts',[('top',0,0),('leds',0,0),('display',112,-26),('keys',118,34),('cpu',0,0),('relays',0,0),('out',0,0)],None,'br'),
 'f_access':('elevator-access-types',[((119,158),0,0),((396,148),0,0),((664,144),0,0),((944,172),0,0),((470,628),0,0),((708,652),0,0),((1045,684),0,0)],None,'bl'),
 'f_checklist':('elevator-offers-comparison',[],(250,130,1280,860),'bl'),
 'f_cop':('elevator-emergency-panel',[((690,173),68,0),('floors',112,0),('alarm',-104,-8),('open',104,-8),('speaker',112,8)],(372,20,1092,960),'br',28),
 'f_hydraulic':('hydraulic-elevator-parts',[('tank',0,0),('motor',0,0),((543,372),0,-84),((577,484),8,92),('hose',0,0),('cylinder',0,0),((884,62),0,0),('rail',0,0)],None,'br'),
 'f_used':('used-machine-check-points',[((256,520),0,0),((395,298),-70,-112),((575,190),-44,-112),((753,300),134,-176),('base',0,0)],None,'br'),
 'f_freight':('freight-elevator-parts',[((312,330),-118,-44),((640,190),0,86),('bumper',0,0),((470,630),0,0),((1007,300),0,-96),((985,440),110,16)],None,'br'),
 'f_oil':('elevator-oil-colors',[((177,690),0,0),((486,690),0,0),((794,690),0,0),((1103,690),0,0)],None,'tl'),
 'f_elderly':('accessible-elevator-cabin',[('rail',0,0),('seat',-30,96),((1093,548),108,-78),((690,345),0,0),((600,936),-262,-34)],None,'br'),
 'f_electric':('elevator-electric-panel-parts',[((196,503),0,0),((751,214),0,-82),((842,214),68,-82),((772,440),-20,-84),((935,436),0,-80),((470,470),0,-96)],None,'bl'),
 'f_oldup':('old-building-elevator-parts',[((560,245),0,0),('door',0,0),((966,664),110,-70),((841,610),66,-190)],None,'br'),
 'f_dumb':('dumbwaiter-parts',[('shutter',0,-14),((760,452),0,0),((549,530),0,0),((952,480),112,0),((590,752),0,88),((366,457),-112,0)],None,'br'),
}
def dims(im,L,r=28):
    """L: (n, axis 'h'|'v', a, b, at, pin position 0..1, extension from) – an arrowed dimension line with its number"""
    k=3; W=(255,255,255,255); B=(10,63,143,255); A=Image.new('RGBA',(im.width*k,im.height*k),(0,0,0,0)); d=ImageDraw.Draw(A); P=[]
    def ln(x0,y0,x1,y1,w,c): d.line([(x0*k,y0*k),(x1*k,y1*k)],fill=c,width=int(w*k))
    for n,ax,a,b,at,t,ext in L:
        for w,c in ((9,W),(4,B)):
            g=0 if c==B else 2.5
            if ax=='h':
                ln(a,at,b,at,w,c)
                for e in (a,b): ln(e,(at-17) if ext is None else min(ext,at-17),e,(at+17) if ext is None else max(ext,at+17),w*0.7,c)
                for e,q in ((a,1),(b,-1)): d.polygon([((e-q*g)*k,at*k),((e+q*(20+g))*k,(at-9-g)*k),((e+q*(20+g))*k,(at+9+g)*k)],fill=c)
            else:
                ln(at,a,at,b,w,c)
                for e in (a,b): ln((at-17) if ext is None else min(ext,at-17),e,(at+17) if ext is None else max(ext,at+17),e,w*0.7,c)
                for e,q in ((a,1),(b,-1)): d.polygon([(at*k,(e-q*g)*k),((at-9-g)*k,(e+q*(20+g))*k),((at+9+g)*k,(e+q*(20+g))*k)],fill=c)
        m=a+(b-a)*t; P.append((n,m,at) if ax=='h' else (n,at,m))
    A=A.resize(im.size,Image.LANCZOS); im.paste(A,(0,0),A); return pins(im,P,r=r)
def make(name,lo=False):
    f,P,crop,mk,*R=FIGS[name]; im=Image.open(OUT+name+('_lo' if lo else '')+'.png').convert('RGB'); J=json.load(open(OUT+name+'.json')) if os.path.exists(OUT+name+'.json') else {}
    pts=[]
    for i,(k,dx,dy) in enumerate(P):
        x,y=(J[k] if isinstance(k,str) else k); pts.append((i+1,x,y,dx,dy))
    if name=='f_plan': im=dims(im,[(1,'h',278,1001,334,0.5,None),(2,'v',178,942,942,0.3,None),(3,'h',454,826,988,0.5,None),(4,'h',396,884,760,0.5,None)],32); pts=[(5,470,248,0,0)]
    if name=='f_elderly': im=dims(im,[(1,'h',432,868,838,0.5,None)],31); pts=[(n+1,*x) for n,*x in pts]  # 1 is the clear door width
    if name=='f_section': im=dims(im,[(1,'v',1211,1406,838,0.5,745),(2,'v',758,1211,96,0.5,180),(3,'v',109,758,838,0.5,745)],30); crop=(36,40,936,1470)
    if crop: im=im.crop(crop); pts=[(n,x-crop[0],y-crop[1],dx,dy) for n,x,y,dx,dy in pts]
    r=R[0] if R else max(24,round(im.width*0.0245)); im=pins(im,pts,r=r) if pts else im
    return f,mark(im,mk,h=max(24,round(im.width*0.0225)))

def label(im,t,x,y,size=34):
    """a word in a white pill, for before/after pictures"""
    k=3; f=F('Bold',size*k); b=f.getbbox(t); w,h=b[2]-b[0]+2*22*k,int(size*1.7)*k; L=Image.new('RGBA',(w,h),(0,0,0,0)); d=ImageDraw.Draw(L); d.rounded_rectangle([0,0,w-1,h-1],h//2,fill=(255,255,255,242)); d.text((w/2-(b[0]+b[2])/2,h/2-(b[1]+b[3])/2),t,font=f,fill=(10,38,84,255))
    L=L.resize((w//k,h//k),Image.LANCZOS); im.paste(L,(int(x-L.width/2),int(y)),L); return im
def before_after_cover():
    a=Image.open(OUT+'cab_old.png').convert('RGB'); b=Image.open(OUT+'cabin_decor.png').convert('RGB'); a,b=[i if i.size==(1280,720) else i.resize((1280,720),Image.LANCZOS) for i in (a,b)]
    im=b.copy(); im.paste(a.crop((0,0,640,720)),(0,0)); d=ImageDraw.Draw(im); d.rectangle([637,0,642,720],fill=(255,255,255)); label(im,'قبل',560,34); label(im,'بعد',720,34); return mark(im,'br')
def before_after_panel():
    a,b=[Image.open(OUT+n+'.png').convert('RGB').crop((420,20,860,960)) for n in ('f_cop_old','f_cop')]; im=Image.new('RGB',(886,940),'white'); im.paste(a,(0,0)); im.paste(b,(446,0)); label(im,'قبل',90,30,28); label(im,'بعد',796,30,28); return mark(im,'br',h=24)
def build():
    """every picture of the 30 articles -> frontend-client/public/images/blog, and their sizes for the articles"""
    os.makedirs(DST,exist_ok=True); size={}
    def put(f,im): save(im,DST+f+'.webp'); size[f+'.webp']=im.size
    for n,(f,mk) in COVERS.items(): put(f,cover(n,where=mk))
    put('elevator-renovation-before-after',before_after_cover()); put('elevator-panel-before-after',before_after_panel())
    for n in FIGS: put(*make(n))
    t='/** Written by the picture kit (frontend-client/scripts/blog-art/3d/export.py): [width, height] of every article picture. */\nexport const PICTURE_SIZES: Record<string, [number, number]> = {\n'+''.join("  '%s': [%d, %d],\n"%(k,*size[k]) for k in sorted(size))+'};\n'
    open(REPO+'/backend/src/scripts/seo-blog/picture-sizes.ts','w').write(t); return size
if __name__=='__main__': z=build(); print(len(z),'pictures')
