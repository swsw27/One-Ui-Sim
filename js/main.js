const APP_DEFINITIONS = {
    phone: { name: "전화", type: "placeholder" },
    settings: { name: "설정", type: "placeholder" },
    gallery: { name: "갤러리", type: "placeholder" },
    // v0.7.0: apps/ 폴더의 자체 앱. native: 화면 크기 그대로 표시(게임용 0.9배 축소 없음), themeAware: 시스템 다크 모드를 받음
    calculator: { name: "계산기", type: "iframe", url: "apps/calculator.html", native: true, themeAware: true },
    // v1.0.0-beta5: S.AI (첨부 코드 그대로, apps/S.AI.html). 다크 모드는 시뮬레이터 설정을 따른다.
    // 상태 표시줄 아래(32px)에서 시작하고 내비게이션 바 위에서 끝난다. 축소는 하지 않는다(scale 1).
    sai: { name: "S.AI", type: "iframe", url: "apps/S.AI.html", scale: 1, navGap: true, themeAware: true },
    // v1.0.0-beta4: apps/clock.html (시계·타이머·스톱워치·스탠바이). 알람·세계시각은 아직 미구현 안내만 표시
    clock: { name: "시계", type: "iframe", url: "apps/clock.html", native: true, themeAware: true },
    // v0.8.0: sim browser(자체 검색 화면). fullscreen: 하단 내비게이션 바 뒤까지 앱 배경이 이어짐
    // v0.9.0: 앱 이름을 "브라우저"로 변경 (내부 id 는 internet 그대로)
    internet: { name: "브라우저", type: "iframe", url: "apps/internet.html", native: true, fullscreen: true, themeAware: true },
    games: {
        name: "술래잡기 with 미니게임",
        type: "iframe",
        url: "https://tag-with-minigame.vercel.app/",
        scale: 0.75,        // v1.0.0-beta2: 술래잡기는 75%로 축소
        splash: "#3d3560"      // 최근 앱 미리보기를 가져올 수 없을 때 쓰는 배경색
    },
    // v0.9.0: 외부 주소를 iframe 으로 띄우는 앱 (술래잡기와 같은 방식)
    rail: {
        name: "정위치를 지나치기 전에",
        type: "iframe",
        url: "https://rail-driver-sim.vercel.app/",
        navGap: true,       // v1.0.0-beta2: 하단 내비게이션 바와 겹치지 않도록 바 위에서 끝냄
        splash: "#1b2733"
    }
};

const APP_ICON_SOURCES = new Map();
const appScreen = document.getElementById("app-screen");
const appHost = document.getElementById("app-host");
const recentsScreen = document.getElementById("recents-screen");
const recentsCards = document.getElementById("recents-cards");
const closeAllButton = document.getElementById("close-all-apps");
const backgroundDialog = document.getElementById("background-apps-dialog");
const backgroundList = document.getElementById("background-app-list");
const runningApps = new Map();
let activeAppId = null;
let appSequence = 0;
// v0.9.0: 마지막으로 앱을 연 곳. 서랍에서 연 앱은 뒤로가기를 누르면 홈이 아니라 앱 서랍으로 돌아간다.
let appReturnTarget = "home";

function showOnlyScreen(screen) {
    [lockScreen, homeScreen, appScreen, recentsScreen].forEach(item => {
        item.classList.toggle("active", item === screen);
    });
}

// 홈 화면의 기존 아이콘을 각 앱의 단일 기준 자산으로 사용한다.
function cacheAppIconSources() {
    APP_ICON_SOURCES.clear();
    document.querySelectorAll(".app-icon[data-app-id]").forEach(button => {
        const icon = button.querySelector(".icon");
        if (icon) APP_ICON_SOURCES.set(button.dataset.appId, icon);
    });
    // 홈 그리드에 없는 앱(전화)은 독바에 있는 기존 아이콘을 단일 기준 자산으로 사용한다.
    document.querySelectorAll(".dock-icon[data-app-id]").forEach(container => {
        const icon = container.querySelector(".icon");
        if (icon && !APP_ICON_SOURCES.has(container.dataset.appId)) {
            APP_ICON_SOURCES.set(container.dataset.appId, icon.cloneNode(true));
        }
    });
}

function createAppIcon(appId) {
    const source = APP_ICON_SOURCES.get(appId);
    return source ? source.cloneNode(true) : null;
}

function syncRepeatedAppIcons() {
    document.querySelectorAll(".drawer-app[data-app-id], .dock-icon[data-app-id]").forEach(container => {
        const icon = createAppIcon(container.dataset.appId);
        const currentIcon = container.querySelector(".icon");
        if (!icon) return;
        if (currentIcon) currentIcon.replaceWith(icon);
        else container.prepend(icon);
    });
}

function openApp(appId, options = {}) {
    const definition = APP_DEFINITIONS[appId];
    if (!definition) return;

    captureForegroundSnapshot();                       // 지금 보던 앱의 마지막 화면을 최근 앱용으로 저장
    cancelDrawerResume();
    if (!options.keepReturnTarget) appReturnTarget = drawer.classList.contains("open") ? "drawer" : "home";
    closeDrawer();
    let instance = runningApps.get(appId);

    if (!instance) {
        instance = {
            id: appId,
            name: definition.name,
            order: ++appSequence,
            startedAt: Date.now(),
            element: null
        };

        const wrapper = document.createElement("div");
        wrapper.className = "app-instance";
        wrapper.dataset.appId = appId;
        if (definition.scale) wrapper.style.setProperty("--game-scale", String(definition.scale));   // v1.0.0-beta2: 앱별 축소 배율

        if (definition.type === "iframe") {
            const frameWrap = document.createElement("div");
            frameWrap.className = "game-frame-wrap";

            const frame = document.createElement("iframe");
            frame.className = definition.native ? "game-frame native" : "game-frame";
            if (definition.native) frameWrap.classList.add("native");
            else frameWrap.classList.add("framed");    // 축소 표시 앱은 상태 표시줄 아래에서 시작
            if (definition.fullscreen) frameWrap.classList.add("full");
            if (definition.navGap) frameWrap.classList.add("nav-gap");   // v1.0.0-beta2: 하단 내비게이션 바 위에서 끝남
            if (definition.themeAware) frame.addEventListener("load", () => sendThemeToFrame(frame));
            frame.src = definition.url;
            frame.title = definition.name;
            frame.allow = "fullscreen; autoplay; gamepad; screen-wake-lock";   // 시계 앱의 스탠바이(화면 켜짐 유지)
            frame.loading = "eager";
            frameWrap.appendChild(frame);
            wrapper.appendChild(frameWrap);
        } else {
            const page = document.createElement("div");
            page.className = "app-placeholder";

            const iconContainer = document.createElement("div");
            iconContainer.className = "placeholder-icon";
            const icon = createAppIcon(appId);
            if (icon) iconContainer.appendChild(icon);

            const title = document.createElement("h1");
            title.textContent = definition.name;
            const message = document.createElement("p");
            message.textContent = "이 앱의 화면은 추후 버전에서 구현할 예정입니다.";
            page.append(iconContainer, title, message);
            wrapper.appendChild(page);
        }

        appHost.appendChild(wrapper);
        instance.element = wrapper;
        runningApps.set(appId, instance);
    }

    activeAppId = appId;
    [...appHost.children].forEach(element => {
        element.style.display = element.dataset.appId === appId ? "block" : "none";
    });
    showOnlyScreen(appScreen);
    device.classList.add("app-running");
    updateAppChrome();
    renderRecents();
}

function returnHome() {
    captureForegroundSnapshot();
    cancelDrawerResume();
    closeDrawer();
    setBackgroundDialog(false);
    activeAppId = null;
    showOnlyScreen(homeScreen);
    device.classList.remove("app-running");
}

function showRecents() {
    if (isLocked()) return;
    captureForegroundSnapshot();
    cancelDrawerResume();
    closeDrawer();
    renderRecents();
    showOnlyScreen(recentsScreen);
    device.classList.remove("app-running");
    layoutRecentCards();
}

function resumeApp(appId, keepReturnTarget = false) {
    if (runningApps.has(appId)) openApp(appId, { keepReturnTarget });
}

function closeApp(appId) {
    const instance = runningApps.get(appId);
    if (!instance) return;

    const wasForeground = appScreen.classList.contains("active") && activeAppId === appId;
    instance.element.remove();
    runningApps.delete(appId);
    if (activeAppId === appId) activeAppId = null;
    // 앱 화면에 떠 있던 앱이 종료되면 빈 화면이 남지 않도록 홈으로 돌아간다.
    if (wasForeground) returnHome();
    renderRecents();
}

function closeAllApps() {
    [...runningApps.keys()].forEach(closeApp);
    activeAppId = null;
    returnHome();
}

// ===== 최근 앱 화면 (v0.4.2: 삼성 One UI 최근 앱 레이아웃) =====
const backgroundButton = document.getElementById("background-apps-button");
const CARD_CLOSE_DISTANCE = 90;   // 위로 이 거리(px) 이상 밀면 앱 종료
const CARD_DRAG_THRESHOLD = 8;

// v0.9.0: 최근 앱 미리보기는 앱이 마지막으로 보여 준 화면이다.
//  - 임시 앱: 실제 화면을 복제
//  - 같은 출처의 iframe 앱(계산기, 브라우저): 화면 DOM 을 복사해 스크립트 없이 정지된 상태로 표시
//  - 다른 출처의 iframe 앱(술래잡기, 정위치를 지나치기 전에): 브라우저 보안상 화면을 읽을 수 없다.
//    앱이 {type:"oneui-snapshot", image:"data:image/..."} 메시지로 보내 주면 그 이미지를 쓰고,
//    아니면 아이콘 스플래시로 표시한다. (README 참고)
function serializeFrameDocument(frame) {
    try {
        const doc = frame.contentDocument;
        if (!doc || !doc.documentElement || !doc.body || !doc.body.children.length) return null;
        const clone = doc.documentElement.cloneNode(true);
        clone.querySelectorAll("script").forEach(node => node.remove());
        const inputs = doc.querySelectorAll("input, textarea");
        clone.querySelectorAll("input, textarea").forEach((node, index) => {
            if (inputs[index]) node.setAttribute("value", inputs[index].value);
        });
        const base = doc.createElement("base");
        base.href = frame.src;
        const head = clone.querySelector("head");
        if (head) head.prepend(base);
        return "<!doctype html>" + clone.outerHTML;
    } catch (error) {
        return null;      // 다른 출처이거나 아직 불러오는 중
    }
}

function captureSnapshot(appId) {
    const instance = runningApps.get(appId);
    const frame = instance && instance.element.querySelector("iframe");
    if (!frame) return;
    const html = serializeFrameDocument(frame);
    if (html) {
        instance.snapshot = { srcdoc: html };
        return;
    }
    try { frame.contentWindow.postMessage({ type: "oneui-snapshot-request" }, "*"); } catch (error) { /* 무시 */ }
}

function captureForegroundSnapshot() {
    if (activeAppId && appScreen.classList.contains("active")) captureSnapshot(activeAppId);
}

window.addEventListener("message", event => {
    const data = event.data;
    if (!data || data.type !== "oneui-snapshot" || typeof data.image !== "string") return;
    if (!/^data:image\/(png|jpeg|webp);base64,/.test(data.image)) return;
    for (const instance of runningApps.values()) {
        const frame = instance.element.querySelector("iframe");
        if (frame && frame.contentWindow === event.source) {
            instance.snapshot = { image: data.image };
            if (recentsScreen.classList.contains("active")) renderRecents();
            return;
        }
    }
});

function createSnapshot(app) {
    const snapshot = document.createElement("div");
    snapshot.className = "recent-snapshot";
    const definition = APP_DEFINITIONS[app.id] || {};
    const page = app.element && app.element.querySelector(".app-placeholder");
    if (page) {
        snapshot.appendChild(page.cloneNode(true));
    } else if (app.snapshot && app.snapshot.image) {
        const image = document.createElement("img");
        image.src = app.snapshot.image;
        image.alt = "";
        snapshot.appendChild(image);
    } else if (app.snapshot && app.snapshot.srcdoc) {
        if (definition.native && !definition.fullscreen) snapshot.classList.add("with-nav-gap");
        const frame = document.createElement("iframe");
        frame.setAttribute("sandbox", "");       // 스크립트 실행 없이 정지된 화면만 보여 준다.
        frame.setAttribute("tabindex", "-1");
        frame.setAttribute("aria-hidden", "true");
        frame.srcdoc = app.snapshot.srcdoc;
        snapshot.appendChild(frame);
    } else {
        snapshot.classList.add("is-splash");
        if (definition.splash) snapshot.style.background = definition.splash;
        const icon = createAppIcon(app.id);
        if (icon) snapshot.appendChild(icon);
    }
    return snapshot;
}

function renderRecents() {
    const previousScroll = recentsCards.scrollLeft;
    recentsCards.innerHTML = "";
    const apps = [...runningApps.values()].sort((a, b) => b.order - a.order);
    closeAllButton.hidden = apps.length === 0;

    if (!apps.length) {
        const emptyMessage = document.createElement("div");
        emptyMessage.className = "recent-empty";
        emptyMessage.textContent = "최근 항목이 없습니다";
        recentsCards.appendChild(emptyMessage);
        updateBackgroundState();
        return;
    }

    apps.forEach(app => {
        const card = document.createElement("article");
        card.className = "recent-card";
        card.dataset.appId = app.id;

        const preview = document.createElement("button");
        preview.className = "recent-card-preview";
        preview.type = "button";
        preview.setAttribute("aria-label", `${app.name}으로 돌아가기`);
        preview.appendChild(createSnapshot(app));
        preview.addEventListener("click", () => {
            if (card.dataset.moved === "1") return;
            resumeApp(app.id);
        });
        preview.addEventListener("keydown", event => {
            if (event.key === "Delete" || event.key === "Backspace") {
                event.preventDefault();
                closeApp(app.id);
            }
        });

        const iconContainer = document.createElement("div");
        iconContainer.className = "recent-card-icon";
        const icon = createAppIcon(app.id);
        if (icon) iconContainer.appendChild(icon);

        card.append(preview, iconContainer);
        bindCardGestures(card, app.id);
        recentsCards.appendChild(card);
    });

    recentsCards.scrollLeft = previousScroll;
    updateBackgroundState();
    if (recentsScreen.classList.contains("active")) layoutRecentCards();
}

// 카드 크기에 맞춰 미리보기를 축소하고, 스크롤 위치에 따라 좌우 카드를 기울인다.
function layoutRecentCards() {
    // 넓은 화면(데스크톱)에서도 미리보기가 폰 화면 비율로 보이도록 기준 폭을 제한한다.
    const screenWidth = Math.min(recentsScreen.clientWidth, 390);
    if (!screenWidth) return;
    recentsCards.querySelectorAll(".recent-card").forEach(card => {
        const snapshot = card.querySelector(".recent-snapshot");
        if (!snapshot || !card.offsetWidth) return;
        const scale = card.offsetWidth / screenWidth;
        snapshot.style.width = `${screenWidth}px`;
        snapshot.style.height = `${card.offsetHeight / scale}px`;
        snapshot.style.transform = `scale(${scale})`;
    });
    updateCardTilt();
}

let tiltFrame = 0;
function updateCardTilt() {
    const center = recentsCards.scrollLeft + recentsCards.clientWidth / 2;
    recentsCards.querySelectorAll(".recent-card").forEach(card => {
        const cardCenter = card.offsetLeft + card.offsetWidth / 2;
        const offset = Math.max(-1.5, Math.min(1.5, (cardCenter - center) / (card.offsetWidth * 1.08)));
        card.style.setProperty("--tilt", `${(offset * 9).toFixed(2)}deg`);
    });
}

recentsCards.addEventListener("scroll", () => {
    if (tiltFrame) return;
    tiltFrame = requestAnimationFrame(() => {
        tiltFrame = 0;
        updateCardTilt();
    });
}, { passive: true });
window.addEventListener("resize", layoutRecentCards);

// 마우스 드래그가 끝나면 화면 중앙에 가장 가까운 카드로 부드럽게 맞춘다.
function snapToNearestCard() {
    const cards = [...recentsCards.querySelectorAll(".recent-card")];
    if (!cards.length) return;
    const center = recentsCards.scrollLeft + recentsCards.clientWidth / 2;
    let nearest = cards[0];
    let nearestGap = Infinity;
    cards.forEach(candidate => {
        const gap = Math.abs(candidate.offsetLeft + candidate.offsetWidth / 2 - center);
        if (gap < nearestGap) { nearest = candidate; nearestGap = gap; }
    });
    const maxScroll = recentsCards.scrollWidth - recentsCards.clientWidth;
    const target = nearest.offsetLeft - (recentsCards.clientWidth - nearest.offsetWidth) / 2;
    recentsCards.scrollTo({ left: Math.max(0, Math.min(maxScroll, target)), behavior: "smooth" });
}

// 카드 제스처: 위로 밀어 개별 앱 종료, (마우스) 좌우 드래그로 카드 넘기기
function bindCardGestures(card, appId) {
    let start = null;

    card.addEventListener("pointerdown", event => {
        if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
        start = {
            x: event.clientX,
            y: event.clientY,
            id: event.pointerId,
            mouse: event.pointerType === "mouse",
            scroll: recentsCards.scrollLeft,
            mode: null
        };
        card.dataset.moved = "0";
    });

    card.addEventListener("pointermove", event => {
        if (!start || event.pointerId !== start.id) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;

        if (!start.mode) {
            if (Math.abs(dx) < CARD_DRAG_THRESHOLD && Math.abs(dy) < CARD_DRAG_THRESHOLD) return;
            if (dy < 0 && Math.abs(dy) > Math.abs(dx)) start.mode = "close";
            else if (start.mouse) start.mode = "scroll";
            else { start = null; return; }   // 터치의 좌우 이동은 브라우저 스크롤에 맡긴다.
            card.dataset.moved = "1";
            try { card.setPointerCapture(event.pointerId); } catch (error) { /* 무시 */ }
            if (start.mode === "scroll") recentsCards.classList.add("dragging");
            else card.classList.add("dragging");
        }

        if (start.mode === "close") {
            const offset = Math.min(0, dy);
            card.style.setProperty("--dy", `${offset}px`);
            card.style.opacity = String(Math.max(0.35, 1 + offset / 420));
        } else {
            recentsCards.scrollLeft = start.scroll - dx;
        }
    });

    const finish = (event, cancelled) => {
        if (!start || event.pointerId !== start.id) return;
        const dy = event.clientY - start.y;
        const mode = start.mode;
        start = null;
        card.classList.remove("dragging");
        recentsCards.classList.remove("dragging");
        if (mode === "scroll") {
            // 놓은 뒤 가장 가까운 카드로 스냅한다.
            snapToNearestCard();
            setTimeout(() => { card.dataset.moved = "0"; }, 0);
            return;
        }
        if (mode === "close" && !cancelled && dy <= -CARD_CLOSE_DISTANCE) {
            card.classList.add("closing");
            card.style.setProperty("--dy", `-${recentsScreen.clientHeight}px`);
            card.style.opacity = "0";
            setTimeout(() => closeApp(appId), 180);
            return;
        }
        card.style.setProperty("--dy", "0px");
        card.style.opacity = "";
        setTimeout(() => { card.dataset.moved = "0"; }, 0);
    };
    card.addEventListener("pointerup", event => finish(event, false));
    card.addEventListener("pointercancel", event => finish(event, true));
}

// ===== 백그라운드 앱 확인 =====
function formatRunTime(startedAt) {
    const minutes = Math.floor((Date.now() - startedAt) / 60000);
    if (minutes < 1) return "1분 미만";
    if (minutes < 60) return `${minutes}분`;
    return `${Math.floor(minutes / 60)}시간`;
}

function setBackgroundDialog(open) {
    backgroundDialog.hidden = !open;
    device.classList.toggle("dialog-open", open);
}

// 실제 실행 중인 앱 수를 기준으로 버튼 표시 상태와 열려 있는 확인창을 갱신한다.
function updateBackgroundState() {
    const count = runningApps.size;
    backgroundButton.hidden = count === 0;
    backgroundButton.textContent = `실행 중인 앱 ${count}개`;
    if (count === 0) {
        if (!backgroundDialog.hidden) setBackgroundDialog(false);
    } else if (!backgroundDialog.hidden) {
        renderBackgroundApps();
    }
}

function renderBackgroundApps() {
    backgroundList.innerHTML = "";
    const apps = [...runningApps.values()];

    apps.forEach(app => {
        const row = document.createElement("div");
        row.className = "background-app-row";
        const label = document.createElement("span");
        label.className = "background-app-label";

        const iconContainer = document.createElement("span");
        iconContainer.className = "background-app-icon";
        const icon = createAppIcon(app.id);
        if (icon) iconContainer.appendChild(icon);

        const text = document.createElement("span");
        text.className = "background-app-text";
        const name = document.createElement("strong");
        name.textContent = app.name;
        const time = document.createElement("small");
        time.textContent = formatRunTime(app.startedAt);
        text.append(name, time);
        label.append(iconContainer, text);

        const stop = document.createElement("button");
        stop.type = "button";
        stop.textContent = "중지";
        stop.addEventListener("click", () => closeApp(app.id));
        row.append(label, stop);
        backgroundList.appendChild(row);
    });
}

function openBackgroundDialog() {
    if (runningApps.size === 0) return;
    renderBackgroundApps();
    setBackgroundDialog(true);
}

function bindAppIcons() {
    document.querySelectorAll(".app-icon[data-app-id]").forEach(element => {
        element.addEventListener("click", () => openApp(element.dataset.appId));
    });

    // 앱 서랍과 독바(홈/최근 앱)는 홈 아이콘과 동일한 openApp()을 사용한다.
    document.querySelectorAll(".drawer-app[data-app-id], .dock-icon[data-app-id]").forEach(element => {
        element.setAttribute("role", "button");
        element.tabIndex = 0;
        element.addEventListener("click", () => openApp(element.dataset.appId));
        element.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openApp(element.dataset.appId);
            }
        });
    });
}

document.addEventListener("DOMContentLoaded", () => {
    cacheAppIconSources();
    syncRepeatedAppIcons();
    bindAppIcons();
    renderRecents();

    backgroundButton.addEventListener("click", openBackgroundDialog);
    document.getElementById("background-dialog-done").addEventListener("click", () => {
        setBackgroundDialog(false);
    });
    backgroundDialog.addEventListener("click", event => {
        if (event.target === backgroundDialog) setBackgroundDialog(false);
    });
    closeAllButton.addEventListener("click", closeAllApps);
    console.log("One UI Sim v1.0.0-beta6 initialized");
});


// ===== v0.7.0 앱 다크 모드 연동 =====
// 시스템 다크 모드(#device[data-theme])가 바뀌면 다크 모드를 지원하는 앱(themeAware)에 알리고,
// 그런 앱이 화면에 있을 때는 상태 표시줄·내비게이션 바 색을 밝은 글자로 바꾼다(#device.app-dark).
function isDarkTheme() {
    return device.dataset.theme === "dark";
}

function sendThemeToFrame(frame) {
    if (frame.contentWindow) frame.contentWindow.postMessage({ type: "oneui-theme", dark: isDarkTheme() }, "*");
}

function updateAppChrome() {
    const active = activeAppId ? APP_DEFINITIONS[activeAppId] : null;
    const dark = isDarkTheme() && device.classList.contains("app-running") && Boolean(active && active.themeAware);
    device.classList.toggle("app-dark", dark);
}

function syncAppThemes() {
    runningApps.forEach(instance => {
        if (!APP_DEFINITIONS[instance.id].themeAware) return;
        const frame = instance.element.querySelector("iframe");
        if (frame) sendThemeToFrame(frame);
    });
    updateAppChrome();
}

new MutationObserver(records => {
    if (records.some(record => record.attributeName === "data-theme")) syncAppThemes();
    else updateAppChrome();
}).observe(device, { attributes: true, attributeFilter: ["data-theme", "class"] });
