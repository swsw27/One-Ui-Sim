// v0.6.0 패널 공통 제스처 모듈
// 알림 패널과 빠른 설정 패널이 공유하는 것은 "제스처 추적 · 스냅 · 닫기 경로"뿐이다.
// 패널의 헤더와 본문 내용은 각 모듈(notification-panel.js, quick-settings.js)이 따로 가진다.
//
// 임계값은 모두 상수다. 실기기에서 감각을 보며 이 값만 조정하면 된다.

const PANEL_STATUS_ZONE_HEIGHT = 32;          // 상태 표시줄 영역 높이(px). 여기서 시작한 아래 쓸기가 패널을 연다.
const PANEL_NOTIFICATION_ZONE_RATIO = 0.75;   // 가로 왼쪽 75% → 알림 패널, 나머지 25% → 빠른 설정 패널 (임시 값)
const PANEL_OPEN_DISTANCE_RATIO = 1 / 3;      // 화면 높이의 이만큼 이상 내리면 열림으로 스냅
const PANEL_CLOSE_DISTANCE_RATIO = 1 / 3;     // 화면 높이의 이만큼 이상 올리면 닫힘으로 스냅
const PANEL_SWITCH_DISTANCE_RATIO = 0.25;     // 화면 폭의 이만큼 이상 옆으로 밀면 다른 패널로 전환
const PANEL_FLING_VELOCITY = 0.6;             // px/ms. 이 속도 이상으로 튕기면 거리와 상관없이 그 방향으로 스냅
const PANEL_AXIS_LOCK_DISTANCE = 8;           // px. 이 거리 이상 움직이면 가로/세로 방향을 확정
const PANEL_SNAP_MS = 300;                    // 스냅 애니메이션 시간(ms)
const PANEL_VELOCITY_WINDOW_MS = 100;         // 속도 계산에 쓰는 최근 구간(ms)

window.PanelGesture = (() => {
    const zone = document.getElementById("status-gesture-zone");
    const panels = new Map();       // id → { id, el, x, y, timer, onOpen, onClose }
    let openId = null;              // 열림으로 확정된 패널 (한 번에 하나만)
    let drag = null;                // 진행 중인 제스처
    let suppressClick = false;

    // ---------- 공통 유틸 ----------
    const size = () => ({ w: device.clientWidth, h: device.clientHeight });
    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

    function register(id, options) {
        const panel = { id, el: options.el, x: 0, y: 0, timer: 0, onOpen: options.onOpen, onClose: options.onClose };
        panels.set(id, panel);
        panel.el.addEventListener("pointerdown", event => onPointerDown(event, panel));
        panel.el.addEventListener("click", event => onPanelClick(event, panel), true);
        return panel;
    }

    function place(panel, x, y, animate) {
        panel.x = x;
        panel.y = y;
        panel.el.classList.toggle("snapping", Boolean(animate));
        panel.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }

    // 위치를 즉시 확정한 뒤에 애니메이션을 시작할 수 있도록 강제로 레이아웃을 갱신한다.
    function placeInstant(panel, x, y) {
        place(panel, x, y, false);
        void panel.el.offsetHeight;
    }

    function show(panel) {
        clearTimeout(panel.timer);
        panel.el.classList.add("is-visible");
        panel.el.setAttribute("aria-hidden", "false");
    }

    function hide(panel) {
        clearTimeout(panel.timer);
        panel.el.classList.remove("is-visible", "open", "snapping");
        panel.el.setAttribute("aria-hidden", "true");
        syncDeviceState();
    }

    function hideLater(panel) {
        clearTimeout(panel.timer);
        panel.timer = setTimeout(() => {
            if (openId !== panel.id) {
                hide(panel);
                maybeResumeDrawer();
            }
        }, PANEL_SNAP_MS + 30);
    }

    // 모든 패널이 내려간 뒤에만 서랍을 되돌린다(열리는 도중에는 돌리지 않는다).
    function maybeResumeDrawer() {
        if (drag || openId || [...panels.values()].some(panel => panel.el.classList.contains("is-visible"))) return;
        if (typeof resumeDrawerAfterPanel === "function") resumeDrawerAfterPanel();
    }

    function syncDeviceState() {
        const anyVisible = [...panels.values()].some(panel => panel.el.classList.contains("is-visible"));
        device.classList.toggle("panel-open", anyVisible);
        if (openId) device.dataset.panel = openId;
        else delete device.dataset.panel;
    }

    // ---------- 열기 / 닫기 / 전환 ----------
    function markOpen(panel) {
        openId = panel.id;
        panels.forEach(other => other.el.classList.toggle("open", other === panel));
        syncDeviceState();
        if (panel.onOpen) panel.onOpen();
    }

    function commitOpen(panel) {
        // 서랍과 패널은 동시에 열리지 않는다.
        suspendDrawerForPanel();
        panels.forEach(other => { if (other !== panel && other.id !== openId) hide(other); });
        show(panel);
        place(panel, 0, 0, true);
        markOpen(panel);
    }

    function commitClose(panel, animate) {
        if (openId === panel.id) openId = null;
        panel.el.classList.remove("open");
        const { h } = size();
        if (animate) {
            place(panel, 0, -h, true);
            hideLater(panel);
        } else {
            placeInstant(panel, 0, -h);
            hide(panel);
            maybeResumeDrawer();
        }
        syncDeviceState();
        if (panel.onClose) panel.onClose();
    }

    // 프로그램에서 직접 여는 경로(테스트·키보드 등). 손가락 제스처와 같은 스냅 동작을 쓴다.
    function open(id) {
        const panel = panels.get(id);
        if (!panel) return;
        cancelDrag();
        if (openId === id) return;
        if (openId) { switchTo(id, false); return; }
        suspendDrawerForPanel();
        show(panel);
        placeInstant(panel, 0, -size().h);
        commitOpen(panel);
        syncDeviceState();
    }

    function close(animate = true) {
        cancelDrag();
        if (openId) commitClose(panels.get(openId), animate);
        panels.forEach(panel => {
            if (panel.id !== openId && panel.el.classList.contains("is-visible") && !animate) hide(panel);
        });
    }

    function closeAll(animate = true) { close(animate); }

    // 열린 상태에서 다른 패널로 전환 (알림 ↔ 빠른 설정). 현재 x 위치에서 이어서 움직인다.
    function switchTo(id, animate = true) {
        const next = panels.get(id);
        const current = panels.get(openId);
        if (!next || !current || next === current) return;
        const { w } = size();
        const toLeft = current.id === "notification";    // 알림 → 빠른 설정이면 현재 패널은 왼쪽으로 빠진다.
        show(next);
        placeInstant(next, toLeft ? w : -w, 0);
        place(current, toLeft ? -w : w, 0, animate);
        place(next, 0, 0, animate);
        const previous = current;
        previous.el.classList.remove("open");
        markOpen(next);
        clearTimeout(previous.timer);
        previous.timer = setTimeout(() => { if (openId !== previous.id) hide(previous); }, animate ? PANEL_SNAP_MS + 30 : 0);
    }

    function otherPanel(panel) {
        return [...panels.values()].find(item => item !== panel);
    }

    // ---------- 제스처 ----------
    function isStatusZone(event) {
        return event.clientY - device.getBoundingClientRect().top <= PANEL_STATUS_ZONE_HEIGHT;
    }

    function entryPanelFor(event) {
        const rect = device.getBoundingClientRect();
        const ratio = (event.clientX - rect.left) / rect.width;
        return panels.get(ratio < PANEL_NOTIFICATION_ZONE_RATIO ? "notification" : "quick");
    }

    function onPointerDown(event, panel) {
        if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
        const fromZone = !panel;
        if (!fromZone) {
            if (openId !== panel.id) return;
            // 슬라이더처럼 스스로 드래그를 처리하는 요소에서 시작한 제스처는 건드리지 않는다.
            if (event.target.closest("[data-gesture-lock]")) return;
        }
        cancelDrag();
        drag = {
            id: event.pointerId,
            x0: event.clientX,
            y0: event.clientY,
            samples: [{ t: performance.now(), x: event.clientX, y: event.clientY }],
            mode: null,                                                  // open | close | switch | ignore
            fromZone,
            panel: fromZone ? (openId ? panels.get(openId) : entryPanelFor(event)) : panel,
            opening: fromZone && !openId,
            inHeader: !fromZone && Boolean(event.target.closest("[data-panel-header]")),
            onCard: !fromZone && Boolean(event.target.closest("[data-swipe-dismiss]"))
        };
        // 상태 표시줄 영역에서 시작한 드래그는 포인터를 붙잡아 둔다.
        // (마우스 드래그 중 포인터가 iframe 앱 위로 내려가도 이동·해제 이벤트가 계속 이 문서로 온다.)
        if (fromZone) {
            try { zone.setPointerCapture(event.pointerId); } catch (error) { /* 포인터 캡처 미지원 환경 */ }
        }
        window.addEventListener("pointermove", onPointerMove);
        window.addEventListener("pointerup", onPointerUp);
        window.addEventListener("pointercancel", onPointerCancel);
    }

    function lockMode(dx, dy) {
        const vertical = Math.abs(dy) >= Math.abs(dx);
        if (drag.opening) return vertical && dy > 0 ? "open" : "ignore";
        if (vertical) return dy < 0 ? "close" : "ignore";
        // 가로: 헤더나 상태 표시줄 영역에서 시작했다면 전환하지 않는다.
        // 알림 카드에서 시작한 오른쪽(>>) 스와이프는 카드 삭제이므로 전환하지 않는다(왼쪽은 삭제가 아니므로 전환 가능).
        if (drag.inHeader || drag.fromZone || (drag.onCard && dx > 0)) return "ignore";
        // 알림 패널은 왼쪽으로만, 빠른 설정 패널은 오른쪽으로만 전환된다.
        if (drag.panel.id === "notification") return dx < 0 ? "switch" : "ignore";
        return dx > 0 ? "switch" : "ignore";
    }

    function onPointerMove(event) {
        if (!drag || event.pointerId !== drag.id) return;
        const dx = event.clientX - drag.x0;
        const dy = event.clientY - drag.y0;
        drag.samples.push({ t: performance.now(), x: event.clientX, y: event.clientY });

        if (!drag.mode) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) < PANEL_AXIS_LOCK_DISTANCE) return;
            drag.mode = lockMode(dx, dy);
            // 움직임이 있었다면 방향과 상관없이 끝에 오는 클릭("바깥 탭 → 닫기" 포함)은 무시한다.
            drag.moved = true;
            suppressClick = true;
            if (drag.mode === "ignore") return;
            if (drag.mode === "open") beginOpen(drag.panel);
            if (drag.mode === "switch") beginSwitch(drag.panel);
        }

        const { w, h } = size();
        const panel = drag.panel;
        if (drag.mode === "open") {
            place(panel, 0, -h + clamp(dy, 0, h), false);
        } else if (drag.mode === "close") {
            place(panel, 0, clamp(dy, -h, 0), false);
        } else if (drag.mode === "switch") {
            const toLeft = panel.id === "notification";
            const x = toLeft ? clamp(dx, -w, 0) : clamp(dx, 0, w);
            place(panel, x, 0, false);
            place(otherPanel(panel), toLeft ? x + w : x - w, 0, false);
        }
    }

    function beginOpen(panel) {
        suspendDrawerForPanel();                       // 서랍이 열려 있었다면 닫는다.
        panels.forEach(other => { if (other !== panel) hide(other); });
        show(panel);
        placeInstant(panel, 0, -size().h);
        syncDeviceState();
    }

    function beginSwitch(panel) {
        const other = otherPanel(panel);
        const { w } = size();
        show(other);
        placeInstant(other, panel.id === "notification" ? w : -w, 0);
        syncDeviceState();
    }

    // 최근 PANEL_VELOCITY_WINDOW_MS 동안의 이동 속도 (px/ms, 방향 포함)
    function velocity(axis) {
        const samples = drag.samples;
        const last = samples[samples.length - 1];
        let first = last;
        for (let i = samples.length - 1; i >= 0; i--) {
            if (last.t - samples[i].t > PANEL_VELOCITY_WINDOW_MS) break;
            first = samples[i];
        }
        const dt = last.t - first.t;
        return dt < 1 ? 0 : (last[axis] - first[axis]) / dt;
    }

    function onPointerUp(event) {
        if (!drag || event.pointerId !== drag.id) return;
        const finished = drag;
        const vx = velocity("x");
        const vy = velocity("y");
        endListeners();
        drag = null;
        if (finished.moved) setTimeout(() => { suppressClick = false; }, 0);
        else suppressClick = false;
        settle(finished, vx, vy);
    }

    function onPointerCancel(event) {
        if (!drag || event.pointerId !== drag.id) return;
        const finished = drag;
        endListeners();
        drag = null;
        suppressClick = false;
        settle(finished, 0, 0);
    }

    function endListeners() {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerCancel);
    }

    function cancelDrag() {
        if (!drag) return;
        const finished = drag;
        endListeners();
        drag = null;
        suppressClick = false;
        if (finished.mode === "open" || finished.mode === "close" || finished.mode === "switch") settle(finished, 0, 0);
    }

    function settle(finished, vx, vy) {
        const { w, h } = size();
        const panel = finished.panel;
        if (finished.mode === "open") {
            const progress = (panel.y + h) / h;
            const opens = vy < -PANEL_FLING_VELOCITY ? false : (progress >= PANEL_OPEN_DISTANCE_RATIO || vy > PANEL_FLING_VELOCITY);
            if (opens) commitOpen(panel);
            else { place(panel, 0, -h, true); hideLater(panel); syncDeviceState(); }
        } else if (finished.mode === "close") {
            const progress = -panel.y / h;
            const closes = vy > PANEL_FLING_VELOCITY ? false : (progress >= PANEL_CLOSE_DISTANCE_RATIO || vy < -PANEL_FLING_VELOCITY);
            if (closes) commitClose(panel, true);
            else place(panel, 0, 0, true);
        } else if (finished.mode === "switch") {
            const other = otherPanel(panel);
            const toLeft = panel.id === "notification";
            const travelled = Math.abs(panel.x) / w;
            const flingToward = toLeft ? vx < -PANEL_FLING_VELOCITY : vx > PANEL_FLING_VELOCITY;
            const flingBack = toLeft ? vx > PANEL_FLING_VELOCITY : vx < -PANEL_FLING_VELOCITY;
            const switches = flingBack ? false : (travelled >= PANEL_SWITCH_DISTANCE_RATIO || flingToward);
            if (switches) {
                place(panel, toLeft ? -w : w, 0, true);
                place(other, 0, 0, true);
                panel.el.classList.remove("open");
                markOpen(other);
                clearTimeout(panel.timer);
                panel.timer = setTimeout(() => { if (openId !== panel.id) hide(panel); }, PANEL_SNAP_MS + 30);
            } else {
                place(panel, 0, 0, true);
                place(other, toLeft ? w : -w, 0, true);
                clearTimeout(other.timer);
                other.timer = setTimeout(() => { if (openId !== other.id) hide(other); }, PANEL_SNAP_MS + 30);
            }
        }
    }

    // 패널 바깥(내용이 없는 빈 영역)을 탭하면 닫는다. 드래그 직후의 클릭은 무시한다.
    function onPanelClick(event, panel) {
        if (suppressClick) {
            event.stopPropagation();
            event.preventDefault();
            return;
        }
        if (openId !== panel.id) return;
        if (event.target === panel.el || event.target.classList.contains("panel-inner")) close(true);
    }

    // 상태 표시줄 영역: 패널이 닫혀 있으면 열기, 열려 있으면 위로 쓸어 닫기
    zone.addEventListener("pointerdown", event => onPointerDown(event, null));

    window.addEventListener("resize", () => {
        const current = panels.get(openId);
        if (current) placeInstant(current, 0, 0);
    });

    return { register, open, close, closeAll, switchTo, isStatusZone,
             isOpen: () => openId !== null, getOpenId: () => openId };
})();
