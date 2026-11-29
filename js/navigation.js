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

function openDrawer() {
    drawer.classList.add("open");
}

function closeDrawer() {
    drawer.classList.remove("open");
}

function onRecentsButton() {
    if (!isLocked()) showRecents();
}

function onHomeButton() {
    if (isLocked()) return;
    returnHome();
}

function onBackButton() {
    if (isLocked()) return;
    if (backgroundDialog && !backgroundDialog.hidden) {
        backgroundDialog.hidden = true;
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

document.getElementById("app-drawer-button").addEventListener("click", openDrawer);
document.getElementById("close-drawer").addEventListener("click", closeDrawer);

// 앱 서랍 제스처는 홈 화면에서 시작된 포인터 입력에만 반응한다.
let homeGestureStart = null;
homeScreen.addEventListener("pointerdown", event => {
    if (!homeScreen.classList.contains("active") || drawer.classList.contains("open")) return;
    if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    homeGestureStart = { y: event.clientY, pointerId: event.pointerId };
});

homeScreen.addEventListener("pointerup", event => {
    if (!homeGestureStart || event.pointerId !== homeGestureStart.pointerId) return;
    const swipeDistance = homeGestureStart.y - event.clientY;
    homeGestureStart = null;

    if (
        homeScreen.classList.contains("active") &&
        !drawer.classList.contains("open") &&
        swipeDistance >= DRAWER_SWIPE_DISTANCE
    ) {
        event.preventDefault();
        openDrawer();
    }
});

homeScreen.addEventListener("pointercancel", event => {
    if (homeGestureStart && event.pointerId === homeGestureStart.pointerId) {
        homeGestureStart = null;
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") onBackButton();
});
