"""Arabic paper / label textures, drawn by the browser so the letters join correctly. Run before the scenes."""
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from paths import *
from playwright.sync_api import sync_playwright
D=HERE+'/'
CSS='''@font-face{font-family:T;src:url(file://@@FONTS@@Tajawal-Regular.ttf);font-weight:400}@font-face{font-family:T;src:url(file://@@FONTS@@Tajawal-Bold.ttf);font-weight:700}@font-face{font-family:T;src:url(file://@@FONTS@@Tajawal-ExtraBold.ttf);font-weight:800}
*{box-sizing:border-box;margin:0}html,body{width:100%;height:100%;font-family:T;direction:rtl;color:#16294a}'''.replace('@@FONTS@@',FONTS)
li=lambda n,w=(82,64,74,58,70,49,66,77): ''.join('<i style="display:block;height:9px;border-radius:5px;background:#c3cbd6;width:%d%%;margin:0 0 22px"></i>'%w[k%len(w)] for k in range(n))
row=lambda t,on: '<p style="display:flex;align-items:center;gap:22px;font-size:40px;font-weight:700;margin:0 0 24px"><span style="width:44px;height:44px;border:4px solid #0a3f8f;border-radius:8px;display:grid;place-items:center;color:#0a7be8;font-size:44px;line-height:1;font-weight:800">%s</span>%s</p>'%('✓' if on else '&nbsp;',t)
T={
 'check':(840,1160,'<div style="padding:70px 60px;background:#fdfdfb;height:100%%"><h1 style="font-size:58px;font-weight:800;border-bottom:6px solid #0a3f8f;padding-bottom:20px;margin-bottom:40px">مقارنة عروض الشركات</h1>%s<div style="margin-top:34px">%s</div></div>'%(''.join(row(a,b) for a,b in (('سجل تجاري ساري',1),('أعمال سابقة قريبة',1),('عقد صيانة واضح',1),('ضمان مكتوب',1),('جدول تنفيذ',0))),li(4))),
 'maint':(840,1160,'<div style="padding:70px 60px;background:#fdfdfb;height:100%%"><h1 style="font-size:58px;font-weight:800;border-bottom:6px solid #0a3f8f;padding-bottom:20px;margin-bottom:40px">زيارة الصيانة</h1>%s<div style="margin-top:34px">%s</div></div>'%(''.join(row(a,b) for a,b in (('غرفة الماكينات',1),('الفرامل',1),('الأبواب والكوالين',1),('الحبال',1),('حفرة البئر',0))),li(4))),
 'permit':(1000,720,'<div style="padding:46px;background:#fbf8ef;height:100%%"><div style="border:6px double #8a6d2f;height:100%%;padding:40px 54px;text-align:center"><h1 style="font-size:66px;font-weight:800;color:#16294a;margin-bottom:34px">رخصة تشغيل مصعد</h1><div style="text-align:right">%s</div><div style="display:flex;justify-content:space-between;margin-top:26px"><b style="width:120px;height:120px;border:7px solid #1c4f93;border-radius:50%%;opacity:.75"></b><i style="align-self:end;width:230px;height:7px;background:#7c8797"></i></div></div></div>'%li(5)),
 'usedtag':(520,820,'<div style="background:#e9b949;height:100%;padding:150px 40px 40px;text-align:center"><h1 style="font-size:104px;font-weight:800;color:#2b1d05">مستعمل</h1><div style="margin-top:40px;font-size:52px;font-weight:700;color:#4a350c;line-height:1.7">سنة الصنع<br>آخر صيانة<br>سبب البيع</div></div>'),
 'oil':(620,760,'<div style="background:#f3f5f8;height:100%;padding:56px 40px;text-align:center;border:16px solid #0a3f8f"><h1 style="font-size:104px;font-weight:800;color:#0a3f8f;line-height:1.25">زيت<br>تروس</h1><div style="background:#e0a313;color:#1d1503;font-size:76px;font-weight:800;margin:34px auto 26px;padding:8px 0;width:78%">SAE 140</div><div style="font-size:46px;font-weight:700">لماكينات المصاعد</div></div>'),
 'card':(860,540,'<div style="background:linear-gradient(135deg,#0a3f8f,#0a7be8);height:100%;padding:64px;color:#fff;display:flex;flex-direction:column;justify-content:space-between"><h1 style="font-size:92px;font-weight:800">كارت المصعد</h1><div style="display:flex;justify-content:space-between;align-items:end;font-size:52px;font-weight:700"><span>شقة 12</span><span style="letter-spacing:6px">)))</span></div></div>'),
 'card2':(860,540,'<div style="background:#f4f6f9;height:100%;padding:64px;color:#0a3f8f;display:flex;flex-direction:column;justify-content:space-between"><h1 style="font-size:92px;font-weight:800">كارت زائر</h1><div style="height:40px;background:#0a7be8;width:46%"></div></div>'),
 'boxA':(700,440,'<div style="background:#fbfbf9;height:100%%;padding:34px 40px;border:10px solid #16294a"><h1 style="font-size:88px;font-weight:800">كارت كنترول</h1><div style="margin-top:26px">%s</div></div>'%li(3)),
 'boxB':(700,440,'<div style="background:#fbfbf9;height:100%%;padding:34px 40px;border:10px solid #16294a"><h1 style="font-size:88px;font-weight:800">كالون باب</h1><div style="margin-top:26px">%s</div></div>'%li(3)),
 'boxC':(700,440,'<div style="background:#fbfbf9;height:100%%;padding:34px 40px;border:10px solid #16294a"><h1 style="font-size:88px;font-weight:800">كونتاكتور</h1><div style="margin-top:26px">%s</div></div>'%li(3)),
 'boxD':(700,440,'<div style="background:#fbfbf9;height:100%%;padding:34px 40px;border:10px solid #16294a"><h1 style="font-size:88px;font-weight:800">إنفرتر</h1><div style="margin-top:26px">%s</div></div>'%li(3)),
 'orig':(600,360,'<div style="background:linear-gradient(120deg,#d7e6f7,#f7e7ff 35%,#dff7ee 65%,#cfe0ff);height:100%;padding:30px;text-align:center;border:12px solid #0a3f8f"><h1 style="font-size:100px;font-weight:800;color:#0a3f8f">أصلي</h1><div style="height:90px;margin-top:16px;background:repeating-linear-gradient(90deg,#16294a 0 7px,transparent 7px 14px,#16294a 14px 18px,transparent 18px 30px)"></div></div>'),
 'load':(900,520,'<div style="background:#f4f6f9;height:100%;padding:44px 50px;border:12px solid #16294a;text-align:center"><h1 style="font-size:96px;font-weight:800">الحمولة</h1><div style="font-size:150px;font-weight:800;color:#b3261e;line-height:1.2">2000 كجم</div></div>'),
 'pricetag':(420,640,'<div style="background:#fff;height:100%;padding:120px 24px 24px;text-align:center"><div style="font-size:78px;font-weight:800;color:#0a3f8f;line-height:1.35">اطلب<br>السعر</div></div>'),
}
if __name__=='__main__':
    with sync_playwright() as p:
        b=p.chromium.launch()
        for n,(w,h,html) in T.items():
            q=D+'tmp_tex.html'; open(q,'w').write('<!doctype html><html lang=ar><meta charset=utf-8><style>'+CSS+'</style><body>'+html+'</body></html>')
            g=b.new_page(viewport={'width':w,'height':h}); g.goto('file://'+q); g.wait_for_timeout(150); g.screenshot(path=D+'tex_'+n+'.png'); g.close()
        b.close(); os.remove(D+'tmp_tex.html'); print(len(T),'textures')
