# Uçtan uca yerel test. Yerel Supabase kopyası ve 5173'te vite gerekir:
#   python3 scripts/test_play.py CIKTI_KLASORU
import subprocess, sys
from playwright.sync_api import sync_playwright
out = sys.argv[1]
sql = lambda q: subprocess.run(['psql', '-h', '127.0.0.1', '-p', '5499', '-U', 'postgres', '-d', 'dr', '-Atc', q], capture_output=True, text=True).stdout.strip()
URL = 'http://127.0.0.1:5173'
with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []
    def phone():
        c = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
        pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL); return pg
    shot = lambda pg, n: pg.screenshot(path=f'{out}/{n}.png')
    scr = lambda pg, s: pg.wait_for_function(f"document.body.dataset.screen==='{s}'", timeout=90000)
    pg = phone(); scr(pg, 'auth')
    pg.tap('#tabSignup'); pg.fill('#user', 'a!'); pg.fill('#pass', 'deneme1'); pg.tap('#authGo'); print('kötü ad:', pg.inner_text('#authState'))
    pg.fill('#user', 'Işık_34'); pg.wait_for_timeout(500); shot(pg, 'auth'); pg.tap('#authGo'); scr(pg, 'home'); pg.wait_for_timeout(1200)
    for c in ('istanbul', 'surmene', 'ankara', 'paris', 'kapadokya'):
        pg.wait_for_timeout(1500); shot(pg, f'home-{c}')
        pg.tap('#play'); pg.wait_for_timeout(200)
        pg.evaluate("()=>{window.__b=setInterval(()=>{const s=__tt.sim;s.gas=!s.dead&&__tt.autopilot(s)},30)}")
        pg.wait_for_timeout(5500); shot(pg, f'play-{c}')
        if c != 'kapadokya':
            m = {'istanbul': 700, 'surmene': 1250, 'ankara': 1850, 'paris': 1850}[c]
            pg.evaluate("(m)=>{const s=__tt.sim;s.x=m*32;s.terrain.ensure(s.x+3000);s.y=s.terrain.height(s.x)-60;s.vx=500;s.a=Math.atan(s.terrain.slope(s.x));s.storm=s.x-900}", m)
            pg.wait_for_timeout(1500); shot(pg, f'late-{c}')
            pg.evaluate("()=>{const s=__tt.sim;s.storm=s.x-170;}"); pg.wait_for_timeout(350); shot(pg, f'storm-{c}')
            pg.tap('#pause'); pg.tap('#quit')
        else:
            pg.evaluate("()=>{clearInterval(__b);__tt.sim.gas=false;__tt.sim.shield=false;__tt.sim.storm=__tt.sim.x-60}"); scr(pg, 'over')
            pg.wait_for_function("document.querySelector('#saveState').textContent.includes('kazandın')", timeout=9000); shot(pg, 'over')
            print('skor:', pg.inner_text('#finalScore'), '|', pg.inner_text('#saveState')); pg.tap('#overHome')
        pg.evaluate("clearInterval(window.__b)"); scr(pg, 'home'); pg.tap('#nextCity')
    print('sunucu:', sql("select s.map,s.score,p.coins from scores s join profiles p on p.id=s.user_id"))
    pg.tap('#openGarage'); pg.wait_for_timeout(300); shot(pg, 'garage-1')
    sql("update profiles set coins=30000"); pg.reload(); scr(pg, 'home'); print('yenilenince içeride:', pg.inner_text('#account'), pg.inner_text('#wallet'))
    pg.tap('#openGarage'); pg.wait_for_timeout(200)
    for n in ('vizviz', 'pera', 'agirabi', 'simsek', 'demir'):
        pg.tap('#nextBike'); pg.wait_for_timeout(120); pg.tap('#bikeGo'); pg.wait_for_function("document.querySelector('#shopState').textContent.includes('artık senin')"); shot(pg, f'bike-{n}')
    for _ in range(4):
        pg.tap('#parts .part:first-child button'); pg.wait_for_function("document.querySelector('#shopState').textContent.includes('seviye')"); pg.wait_for_timeout(100)
    pg.tap('#paints button:nth-child(3)'); pg.wait_for_function("document.querySelector('#shopState').textContent.includes('Çini')")
    pg.tap('#rims button:nth-child(2)'); pg.wait_for_function("document.querySelector('#shopState').textContent.includes('Altın')"); pg.wait_for_timeout(100); shot(pg, 'garage-2')
    pg.evaluate("document.querySelector('.scroll').scrollTop=0"); pg.wait_for_timeout(100); shot(pg, 'garage-3'); pg.tap('#closeGarage')
    pg.tap('#openBoard'); pg.wait_for_timeout(300); pg.tap('#boardTabs button:nth-child(5)'); pg.wait_for_timeout(500); shot(pg, 'board')
    # ikinci telefon
    p2 = phone(); scr(p2, 'auth'); p2.fill('#user', 'IŞIK_34'); p2.fill('#pass', 'yanlis1'); p2.tap('#authGo'); p2.wait_for_function("document.querySelector('#authState').textContent"); print('yanlış parola:', p2.inner_text('#authState'))
    p2.fill('#pass', 'deneme1'); p2.tap('#authGo'); scr(p2, 'home'); print('2. telefon:', p2.inner_text('#account'), p2.inner_text('#wallet'), p2.evaluate("JSON.parse(localStorage['dr.profile']).bike"))
    p2.tap('#play'); p2.wait_for_timeout(1300); shot(p2, 'phone2'); p2.tap('#pause'); p2.tap('#quit'); p2.tap('#account'); shot(p2, 'account'); p2.tap('#logout'); scr(p2, 'auth'); p2.reload(); scr(p2, 'auth')
    pg.reload(); scr(pg, 'home'); print('1. telefon hâlâ içeride')
    print('hatalar:', errs); b.close()
