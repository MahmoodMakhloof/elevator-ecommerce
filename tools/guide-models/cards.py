"""The pictures shown when a guide is shared (WhatsApp, Facebook): one 1200x630 JPEG per guide, made of the part's own
render, its title and the logo.

    python3 cards.py [key ...]      # needs Playwright's Chromium (pip install playwright)

Titles come from packages/guides; run again after changing a title or a model.
"""
import base64, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
PICTURES = os.path.join(ROOT, 'frontend-client/public/images/guides/3d')
OUT = os.path.join(ROOT, 'frontend-client/public/images/guides/og')
FONTS = os.path.join(ROOT, 'mobile/packages/core/assets/fonts')

def data(path, kind):
    with open(path, 'rb') as f:
        return f'data:{kind};base64,{base64.b64encode(f.read()).decode()}'

def titles():
    """[{key, title, picture}] for every guide and the hub, from the shared content."""
    code = "import { shareCards } from './packages/guides/cards'; console.log(JSON.stringify(shareCards()))"
    got = subprocess.run(['npx', '--yes', 'tsx', '-e', code], cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(got.stdout.strip().split('\n')[-1])

PAGE = '''<!doctype html><html dir="rtl" lang="ar"><meta charset="utf-8"><style>
@font-face{font-family:T;font-weight:500;src:url(%(medium)s)}@font-face{font-family:T;font-weight:800;src:url(%(bold)s)}
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;font-family:T;background:#fff;color:#0b1b3a;display:flex;overflow:hidden}
.t{width:560px;padding:64px 56px 56px 0;display:flex;flex-direction:column}.k{font-weight:500;font-size:30px;color:#0a5fc2}
h1{font-weight:800;font-size:%(size)dpx;line-height:1.4;margin-top:20px;text-wrap:balance}.l{height:48px;margin-top:auto;align-self:flex-start}
.p{flex:1;display:grid;place-items:center;height:630px}.p img{max-width:620px;max-height:%(tall)dpx;object-fit:contain}
</style><div class="t"><p class="k">دليل صيانة المصاعد</p><h1>%(title)s</h1><img class="l" src="%(logo)s"></div><div class="p"><img src="%(picture)s"></div></html>'''

def main(only):
    from playwright.sync_api import sync_playwright
    os.makedirs(OUT, exist_ok=True)
    fixed = {'medium': data(f'{FONTS}/Tajawal-Medium.ttf', 'font/ttf'), 'bold': data(f'{FONTS}/Tajawal-ExtraBold.ttf', 'font/ttf'),
             'logo': data(os.path.join(ROOT, 'branding/v2/montra-lockup-horizontal.svg'), 'image/svg+xml')}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={'width': 1200, 'height': 630})
        for card in titles():
            if only and card['key'] not in only:
                continue
            picture = os.path.join(PICTURES, card['picture'] + '.webp')
            page.set_content(PAGE % {**fixed, 'title': card['title'], 'size': 62 if len(card['title']) < 44 else 54, 'tall': 600 if card['picture'] == 'elevator' else 520, 'picture': data(picture, 'image/webp')})
            page.evaluate('document.fonts.ready')
            page.screenshot(path=f"{OUT}/{card['key']}.jpg", type='jpeg', quality=84)
            print(card['key'], os.path.getsize(f"{OUT}/{card['key']}.jpg") // 1024, 'KB', flush=True)
        browser.close()

if __name__ == '__main__':
    main(sys.argv[1:])
