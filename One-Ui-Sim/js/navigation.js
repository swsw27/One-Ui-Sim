const device = document.getElementById("device");
const lockScreen = document.getElementById("lock-screen");
const homeScreen = document.getElementById("home-screen");
const drawer = document.getElementById("app-drawer");
const lockContent = lockScreen.querySelector(".lock-content");
const UNLOCK_DISTANCE = 100;
const DRAWER_SWIPE_DISTANCE = 70;

function isLocked() {
    return lockScreen.classList.contains("active");
}

function unlockDevice() {
    resetLockContent();
    lockScreen.classList.remove("active");
    homeScreen.classList.add("active");
    device.classList.remove("locked");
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
        if (activeAppId) resumeApp(activeAppId);
        else returnHome();
        return;
    }
    if (appScreen.classList.contains("active")) returnHome();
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
    lockContent.style.opacity = String(1 - progress * 0.6);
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

// 앱 서랍 닫기: 서랍 안에서 위 또는 아래로 스와이프 (v0.5.0)
// 앱이 많아 목록이 스크롤되는 경우에는 목록 맨 위에서 아래로 쓸 때만 닫는다.
const drawerGrid = drawer.querySelector(".drawer-grid");
let drawerGestureStart = null;

drawer.addEventListener("pointerdown", event => {
    if (!drawer.classList.contains("open")) return;
    if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    if (event.target.closest("#app-search")) return;   // 검색창 입력은 제스처로 처리하지 않는다.
    drawerGestureStart = {
        y: event.clientY,
        pointerId: event.pointerId,
        scrollTop: drawerGrid.scrollTop,
        scrollable: drawerGrid.scrollHeight > drawerGrid.clientHeight + 1
    };
});

drawer.addEventListener("pointermove", event => {
    if (!drawerGestureStart || event.pointerId !== drawerGestureStart.pointerId) return;
    if (!drawerGestureStart.scrollable) return;
    // 이 영역은 touch-action: none 이므로 목록 스크롤을 직접 처리한다.
    drawerGrid.scrollTop = drawerGestureStart.scrollTop - (event.clientY - drawerGestureStart.y);
});

drawer.addEventListener("pointerup", event => {
    if (!drawerGestureStart || event.pointerId !== drawerGestureStart.pointerId) return;
    const start = drawerGestureStart;
    drawerGestureStart = null;
    const dy = event.clientY - start.y;

    if (Math.abs(dy) > 8) suppressClickOnce();   // 드래그 후 아이콘이 눌린 것으로 처리되지 않게 한다.
    if (!drawer.classList.contains("open")) return;

    const closes = start.scrollable
        ? (dy >= DRAWER_SWIPE_DISTANCE && start.scrollTop === 0 && drawerGrid.scrollTop === 0)
        : Math.abs(dy) >= DRAWER_SWIPE_DISTANCE;
    if (closes) closeDrawer(dy < 0 ? "up" : "down");
});

drawer.addEventListener("pointercancel", event => {
    if (drawerGestureStart && event.pointerId === drawerGestureStart.pointerId) {
        drawerGestureStart = null;
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") onBackButton();
});
