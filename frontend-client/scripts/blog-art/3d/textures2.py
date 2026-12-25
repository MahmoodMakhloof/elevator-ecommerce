import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from textures import CSS,D,li
from playwright.sync_api import sync_playwright
import os
r=lambda a,b: '<div style="display:flex;justify-content:space-between;border:3px solid #20262e;margin:-3px 0 0;padding:4px 18px;font-size:40px;font-weight:700"><span>%s</span><span dir=ltr>%s</span></div>'%(a,b)
T={'nameplate':(1000,660,'<div style="background:linear-gradient(120deg,#d9dde1,#f1f3f5 40%,#cfd4d9);height:100%;padding:30px 40px;border:8px solid #9aa2aa;border-radius:22px;color:#14181d"><h1 style="font-size:56px;font-weight:800;text-align:center;margin-bottom:16px">ماكينة مصعد</h1>'+''.join((r('القدرة','5.5 kW'),r('الجهد','380 V'),r('التيار','12.5 A'),r('لفات الموتور','1440 rpm'),r('الحمولة','450 kg'),r('السرعة','1.0 m/s'),r('الرقم المسلسل','A-04871')))+'</div>'),
 'loadp':(700,420,'<div style="background:#f4f6f9;height:100%;padding:34px 40px;border:10px solid #16294a;text-align:center"><h1 style="font-size:74px;font-weight:800">6 أفراد</h1><div style="font-size:110px;font-weight:800;color:#0a3f8f;line-height:1.3">450 كجم</div></div>')}
with sync_playwright() as p:
    b=p.chromium.launch()
    for n,(w,h,html) in T.items():
        q=D+'tmp_tex.html'; open(q,'w').write('<!doctype html><html lang=ar><meta charset=utf-8><style>'+CSS+'</style><body>'+html+'</body></html>'); g=b.new_page(viewport={'width':w,'height':h}); g.goto('file://'+q); g.wait_for_timeout(150); g.screenshot(path=D+'tex_'+n+'.png'); g.close()
    b.close(); os.remove(D+'tmp_tex.html')
