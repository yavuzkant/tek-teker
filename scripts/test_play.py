# Yerel test: python3 scripts/test_play.py  (vite 5173'te açıkken)
import sys, json, re
from playwright.sync_api import sync_playwright
out = sys.argv[1]
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page()
    svg = open('public/icon.svg').read()
    for n in (180, 192, 512):
        pg.set_viewport_size({'width': n, 'height': n})
        pg.set_content(f'<style>body{{margin:0}}svg{{display:block;width:{n}px;height:{n}px}}</style>{svg}')
        pg.screenshot(path=f'public/icon-{n}.png')
    pg.close()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    calls = []
    def api(r):
        fn = r.request.url.split('/')[-1]; calls.append((fn, r.request.post_data))
        body = {'start_run': 'r1', 'submit_score': {'best': 1234, 'rank': 2}, 'leaderboard': [
            {'rank': i + 1, 'name': n, 'score': s, 'meters': 1, 'flips': 1, 'me': i == 1} for i, (n, s) in enumerate([('Test A', 5400), ('Test B', 1234), ('Test C', 800)])]}[fn]
        r.fulfill(json=body, headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'})
    pg.route(re.compile('supabase'), api)
    pg.goto('http://127.0.0.1:5173'); pg.wait_for_timeout(2500)
    pg.screenshot(path=f'{out}/1-home.png')
    pg.tap('#play')
    pg.evaluate('''() => { const d=(t)=>document.querySelector('#game').dispatchEvent(new PointerEvent(t,{bubbles:true}));
      let on=false; window.__bot=setInterval(()=>{const s=__tt.sim; const g=!s.dead&&__tt.autopilot(s); if(g!==on){on=g;d(g?'pointerdown':'pointerup')}},30) }''')
    for i, w in enumerate((900, 2500, 3500, 5000, 9000)):
        pg.wait_for_timeout(w); pg.screenshot(path=f'{out}/2-play{i}.png')
        print(pg.evaluate('()=>({m:__tt.sim.meters,s:__tt.sim.score,f:__tt.sim.flips,dead:__tt.sim.dead,t:__tt.sim.time})'))
    pg.evaluate("()=>{clearInterval(__bot); document.querySelector('#game').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))}")
    try: pg.wait_for_function("document.body.dataset.screen==='over'", timeout=60000)
    except Exception: print('did not end', pg.evaluate('()=>[__tt.sim.time,__tt.sim.dead]'))
    pg.wait_for_timeout(700); pg.screenshot(path=f'{out}/3-over.png')
    pg.fill('#name', 'Yavuz'); pg.tap('#save button'); pg.wait_for_timeout(400); print(pg.inner_text('#saveState'))
    pg.tap('#overBoard'); pg.wait_for_timeout(500); pg.screenshot(path=f'{out}/4-board.png')
    print(errs, calls)
    b.close()
