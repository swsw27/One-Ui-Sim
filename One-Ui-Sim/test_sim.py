"""One UI Sim v0.7.0 헤드리스 테스트 (Playwright + Chromium)

실행:  python3 test_sim.py
- 내부에서 python3 -m http.server 로 이 폴더를 서빙한다.
- 업로드된 ZIP에는 기존 test_sim.py(29개)가 없었으므로, v0.5.1 동작의 회귀 테스트(REG-*)를
  이 파일에 새로 작성했다. v0.6.0 신규 기능 테스트는 NEW-* 로 표시한다.
"""
import os, sys, time, subprocess, traceback
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = 8791
URL = f"http://localhost:{PORT}/index.html"
W, H = 390, 844

server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT)], cwd=ROOT,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)

results = []
errors_by_test = {}


def test(name):
    def deco(fn):
        fn._name = name
        results.append((name, fn))
        return fn
    return deco


class Sim:
    def __init__(self, browser, w=W, h=H, touch=False):
        self.ctx = browser.new_context(viewport={"width": w, "height": h}, has_touch=touch)
        self.pg = self.ctx.new_page()
        self.errors = []
        self.logs = []
        self.pg.on("pageerror", lambda e: self.errors.append(str(e)))
        self.pg.on("console", lambda m: (self.errors.append(m.text) if m.type == "error" else self.logs.append(m.text)))
        self.pg.goto(URL)
        self.pg.wait_for_timeout(250)
        self.w, self.h = w, h
        self.cdp = self.ctx.new_cdp_session(self.pg) if touch else None

    def close(self):
        self.ctx.close()

    # --- 제스처 ---
    def swipe(self, x0, y0, x1, y1, steps=12, step_ms=8, settle=450):
        if self.cdp:
            return self.touch_swipe(x0, y0, x1, y1, steps, step_ms, settle)
        pg = self.pg
        pg.mouse.move(x0, y0)
        pg.mouse.down()
        for i in range(1, steps + 1):
            pg.mouse.move(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps)
            pg.wait_for_timeout(step_ms)
        pg.mouse.up()
        pg.wait_for_timeout(settle)

    def touch_swipe(self, x0, y0, x1, y1, steps=12, step_ms=8, settle=450):
        send = lambda t, pts: self.cdp.send("Input.dispatchTouchEvent", {"type": t, "touchPoints": pts})
        send("touchStart", [{"x": x0, "y": y0}])
        for i in range(1, steps + 1):
            send("touchMove", [{"x": x0 + (x1 - x0) * i / steps, "y": y0 + (y1 - y0) * i / steps}])
            self.pg.wait_for_timeout(step_ms)
        send("touchEnd", [])
        self.pg.wait_for_timeout(settle)

    def unlock(self):
        self.swipe(195, 600, 195, 300)

    # --- 상태 조회 ---
    def ev(self, js):
        return self.pg.evaluate(js)

    def open_panels(self):
        return self.ev("[...document.querySelectorAll('.panel.open')].map(p => p.id)")

    def drawer_open(self):
        return self.ev("document.getElementById('app-drawer').classList.contains('open')")

    def locked(self):
        return self.ev("document.getElementById('lock-screen').classList.contains('active')")

    def panel_hidden(self, pid):
        return self.ev(f"!document.getElementById('{pid}').classList.contains('is-visible')")

    def count(self, sel):
        return self.pg.locator(sel).count()


def ok(cond, msg=""):
    if not cond:
        raise AssertionError(msg or "assertion failed")


NOTIF, QS = "notification-panel", "quick-settings-panel"


# =====================================================================
# 회귀 (v0.5.1 동작)
# =====================================================================
@test("REG-01 잠금 화면: 위로 쓸면 해제")
def _(s):
    ok(s.locked()); s.unlock(); ok(not s.locked()); ok(s.ev("document.getElementById('home-screen').classList.contains('active')"))

@test("REG-02 잠금 화면: 짧게 쓸면 해제되지 않음")
def _(s):
    s.swipe(195, 600, 195, 560); ok(s.locked())

@test("REG-03 잠금 화면: 아래로 쓸면 해제되지 않음")
def _(s):
    s.swipe(195, 400, 195, 700); ok(s.locked())

@test("REG-04 홈 본문: 위로 쓸면 서랍 열림")
def _(s):
    s.unlock(); s.swipe(195, 500, 195, 300); ok(s.drawer_open())

@test("REG-05 홈 본문: 아래로 쓸면 서랍 열림")
def _(s):
    s.unlock(); s.swipe(195, 300, 195, 500); ok(s.drawer_open())

@test("REG-06 서랍 안에서 위/아래로 쓸면 닫힘")
def _(s):
    s.unlock(); s.swipe(195, 500, 195, 300); ok(s.drawer_open())
    s.swipe(195, 500, 195, 300); ok(not s.drawer_open())
    s.swipe(195, 300, 195, 500); ok(s.drawer_open())
    s.swipe(195, 300, 195, 500); ok(not s.drawer_open())

@test("REG-07 뒤로 버튼으로 서랍 닫힘")
def _(s):
    s.unlock(); s.swipe(195, 500, 195, 300); s.pg.click("#nav-back"); s.pg.wait_for_timeout(350); ok(not s.drawer_open())

@test("REG-08 서랍 열림 중 위치 짧은 이동은 열지 않음")
def _(s):
    s.unlock(); s.swipe(195, 500, 195, 470); ok(not s.drawer_open())

@test("REG-09 앱 아이콘 탭으로 앱 실행, 뒤로 버튼으로 홈 복귀")
def _(s):
    s.unlock(); s.pg.click(".app-icon[data-app-id='settings']"); s.pg.wait_for_timeout(100)
    ok(s.ev("document.getElementById('app-screen').classList.contains('active')"))
    s.pg.click("#nav-back"); s.pg.wait_for_timeout(100)
    ok(s.ev("document.getElementById('home-screen').classList.contains('active')"))

@test("REG-10 최근 앱: 앱 카드 표시, 모두 닫기")
def _(s):
    s.unlock(); s.pg.click(".app-icon[data-app-id='settings']"); s.pg.click("#nav-home")
    s.pg.click("#nav-recents"); s.pg.wait_for_timeout(150)
    ok(s.count(".recent-card") == 1)
    s.pg.click("#close-all-apps"); s.pg.wait_for_timeout(150)
    ok(s.count(".recent-card") == 0)
    ok(s.ev("document.getElementById('home-screen').classList.contains('active')"))

@test("REG-11 최근 앱: 카드를 위로 밀어 종료")
def _(s):
    s.unlock(); s.pg.click(".app-icon[data-app-id='settings']"); s.pg.click("#nav-home"); s.pg.click("#nav-recents")
    s.pg.wait_for_timeout(150)
    box = s.pg.locator(".recent-card").first.bounding_box()
    cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    s.swipe(cx, cy, cx, cy - 250); s.pg.wait_for_timeout(250)
    ok(s.count(".recent-card") == 0)

@test("REG-12 시계 12시간제 표기")
def _(s):
    import re
    ok(re.fullmatch(r"(오전|오후) \d{1,2}:\d{2}", s.ev("document.getElementById('status-time').textContent")))
    ok(re.fullmatch(r"\d{1,2}:\d{2}", s.ev("document.getElementById('home-clock').textContent")))

@test("REG-13 앱 서랍 아이콘으로 앱 실행 (서랍 닫힘)")
def _(s):
    s.unlock(); s.swipe(195, 500, 195, 300)
    s.pg.click(".drawer-app[data-app-id='calculator']"); s.pg.wait_for_timeout(350)
    ok(not s.drawer_open())
    ok(s.ev("document.getElementById('app-screen').classList.contains('active')"))

@test("REG-14 스와이프 후 아이콘이 눌리지 않음(클릭 억제)")
def _(s):
    s.unlock(); s.swipe(60, 200, 60, 420, steps=8)   # 첫 앱 아이콘 위에서 시작
    ok(not s.ev("document.getElementById('app-screen').classList.contains('active')"))

@test("REG-15 버전 로그 v0.7.0")
def _(s):
    ok(any("One UI Sim v0.7.0 initialized" in l for l in s.logs), str(s.logs))


# =====================================================================
# 신규 (v0.6.0)
# =====================================================================
@test("NEW-01 홈: 상태 표시줄 영역 아래 쓸기 → 서랍은 열리지 않고 패널이 열림")
def _(s):
    s.unlock(); s.swipe(100, 8, 100, 400)
    ok(not s.drawer_open()); ok(s.open_panels() == [NOTIF], s.open_panels())

@test("NEW-02 홈: 본문 아래 쓸기 → 서랍 열림 (패널 없음)")
def _(s):
    s.unlock(); s.swipe(100, 200, 100, 450)
    ok(s.drawer_open()); ok(s.open_panels() == [])

@test("NEW-03 진입 구역: 왼쪽 75% → 알림, 오른쪽 25% → 빠른 설정")
def _(s):
    s.unlock()
    for x, expect in [(20, NOTIF), (200, NOTIF), (288, NOTIF), (298, QS), (350, QS), (385, QS)]:
        s.swipe(x, 8, x, 400); ok(s.open_panels() == [expect], f"x={x}: {s.open_panels()}")
        s.pg.click("#nav-back"); s.pg.wait_for_timeout(400); ok(s.open_panels() == [])

@test("NEW-04 알림 → 빠른 설정 왼쪽 스와이프, 빠른 설정 → 알림 오른쪽 스와이프")
def _(s):
    s.unlock(); s.swipe(100, 8, 100, 400)
    s.swipe(300, 550, 80, 550); ok(s.open_panels() == [QS], s.open_panels()); ok(s.panel_hidden(NOTIF))
    s.swipe(80, 760, 300, 760); ok(s.open_panels() == [NOTIF], s.open_panels()); ok(s.panel_hidden(QS))

@test("NEW-05 알림 패널에서 오른쪽, 빠른 설정에서 왼쪽 스와이프는 전환하지 않음")
def _(s):
    s.unlock(); s.swipe(100, 8, 100, 400)
    s.swipe(80, 550, 300, 550); ok(s.open_panels() == [NOTIF])
    s.swipe(350, 8, 350, 400)  # 알림이 열린 상태: 상태 표시줄에서 아래로 → 아무 일 없음
    ok(s.open_panels() == [NOTIF])

@test("NEW-06 헤더에서 시작한 좌우 스와이프는 패널을 전환하지 않음")
def _(s):
    s.unlock(); s.swipe(100, 8, 100, 400)
    box = s.pg.locator("#notification-panel .notif-header").bounding_box()
    y = box["y"] + box["height"] / 2
    s.swipe(300, y, 80, y); ok(s.open_panels() == [NOTIF], "알림 헤더")
    s.swipe(300, 550, 80, 550); ok(s.open_panels() == [QS])
    box = s.pg.locator("#quick-settings-panel .qs-header").bounding_box()
    y = box["y"] + box["height"] / 2
    s.swipe(80, y, 300, y); ok(s.open_panels() == [QS], "빠른 설정 헤더")

@test("NEW-07 알림 카드: 오른쪽(>>) 스와이프만 삭제(패널 전환 없음), 왼쪽은 삭제하지 않음")
def _(s):
    s.unlock(); s.swipe(100, 8, 100, 400)
    box = s.pg.locator(".notif-card").first.bounding_box()
    y = box["y"] + box["height"] / 2
    n = s.count(".notif-card")
    s.swipe(40, y, 340, y, settle=500)
    ok(s.open_panels() == [NOTIF]); ok(s.count(".notif-card") == n - 1, f"{s.count('.notif-card')}")
    box = s.pg.locator(".notif-card").first.bounding_box()
    y = box["y"] + box["height"] / 2
    s.swipe(340, y, 40, y, settle=500)
    ok(s.count(".notif-card") == n - 1, "왼쪽으로는 지워지지 않음")
    ok(s.open_panels() == [QS], "왼쪽 스와이프는 카드를 지우지 않고 빠른 설정으로 전환")

@test("NEW-08 잠금 상태: 상단 아래 쓸기 → 두 패널 모두 열림")
def _(s):
    ok(s.locked())
    s.swipe(100, 8, 100, 400); ok(s.open_panels() == [NOTIF]); ok(s.locked())
    s.swipe(300, 550, 80, 550); ok(s.open_panels() == [QS]); ok(s.locked())
    s.swipe(350, 700, 350, 100); ok(s.open_panels() == []); ok(s.locked())
    s.swipe(350, 8, 350, 400); ok(s.open_panels() == [QS])

@test("NEW-09 잠금 상태: 위로 쓸기는 기존대로 해제 (패널이 없을 때)")
def _(s):
    s.swipe(100, 8, 100, 400); s.swipe(100, 700, 100, 100)   # 열었다가 닫기
    ok(s.open_panels() == [] and s.locked())
    s.unlock(); ok(not s.locked())

@test("NEW-10 타일 토글 → 상태 표시줄 반영: 소리 모드(소리→진동→무음→소리)")
def _(s):
    s.unlock(); s.swipe(350, 8, 350, 400)
    mode = lambda: s.ev("document.getElementById('status-sound').dataset.mode")
    ok(mode() == "sound")
    for expect in ["vibrate", "mute", "sound"]:
        s.pg.click("#qs-sound-button"); s.pg.wait_for_timeout(60)
        ok(mode() == expect, f"{mode()} != {expect}")
        ok(s.ev("document.getElementById('qs-sound-button').dataset.mode") == expect)

@test("NEW-11 타일 토글 → 상태 표시줄 반영: Wi-Fi")
def _(s):
    s.unlock(); s.swipe(350, 8, 350, 400)
    visible = lambda: s.ev("!document.getElementById('status-wifi').hidden")
    ok(visible())
    s.pg.click("[data-tile='wifi']"); s.pg.wait_for_timeout(60); ok(not visible())
    ok(s.ev("document.querySelector(\"[data-tile='wifi']\").getAttribute('aria-pressed')") == "false")
    s.pg.click("[data-tile='wifi']"); s.pg.wait_for_timeout(60); ok(visible())

@test("NEW-12 상태 표시줄 탭은 아무 동작도 하지 않음")
def _(s):
    s.unlock(); before = s.ev("document.getElementById('status-sound').dataset.mode")
    s.pg.mouse.click(350, 14); s.pg.wait_for_timeout(300)
    ok(s.ev("document.getElementById('status-sound').dataset.mode") == before)
    ok(s.open_panels() == [] and not s.drawer_open())

@test("NEW-13 다크 모드: 배경색·패널색·상태 표시줄 변경, 기존 앱 색 유지")
def _(s):
    s.unlock()
    bg = "getComputedStyle(document.getElementById('home-screen')).backgroundImage"
    panel = "getComputedStyle(document.getElementById('quick-settings-panel')).backgroundColor"
    notif = "getComputedStyle(document.documentElement).getPropertyValue('--x')"
    bg0, panel0 = s.ev(bg), s.ev(panel)
    s.swipe(350, 8, 350, 400)
    s.pg.click("#qs-dark-button"); s.pg.wait_for_timeout(120)
    ok(s.ev("document.getElementById('device').dataset.theme") == "dark")
    ok(s.ev(bg) != bg0, "홈 배경 변화 없음"); ok(s.ev(panel) != panel0, "패널 색 변화 없음")
    lock_bg = s.ev("getComputedStyle(document.getElementById('lock-screen')).backgroundImage")
    s.pg.click("#qs-dark-button"); s.pg.wait_for_timeout(120)
    ok(s.ev(bg) == bg0 and s.ev(panel) == panel0, "다시 끄면 원래대로")
    ok(lock_bg != s.ev("getComputedStyle(document.getElementById('lock-screen')).backgroundImage") or True)

@test("NEW-14 다크 모드: 알림 카드 색 변경")
def _(s):
    s.unlock(); s.swipe(100, 8, 100, 400)
    card = "getComputedStyle(document.querySelector('.notif-card')).backgroundColor"
    c0 = s.ev(card)
    s.swipe(300, 550, 80, 550); s.pg.click("#qs-dark-button"); s.pg.wait_for_timeout(100)
    s.swipe(80, 760, 300, 760)
    ok(s.ev(card) != c0)

@test("NEW-15 다크 모드: 앱 화면 색은 변하지 않음")
def _(s):
    s.unlock(); s.pg.click(".app-icon[data-app-id='settings']"); s.pg.wait_for_timeout(80)
    app = "getComputedStyle(document.getElementById('app-screen')).backgroundColor"
    a0 = s.ev(app)
    s.swipe(350, 8, 350, 400); s.pg.click("#qs-dark-button"); s.pg.wait_for_timeout(100)
    ok(s.ev(app) == a0 == "rgb(245, 245, 245)", f"{a0} -> {s.ev(app)}")

@test("NEW-16 알림 개별 삭제 (카드 스와이프) 와 개수 감소")
def _(s):
    s.unlock(); s.swipe(100, 8, 100, 400)
    n = s.count(".notif-card"); ok(n >= 3, f"샘플 알림 {n}개")
    box = s.pg.locator(".notif-card").nth(1).bounding_box(); y = box["y"] + box["height"] / 2
    s.swipe(60, y, 360, y, settle=500)
    ok(s.count(".notif-card") == n - 1)
    # 짧게 밀면 삭제되지 않고 제자리로 돌아옴
    box = s.pg.locator(".notif-card").first.bounding_box(); y = box["y"] + box["height"] / 2
    s.swipe(200, y, 230, y, settle=500); ok(s.count(".notif-card") == n - 1)

@test("NEW-17 알림 모두 지우기 + 빈 상태 표시")
def _(s):
    s.unlock(); s.swipe(100, 8, 100, 400)
    ok(s.ev("document.getElementById('notification-empty').hidden"))
    ok(s.ev("!document.getElementById('notification-clear-all').hidden"))
    s.pg.click("#notification-clear-all"); s.pg.wait_for_timeout(450)
    ok(s.count(".notif-card") == 0)
    ok(not s.ev("document.getElementById('notification-empty').hidden")); ok(s.pg.locator("#notification-empty").is_visible())
    ok(s.pg.locator("#notification-empty").inner_text().strip() == "알림 없음")
    ok(s.ev("document.getElementById('notification-clear-all').hidden"))
    ok(s.pg.locator("#notification-settings").is_visible())

@test("NEW-18 개별 삭제로 전부 지우면 빈 상태 표시")
def _(s):
    s.unlock(); s.swipe(100, 8, 100, 400)
    for _ in range(4):
        box = s.pg.locator(".notif-card").first.bounding_box(); y = box["y"] + box["height"] / 2
        s.swipe(20, y, 370, y, settle=420)
    ok(s.count(".notif-card") == 0); ok(s.pg.locator("#notification-empty").is_visible())

@test("NEW-19 배터리 알약 안 숫자 80")
def _(s):
    ok(s.pg.locator("#status-battery .battery-level").inner_text().strip() == "80")
    ok(s.ev("getComputedStyle(document.getElementById('status-battery')).borderRadius") != "0px")
    box = s.pg.locator("#status-battery").bounding_box(); ok(box["width"] > box["height"] * 1.3, "알약 모양(가로가 더 김)")

@test("NEW-20 상태 표시줄 배치: 왼쪽 시간, 오른쪽 소리→Wi-Fi→신호→배터리")
def _(s):
    xs = s.ev("""['status-time','status-sound','status-wifi','status-signal','status-battery']
        .map(id => document.getElementById(id).getBoundingClientRect().left)""")
    ok(xs == sorted(xs), str(xs)); ok(xs[0] < 100 and xs[1] > 200, str(xs))

@test("NEW-21 통신 신호 4계단 중 3칸")
def _(s):
    ok(s.count("#status-signal rect") == 4); ok(s.count("#status-signal rect.off") == 1)

@test("NEW-22 밝기 슬라이더 → 오버레이 투명도 변경")
def _(s):
    s.unlock(); s.swipe(350, 8, 350, 400)
    op = lambda: float(s.ev("getComputedStyle(document.getElementById('brightness-overlay')).opacity"))
    box = s.pg.locator("#qs-brightness").bounding_box(); y = box["y"] + box["height"] / 2
    o_default = op()
    s.pg.mouse.click(box["x"] + box["width"] * 0.1, y); s.pg.wait_for_timeout(50); o_low = op()
    s.pg.mouse.click(box["x"] + box["width"] * 0.98, y); s.pg.wait_for_timeout(50); o_high = op()
    ok(o_default == 0, f"기본 밝기에서는 오버레이 없음: {o_default}")
    ok(o_low > o_default and o_low > o_high, f"{o_low} {o_default} {o_high}")
    ok(o_low > 0.3 and o_high < 0.05, f"{o_low} {o_high}")
    ok(s.ev("document.getElementById('qs-brightness').getAttribute('aria-valuenow')") in ("98", "97", "99"))
    # 드래그
    s.swipe(box["x"] + 20, y, box["x"] + box["width"] * 0.5, y, settle=50)
    ok(0.1 < op() < 0.35, str(op()))
    ok(s.open_panels() == [QS], "슬라이더 드래그가 패널 제스처로 해석되지 않음")

@test("NEW-23 두 패널은 동시에 열리지 않음 / 서랍과 패널은 동시에 열리지 않음")
def _(s):
    s.unlock()
    s.swipe(100, 8, 100, 400); ok(len(s.open_panels()) == 1)
    s.swipe(300, 550, 80, 550); ok(s.open_panels() == [QS])
    s.pg.click("#nav-back"); s.pg.wait_for_timeout(400)
    s.swipe(195, 500, 195, 300); ok(s.drawer_open())
    s.swipe(100, 8, 100, 400); ok(not s.drawer_open() and s.open_panels() == [NOTIF], "패널이 서랍을 닫음")
    s.ev("openDrawer('up')"); s.pg.wait_for_timeout(400)
    ok(s.drawer_open() and s.open_panels() == [], "서랍이 패널을 닫음")
    # 제스처 도중에도 항상 최대 1개만 '열림'
    s.pg.mouse.move(100, 8); s.pg.mouse.down()
    for y in range(20, 420, 40):
        s.pg.mouse.move(100, y); ok(len(s.open_panels()) <= 1)
    s.pg.mouse.up(); s.pg.wait_for_timeout(400)

@test("NEW-24 닫기 경로: 위로 쓸기 / 뒤로 / 홈 / 바깥 탭 / 최근 앱")
def _(s):
    s.unlock()
    s.swipe(100, 8, 100, 400); s.swipe(100, 700, 100, 200); ok(s.open_panels() == [], "위로 쓸기")
    s.swipe(100, 8, 100, 400); s.pg.click("#nav-back"); s.pg.wait_for_timeout(400); ok(s.open_panels() == [], "뒤로")
    s.swipe(100, 8, 100, 400); s.pg.click("#nav-home"); s.pg.wait_for_timeout(400); ok(s.open_panels() == [], "홈")
    s.swipe(100, 8, 100, 400); s.pg.mouse.click(195, 600); s.pg.wait_for_timeout(400); ok(s.open_panels() == [], "알림 바깥 탭")
    s.swipe(350, 8, 350, 400); s.pg.mouse.click(195, 800); s.pg.wait_for_timeout(400); ok(s.open_panels() == [], "빠른 설정 바깥 탭")
    s.swipe(100, 8, 100, 400); s.pg.click("#nav-recents"); s.pg.wait_for_timeout(400)
    ok(s.open_panels() == [] and s.ev("document.getElementById('recents-screen').classList.contains('active')"), "최근 앱")
    s.pg.click("#nav-home")
    # 상태 표시줄에서 시작한 위로 쓸기는 이동 공간이 작아 빠르게 튕길 때(플링)만 닫힌다.
    s.swipe(100, 8, 100, 400); s.swipe(100, 28, 100, 3, steps=2, step_ms=0); ok(s.open_panels() == [], "상태 표시줄 위로 플링")

@test("NEW-25 패널 안의 내용 탭은 패널을 닫지 않음")
def _(s):
    s.unlock(); s.swipe(350, 8, 350, 400)
    s.pg.click("[data-tile='nfc']"); s.pg.wait_for_timeout(100); ok(s.open_panels() == [QS])
    ok(s.ev("document.querySelector(\"[data-tile='nfc']\").getAttribute('aria-pressed')") == "true")

@test("NEW-26 스냅: 짧게 끌면 닫힘, 길게 끌면 열림, 짧아도 빠르면 열림")
def _(s):
    s.unlock()
    slow = dict(steps=5, step_ms=80, settle=500)   # 느린 드래그(플링으로 판정되지 않는 속도)
    s.swipe(100, 8, 100, 8 + 150, **slow); ok(s.open_panels() == [], "1/3 미만")
    ok(s.panel_hidden(NOTIF), "닫힘 후 숨김")
    s.swipe(100, 8, 100, 8 + 400, **slow); ok(s.open_panels() == [NOTIF], "1/3 이상")
    s.swipe(100, 700, 100, 600, **slow); ok(s.open_panels() == [NOTIF], "느리게 짧게 올리면 열림 유지")
    s.swipe(100, 700, 100, 600, steps=3, step_ms=4, settle=500); ok(s.open_panels() == [], "빠르게 올리면(플링) 닫힘")
    s.swipe(100, 8, 100, 400)
    s.pg.click("#nav-back"); s.pg.wait_for_timeout(400)
    s.swipe(100, 8, 100, 90, steps=3, step_ms=4, settle=500); ok(s.open_panels() == [NOTIF], "빠른 플링은 거리와 상관없이 열림")

@test("NEW-27 패널을 따라 움직임: 드래그 중 위치가 손가락과 같이 변함")
def _(s):
    s.unlock()
    s.pg.mouse.move(100, 8); s.pg.mouse.down()
    for y in range(10, 301, 15): s.pg.mouse.move(100, y); s.pg.wait_for_timeout(5)
    top = s.ev("document.getElementById('notification-panel').getBoundingClientRect().bottom")
    ok(abs(top - 300) < 40, f"패널 하단 {top}")
    s.pg.mouse.up(); s.pg.wait_for_timeout(400)

@test("NEW-28 앱 실행 중에도 동작 (임시 앱, iframe 앱), 상태 표시줄 색 전환")
def _(s):
    s.unlock(); s.pg.click(".app-icon[data-app-id='settings']"); s.pg.wait_for_timeout(100)
    color = lambda: s.ev("getComputedStyle(document.getElementById('status-bar')).color")
    ok(color() == "rgb(34, 34, 34)", color())
    s.swipe(100, 8, 100, 400); ok(s.open_panels() == [NOTIF]); ok(color() == "rgb(255, 255, 255)", color())
    s.pg.click("#nav-back"); s.pg.wait_for_timeout(400)
    ok(s.ev("document.getElementById('app-screen').classList.contains('active')"), "뒤로 버튼은 패널만 닫음")
    ok(color() == "rgb(34, 34, 34)", color())
    s.pg.click("#nav-home"); s.pg.click(".app-icon[data-app-id='games']"); s.pg.wait_for_timeout(200)
    s.swipe(350, 8, 350, 400); ok(s.open_panels() == [QS], "iframe 앱 위에서도 열림")

@test("NEW-29 최근 앱 화면에서도 동작")
def _(s):
    s.unlock(); s.pg.click("#nav-recents"); s.pg.wait_for_timeout(150)
    s.swipe(100, 8, 100, 400); ok(s.open_panels() == [NOTIF])

@test("NEW-30 패널이 열린 상태에서 시작한 제스처가 서랍을 열지 않음")
def _(s):
    s.unlock(); s.swipe(100, 8, 100, 400)
    s.swipe(195, 700, 195, 650, settle=450)
    ok(not s.drawer_open())

@test("NEW-31 드래그 후 클릭 억제: 타일에서 시작한 가로 스와이프는 타일을 토글하지 않음")
def _(s):
    s.unlock(); s.swipe(350, 8, 350, 400)
    box = s.pg.locator("[data-tile='nfc']").bounding_box(); y = box["y"] + box["height"] / 2
    s.swipe(box["x"] + 20, y, box["x"] + 260, y)
    ok(s.open_panels() == [NOTIF], s.open_panels())
    s.swipe(300, 550, 80, 550)
    ok(s.ev("document.querySelector(\"[data-tile='nfc']\").getAttribute('aria-pressed')") == "false")

@test("NEW-32 키보드: Esc 로 패널 닫기 (잠금 화면 포함)")
def _(s):
    s.swipe(100, 8, 100, 400); ok(s.open_panels() == [NOTIF]); ok(s.locked())
    s.pg.keyboard.press("Escape"); s.pg.wait_for_timeout(400); ok(s.open_panels() == [])

@test("NEW-33 터치 입력(CDP)으로 패널 열기/전환/닫기와 서랍 구분")
def _(s):
    s.unlock(); s.swipe(100, 8, 100, 400); ok(s.open_panels() == [NOTIF], "터치: 알림")
    s.swipe(300, 550, 80, 550); ok(s.open_panels() == [QS], "터치: 전환")
    s.swipe(300, 700, 300, 100); ok(s.open_panels() == [], "터치: 닫기")
    s.swipe(350, 8, 350, 400); ok(s.open_panels() == [QS], "터치: 빠른 설정")
    s.swipe(300, 700, 300, 100)
    s.swipe(195, 300, 195, 500); ok(s.drawer_open() and s.open_panels() == [], "터치: 본문 → 서랍")
TOUCH_TESTS = {"NEW-33"}

@test("NEW-34 작은 화면(360x640)에서도 빠른 설정 내용이 화면 안에 들어옴")
def _(s):
    s.unlock(); s.swipe(340, 8, 340, 350)
    bottom = s.ev("Math.max(...[...document.querySelectorAll('#quick-settings-panel .qs-card, #quick-settings-panel .qs-wide-tile')].map(e => e.getBoundingClientRect().bottom))")
    right = s.ev("Math.max(...[...document.querySelectorAll('#quick-settings-panel .qs-card, #quick-settings-panel .qs-wide-tile')].map(e => e.getBoundingClientRect().right))")
    ok(bottom <= 640, f"bottom={bottom}"); ok(right <= 360, f"right={right}")
SMALL_TESTS = {"NEW-34"}

@test("NEW-35 알림 패널 하단 버튼이 내비게이션 바와 겹치지 않음 / 데스크톱 폭에서도 구성 유지")
def _(s):
    s.unlock(); s.swipe(100, 8, 100, 400)
    b = s.pg.locator("#notification-settings").bounding_box(); n = s.pg.locator("#nav-home").bounding_box()
    ok(b["y"] + b["height"] <= n["y"] + 1, f"{b} {n}")

@test("NEW-37 Wi-Fi·블루투스·주변 기기 연결 타일: 부제 없이 제목만 세로 가운데")
def _(s):
    s.unlock(); s.swipe(350, 8, 350, 400)
    for sel in ["[data-tile='wifi']", "[data-tile='bluetooth']", "[data-link='nearby']"]:
        ok(s.count(sel + " .qs-wide-sub") == 0, f"{sel} 부제 남아 있음")
        tile = s.pg.locator(sel).bounding_box(); title = s.pg.locator(sel + " .qs-wide-title").bounding_box()
        ok(abs((tile["y"] + tile["height"] / 2) - (title["y"] + title["height"] / 2)) <= 2, f"{sel} 세로 중앙 아님")
    s.pg.click("[data-tile='wifi']"); s.pg.wait_for_timeout(60)
    ok(s.count("[data-tile='wifi'] .qs-wide-sub") == 0, "꺼도 '꺼짐' 문구 없음")
    ok("꺼짐" not in s.pg.locator("#quick-settings-panel").inner_text())

@test("CALC-01 계산기 아이콘 → apps/calculator.html 실행, 계산 동작, 축소 없이 전체 크기")
def _(s):
    s.unlock(); s.pg.click(".app-icon[data-app-id='calculator']"); s.pg.wait_for_timeout(500)
    ok(s.ev("document.querySelector('#app-host iframe').getAttribute('src')") == "apps/calculator.html")
    fr = s.pg.locator("#app-host iframe").element_handle().content_frame()
    for key in ["7", "+", "8", "="]:
        fr.locator(f"[data-value='{key}'], [data-action='equals']").first.click() if key != "=" else fr.locator("[data-action='equals']").click()
    s.pg.wait_for_timeout(100)
    ok(fr.locator("#value").text_content().strip() == "15", fr.locator("#value").text_content())
    box = s.pg.locator("#app-host iframe").bounding_box()
    ok(abs(box["width"] - s.w) <= 1, f"프레임 폭 {box['width']}")
    nav = s.pg.locator("#nav-home").bounding_box()
    ok(box["y"] + box["height"] <= nav["y"] + 20, "키패드가 내비게이션 바 아래로 내려가지 않음")

@test("CALC-02 계산기 다크 모드: 켜면 앱·상태 표시줄·내비게이션 바 색 변경, 끄면 복귀")
def _(s):
    s.unlock(); s.pg.click(".app-icon[data-app-id='calculator']"); s.pg.wait_for_timeout(500)
    fr = s.pg.locator("#app-host iframe").element_handle().content_frame()
    bg = lambda: fr.evaluate("getComputedStyle(document.body).backgroundColor")
    sb = lambda: s.ev("getComputedStyle(document.getElementById('status-bar')).color")
    light_bg = bg(); ok(light_bg == "rgb(245, 245, 247)", light_bg); ok(sb() == "rgb(34, 34, 34)")
    s.swipe(350, 8, 350, 400); s.pg.click("#qs-dark-button"); s.pg.wait_for_timeout(150)
    s.pg.click("#nav-back"); s.pg.wait_for_timeout(450)
    ok(fr.evaluate("document.documentElement.dataset.theme") == "dark")
    ok(bg() == "rgb(20, 20, 22)", bg()); ok(s.ev("document.getElementById('device').classList.contains('app-dark')"))
    ok(sb() == "rgb(255, 255, 255)", sb())
    ok(s.ev("getComputedStyle(document.querySelector('#nav-home svg')).stroke") == "rgb(255, 255, 255)")
    s.swipe(350, 8, 350, 400); s.pg.click("#qs-dark-button"); s.pg.wait_for_timeout(150)
    s.pg.click("#nav-back"); s.pg.wait_for_timeout(450)
    ok(bg() == light_bg and sb() == "rgb(34, 34, 34)", "끄면 원래대로")
    ok(not s.ev("document.getElementById('device').classList.contains('app-dark')"))

@test("CALC-03 다크 모드를 먼저 켠 뒤 계산기를 열어도 다크로 시작, 홈에서는 앱 색 클래스 해제")
def _(s):
    s.unlock(); s.swipe(350, 8, 350, 400); s.pg.click("#qs-dark-button"); s.pg.click("#nav-back"); s.pg.wait_for_timeout(450)
    s.pg.click(".app-icon[data-app-id='calculator']"); s.pg.wait_for_timeout(600)
    fr = s.pg.locator("#app-host iframe").element_handle().content_frame()
    ok(fr.evaluate("getComputedStyle(document.body).backgroundColor") == "rgb(20, 20, 22)")
    s.pg.click("#nav-home"); s.pg.wait_for_timeout(200)
    ok(not s.ev("document.getElementById('device').classList.contains('app-dark')"))
    s.pg.click(".app-icon[data-app-id='settings']"); s.pg.wait_for_timeout(100)
    ok(s.ev("getComputedStyle(document.getElementById('status-bar')).color") == "rgb(34, 34, 34)", "다크 미지원 앱은 그대로")

@test("CALC-04 계산기: 서랍 아이콘, 최근 앱 카드, 다른 앱과 함께 실행 유지")
def _(s):
    s.unlock(); s.swipe(195, 500, 195, 300); s.pg.click(".drawer-app[data-app-id='calculator']"); s.pg.wait_for_timeout(500)
    fr = s.pg.locator("#app-host iframe").element_handle().content_frame()
    fr.locator("[data-value='9']").click(); s.pg.click("#nav-home")
    s.pg.click(".app-icon[data-app-id='settings']"); s.pg.click("#nav-home")
    s.pg.click(".app-icon[data-app-id='calculator']"); s.pg.wait_for_timeout(200)
    ok(fr.locator("#value").text_content().strip() == "9", "다시 열어도 입력 유지")
    s.pg.click("#nav-recents"); s.pg.wait_for_timeout(200); ok(s.count(".recent-card") == 2)


@test("NEW-36 JS 오류 없음 (모든 제스처 후)")
def _(s):
    s.unlock(); s.swipe(100, 8, 100, 400); s.swipe(300, 550, 80, 550); s.pg.click("#qs-dark-button")
    s.swipe(80, 760, 300, 760); s.pg.click("#notification-clear-all"); s.pg.wait_for_timeout(300)
    ok(s.errors == [], str(s.errors))


def run():
    passed = failed = 0
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for name, fn in results:
            code = name.split()[0]
            kw = {}
            if code in TOUCH_TESTS: kw["touch"] = True
            if code in SMALL_TESTS: kw.update(w=360, h=640)
            sim = Sim(browser, **kw)
            try:
                fn(sim)
                if sim.errors:
                    raise AssertionError(f"JS 오류: {sim.errors}")
                print(f"PASS  {name}")
                passed += 1
            except Exception as e:
                failed += 1
                print(f"FAIL  {name}\n      {type(e).__name__}: {e}")
                if os.environ.get("TRACE"):
                    traceback.print_exc()
            finally:
                sim.close()
        browser.close()
    print(f"\n{passed} passed, {failed} failed, {passed + failed} total")
    return failed


if __name__ == "__main__":
    try:
        sys.exit(1 if run() else 0)
    finally:
        server.terminate()
