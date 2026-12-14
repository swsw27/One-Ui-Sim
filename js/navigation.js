const device = document.getElementById("device");
const lockScreen = document.getElementById("lock-screen");
const homeScreen = document.getElementById("home-screen");
const drawer = document.getElementById("app-drawer");
const lockContent = lockScreen.querySelector(".lock-content");
const UNLOCK_DISTANCE = 100;
const UNLOCK_ANIMATION_MS = 320;      // v0.9.0: 시계가 흐려지며 밀려 올라가는 시간
const UNLOCK_EXTRA_RISE = 120;        // 손을 뗀 뒤 시계가 더 올라가는 거리(px)
const LOCK_DRAG_FADE = 0.85;          // 드래그 중 시계가 흐려지는 정도(해제 거리에서 1 - 0.85 만큼 남음)
const DRAWER_SWIPE_DISTANCE = 70;

function isLocked() {
    // 해제 애니메이션이 진행되는 동안에는 이미 잠금이 풀린 것으로 본다(내비게이션 바, 패널 제스처가 바로 동작).
    return lockScreen.classList.contains("active") && !lockScreen.classList.contains("unlocking");
}

// v0.9.0: 갤럭시처럼 시계가 흐려지면서 위로 밀려 나가고, 그 뒤로 홈 화면이 드러난다.
function unlockDevice() {
    if (!isLocked()) return;
    const currentOffset = parseFloat((/translate\([^,]+,\s*(-?[\d.]+)px\)/.exec(lockContent.style.transform) || [])[1]) || 0;
    homeScreen.classList.add("active");
    device.classList.remove("locked");
    lockContent.style.transition = `transform ${UNLOCK_ANIMATION_MS}ms cubic-bezier(0.4, 0, 0.2, 1), opacity ${UNLOCK_ANIMATION_MS}ms ease`;
    lockContent.style.transform = `translate(0px, ${currentOffset - UNLOCK_EXTRA_RISE}px)`;
    lockContent.style.opacity = "0";
    lockScreen.classList.add("unlocking");
    setTimeout(() => {
        lockScreen.classList.remove("active", "unlocking");
        resetLockContent();
        lockContent.style.transition = "none";     // 다음 잠금 때 바로 제자리에 보이도록
    }, UNLOCK_ANIMATION_MS + 30);
}

// 서랍이 스와이프 방향으로 움직이는 거리(px). 위로 쓸면 아래에서 올라오고, 아래로 쓸면 위에서 내려온다. (v0.5.1)
const DRAWER_DRIFT = 40;

function setDrawerOffset(offset, animate) {
    if (!animate) drawer.style.transition = "none";
    drawer.style.setProperty("--drawer-offset", `${offset}px`);
    if (!animate) {
        void drawer.offsetHeight;          // 위치를 즉시 확정한 뒤 transition을 되돌린다.
        drawer.style.transition = "";
    }
}

// direction: "up" | "down" | 생략(버튼 등 순수 페이드)
function openDrawer(direction) {
    cancelDrawerResume();
    // v0.6.0: 서랍과 패널은 동시에 열리지 않는다. 패널이 열려 있으면 먼저 닫는다.
    if (window.PanelGesture) PanelGesture.closeAll(false);
    const from = direction === "up" ? DRAWER_DRIFT : direction === "down" ? -DRAWER_DRIFT : 0;
    setDrawerOffset(from, false);
    drawer.classList.add("open");
}

function closeDrawer(direction) {
    // 위로 쓸어 닫으면 위로 빠지고, 아래로 쓸어 닫으면 아래로 빠진다.
    const to = direction === "up" ? -DRAWER_DRIFT : direction === "down" ? DRAWER_DRIFT : 0;
    setDrawerOffset(to, true);
    drawer.classList.remove("open");
}

function onRecentsButton() {
    if (isLocked()) return;
    if (window.PanelGesture) PanelGesture.close();   // v0.6.0: 패널이 열려 있으면 닫고 최근 앱으로
    showRecents();
}

function onHomeButton() {
    if (isLocked()) return;
    if (window.PanelGesture) PanelGesture.close();   // v0.6.0: 홈 버튼은 패널을 닫고 홈으로 돌아간다.
    returnHome();
}

function onBackButton() {
    // v0.6.0: 열려 있는 패널을 가장 먼저 닫는다 (잠금 화면에서도 닫을 수 있다).
    if (window.PanelGesture && PanelGesture.isOpen()) {
        PanelGesture.close();
        return;
    }
    if (isLocked()) return;
    if (backgroundDialog && !backgroundDialog.hidden) {
        setBackgroundDialog(false);
        return;
    }
    if (drawer.classList.contains("open")) {
        closeDrawer();
        return;
    }
    if (recentsScreen.classList.contains("active")) {
        if (activeAppId) resumeApp(activeAppId, true);   // 최근 앱에서 뒤로 → 보던 앱으로(복귀 대상은 유지)
        else returnHome();
        return;
    }
    if (appScreen.classList.contains("active")) {
        // v0.9.0: 앱 서랍에서 연 앱은 뒤로가기로 앱 서랍으로 돌아온다. (홈 버튼은 항상 홈)
        const backToDrawer = appReturnTarget === "drawer";
        appReturnTarget = "home";
        returnHome();
        if (backToDrawer) openDrawer();
    }
}

document.getElementById("nav-recents").addEventListener("click", onRecentsButton);
document.getElementById("nav-home").addEventListener("click", onHomeButton);
document.getElementById("nav-back").addEventListener("click", onBackButton);

let lockStart = null;

function resetLockContent() {
    lockContent.style.transition = "transform 0.25s ease, opacity 0.25s ease";
    lockContent.style.transform = "";
    lockContent.style.opacity = "";
}

function getLockDelta(event) {
    return {
        dx: event.clientX - lockStart.x,
        dy: event.clientY - lockStart.y
    };
}

function isDownGesture(dy) {
    return dy > 20;
}

// 잠금 화면에서 시작된 포인터 이벤트는 잠금 해제 처리만 하고 전파하지 않는다.
lockScreen.addEventListener("pointerdown", event => {
    if (!isLocked()) return;
    event.stopPropagation();
    lockStart = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    try {
        lockScreen.setPointerCapture(event.pointerId);
    } catch (error) {
        // 포인터 캡처를 지원하지 않는 환경에서도 잠금 제스처 자체는 처리한다.
    }
    lockContent.style.transition = "none";
});

lockScreen.addEventListener("pointermove", event => {
    if (!lockStart || event.pointerId !== lockStart.pointerId) return;
    event.stopPropagation();
    const { dx, dy } = getLockDelta(event);
    if (isDownGesture(dy)) {
        lockContent.style.transform = "";
        lockContent.style.opacity = "";
        return;
    }

    const moveY = Math.min(0, dy);
    const progress = Math.min(1, Math.max(0, -dy) / UNLOCK_DISTANCE);
    lockContent.style.transform = `translate(${dx}px, ${moveY}px)`;
    lockContent.style.opacity = String(1 - progress * LOCK_DRAG_FADE);
});

function endLockDrag(event, allowUnlock) {
    if (!lockStart || event.pointerId !== lockStart.pointerId) return;
    event.stopPropagation();
    const { dy } = getLockDelta(event);
    lockStart = null;

    // 잠금 해제는 위쪽 수직 이동 거리로만 판정한다.
    if (allowUnlock && dy <= -UNLOCK_DISTANCE) unlockDevice();
    else resetLockContent();
}

lockScreen.addEventListener("pointerup", event => endLockDrag(event, true));
lockScreen.addEventListener("pointercancel", event => endLockDrag(event, false));

document.getElementById("app-drawer-button").addEventListener("click", () => openDrawer());

// 클릭 억제: 스와이프로 끝난 제스처가 아이콘 클릭으로 처리되어 앱이 실행되는 것을 막는다.
let suppressNextClick = false;
function suppressClickOnce() {
    suppressNextClick = true;
    setTimeout(() => { suppressNextClick = false; }, 0);
}
[homeScreen, drawer].forEach(element => {
    element.addEventListener("click", event => {
        if (!suppressNextClick) return;
        suppressNextClick = false;
        event.stopPropagation();
        event.preventDefault();
    }, true);
});

// 앱 서랍 열기: 홈 화면에서 위 또는 아래로 스와이프 (v0.5.0)
let homeGestureStart = null;
homeScreen.addEventListener("pointerdown", event => {
    if (!homeScreen.classList.contains("active") || drawer.classList.contains("open")) return;
    if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    // v0.6.0: 상태 표시줄 영역에서 시작한 제스처는 패널용이므로 서랍을 열지 않는다.
    if (window.PanelGesture && (PanelGesture.isOpen() || PanelGesture.isStatusZone(event))) return;
    homeGestureStart = { y: event.clientY, pointerId: event.pointerId };
});

homeScreen.addEventListener("pointerup", event => {
    if (!homeGestureStart || event.pointerId !== homeGestureStart.pointerId) return;
    const dy = event.clientY - homeGestureStart.y;
    const swipeDistance = Math.abs(dy);
    homeGestureStart = null;

    if (
        homeScreen.classList.contains("active") &&
        !drawer.classList.contains("open") &&
        swipeDistance >= DRAWER_SWIPE_DISTANCE
    ) {
        event.preventDefault();
        suppressClickOnce();
        openDrawer(dy < 0 ? "up" : "down");
    }
});

homeScreen.addEventListener("pointercancel", event => {
    if (homeGestureStart && event.pointerId === homeGestureStart.pointerId) {
        homeGestureStart = null;
    }
});

// 앱 서랍 닫기: 서랍 안에서 손가락을 따라 움직이고, 충분히 쓸면 닫힌다. (v1.0.0-beta2)
// - 목록이 스크롤 중이면 목록을 먼저 스크롤한다. 목록 맨 위에서 아래로 쓸 때만 서랍이 따라 내려온다.
// - 손을 떼었을 때 DRAWER_CLOSE_RATIO 이상 움직였거나 빠르게 쓸었으면 닫히고, 아니면 제자리로 돌아간다.
const DRAWER_CLOSE_RATIO = 0.25;      // 서랍 높이의 이 비율 이상 쓸면 닫힘
const DRAWER_FLING_VELOCITY = 0.5;    // px/ms. 이 속도 이상이면 거리와 상관없이 닫힘
const DRAWER_FOLLOW_MIN = 8;          // px. 이 거리 이상 움직여야 따라 움직이기 시작
const DRAWER_FADE_AMOUNT = 0.5;       // 서랍이 화면 끝까지 밀리면 이만큼 흐려짐 (0~1)
const DRAWER_VELOCITY_WINDOW_MS = 100;

const drawerGrid = drawer.querySelector(".drawer-grid");
let drawerGestureStart = null;

// v1.0.0-beta5: 서랍 → 홈 제스처를 부드럽게.
// - 손가락을 따라 서랍이 움직이는 동안 뒤의 홈 화면이 살짝 작은 상태에서 점점 제 크기로 올라온다.
// - 손을 떼면 남은 거리에 맞춰 시간을 정하고, One UI 와 같은 감속 곡선으로 닫히거나 제자리로 돌아간다.
const DRAWER_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const DRAWER_HOME_SCALE_START = 0.97;   // 드래그 시작 시 홈 화면 크기
const DRAWER_HOME_FADE_START = 0.85;    // 드래그 시작 시 홈 화면 밝기

function clearDrawerDragStyles() {
    drawer.style.transition = "";
    drawer.style.transform = "";
    drawer.style.opacity = "";
    homeScreen.style.transition = "";
    homeScreen.style.transform = "";
    homeScreen.style.opacity = "";
}

// 손가락을 따라 바로 움직인다(전환 효과 없이). 홈 화면은 짧은 전환으로 따라가서 떨림 없이 보인다.
function followDrawer(offset) {
    drawer.style.transition = "none";
    drawer.style.transform = `translateY(${offset}px)`;
    const progress = Math.min(Math.abs(offset) / Math.max(drawer.clientHeight, 1), 1);
    drawer.style.opacity = String(1 - progress * DRAWER_FADE_AMOUNT);
    homeScreen.style.transition = "transform 90ms linear, opacity 90ms linear";
    homeScreen.style.transform = `scale(${(DRAWER_HOME_SCALE_START + (1 - DRAWER_HOME_SCALE_START) * progress).toFixed(4)})`;
    homeScreen.style.opacity = String(DRAWER_HOME_FADE_START + (1 - DRAWER_HOME_FADE_START) * progress);
}

// 손을 뗀 뒤: 닫기로 판단하면 쓴 방향으로 빠져나가고, 아니면 제자리로 돌아온다. 홈 화면은 제 크기로 돌아온다.
function finishDrawerDrag(offset, velocity) {
    const height = Math.max(drawer.clientHeight, 1);
    const flung = Math.abs(velocity) >= DRAWER_FLING_VELOCITY && Math.sign(velocity) === Math.sign(offset);
    const closes = offset !== 0 && (Math.abs(offset) >= height * DRAWER_CLOSE_RATIO || flung);
    const target = closes ? (offset < 0 ? -height : height) : 0;
    const distance = Math.abs(target - offset);
    const ms = flung ? 200 : Math.min(380, Math.max(180, 140 + distance * 0.4));

    drawer.style.transition = `transform ${ms}ms ${DRAWER_EASE}, opacity ${ms}ms ease, visibility 0s linear ${ms}ms`;
    drawer.style.transform = `translateY(${target}px)`;
    drawer.style.opacity = closes ? "0" : "1";
    homeScreen.style.transition = `transform ${ms}ms ${DRAWER_EASE}, opacity ${ms}ms ease`;
    homeScreen.style.transform = "scale(1)";
    homeScreen.style.opacity = "1";
    if (closes) drawer.classList.remove("open");
    setTimeout(clearDrawerDragStyles, ms + 20);
}

drawer.addEventListener("pointerdown", event => {
    if (!drawer.classList.contains("open")) return;
    if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    if (event.target.closest("#app-search")) return;   // 검색창 입력은 제스처로 처리하지 않는다.
    drawerGestureStart = {
        y: event.clientY,
        pointerId: event.pointerId,
        scrollTop: drawerGrid.scrollTop,
        scrollable: drawerGrid.scrollHeight > drawerGrid.clientHeight + 1,
        mode: null,                    // scroll | follow
        offset: 0,
        samples: [{ t: performance.now(), y: event.clientY }],
        velocity: 0
    };
});

drawer.addEventListener("pointermove", event => {
    const start = drawerGestureStart;
    if (!start || event.pointerId !== start.pointerId) return;
    const dy = event.clientY - start.y;
    // 최근 DRAWER_VELOCITY_WINDOW_MS 동안의 평균 속도(px/ms). 한 칸짜리 떨림에 흔들리지 않게 구간으로 잰다.
    const now = performance.now();
    start.samples.push({ t: now, y: event.clientY });
    while (start.samples.length > 2 && now - start.samples[0].t > DRAWER_VELOCITY_WINDOW_MS) start.samples.shift();
    const first = start.samples[0];
    start.velocity = now > first.t ? (event.clientY - first.y) / (now - first.t) : 0;

    if (!start.mode) {
        if (Math.abs(dy) < DRAWER_FOLLOW_MIN) return;
        // 실제로 끌기 시작했을 때만 포인터를 붙잡는다(손가락이 서랍 밖으로 나가도 이동·해제를 계속 받음).
        // 탭(클릭)에는 붙잡지 않으므로 앱 아이콘 클릭은 그대로 동작한다.
        try { drawer.setPointerCapture(event.pointerId); } catch (error) { /* 미지원 환경 */ }
        // 목록이 스크롤 가능하고, 맨 위가 아니거나 위로 쓰는 중이면 목록을 스크롤한다.
        // 그 밖에는(목록 맨 위에서 아래로, 또는 목록이 짧을 때) 서랍이 손가락을 따라 움직인다.
        start.mode = start.scrollable && (start.scrollTop > 0 || dy < 0) ? "scroll" : "follow";
    }
    if (start.mode === "scroll") {
        // 이 영역은 touch-action: none 이므로 목록 스크롤을 직접 처리한다.
        drawerGrid.scrollTop = start.scrollTop - dy;
        return;
    }
    start.offset = dy;
    followDrawer(dy);
});

drawer.addEventListener("pointerup", event => {
    const start = drawerGestureStart;
    if (!start || event.pointerId !== start.pointerId) return;
    drawerGestureStart = null;
    if (Math.abs(event.clientY - start.y) > 8) suppressClickOnce();   // 드래그 후 아이콘이 눌린 것으로 처리되지 않게 한다.
    if (start.mode === "follow" && drawer.classList.contains("open")) finishDrawerDrag(start.offset, start.velocity);
});

drawer.addEventListener("pointercancel", event => {
    const start = drawerGestureStart;
    if (!start || event.pointerId !== start.pointerId) return;
    drawerGestureStart = null;
    if (start.mode === "follow") finishDrawerDrag(0, 0);     // 취소되면 제자리로
});

// 패널(알림·빠른 설정) 때문에 서랍을 잠깐 닫았을 때 기억해 두었다가, 패널을 다 닫으면 서랍으로 되돌아온다. (v1.0.0-beta2)
let drawerResumeAfterPanel = false;
function suspendDrawerForPanel() {
    if (!drawer.classList.contains("open")) return;
    drawerResumeAfterPanel = true;
    closeDrawer();
}
function cancelDrawerResume() {
    drawerResumeAfterPanel = false;
}
function resumeDrawerAfterPanel() {
    if (!drawerResumeAfterPanel) return;
    drawerResumeAfterPanel = false;
    if (isLocked() || !homeScreen.classList.contains("active")) return;
    openDrawer();
}

document.addEventListener("keydown", event => {
    if (event.key === "Escape") onBackButton();
});
