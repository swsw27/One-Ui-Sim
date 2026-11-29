const APP_DEFINITIONS = {
    settings: { name: "설정", icon: "⚙", type: "placeholder" },
    gallery: { name: "갤러리", icon: "🌸", type: "placeholder" },
    calculator: { name: "계산기", icon: "▦", type: "placeholder" },
    clock: { name: "시계", icon: "◷", type: "placeholder" },
    internet: { name: "인터넷", icon: "🌐", type: "placeholder" },
    games: { name: "술래잡기 with 미니게임", icon: "🎮", type: "iframe", url: "https://tag-with-minigame.vercel.app/" }
};

const appScreen = document.getElementById("app-screen");
const appHost = document.getElementById("app-host");
const recentsScreen = document.getElementById("recents-screen");
const recentsCards = document.getElementById("recents-cards");
const backgroundDialog = document.getElementById("background-apps-dialog");
const backgroundList = document.getElementById("background-app-list");
const runningApps = new Map();
let activeAppId = null;
let appSequence = 0;

function showOnlyScreen(screen) {
    [lockScreen, homeScreen, appScreen, recentsScreen].forEach(item => item.classList.toggle("active", item === screen));
}

function openApp(appId) {
    const definition = APP_DEFINITIONS[appId];
    if (!definition) return;
    closeDrawer();
    let instance = runningApps.get(appId);
    if (!instance) {
        instance = { id: appId, name: definition.name, icon: definition.icon, order: ++appSequence, element: null };
        const wrapper = document.createElement("div");
        wrapper.className = "app-instance";
        wrapper.dataset.appId = appId;
        if (definition.type === "iframe") {
            const frame = document.createElement("iframe");
            frame.className = "game-frame";
            frame.src = definition.url;
            frame.title = definition.name;
            frame.allow = "fullscreen; autoplay; gamepad";
            frame.loading = "eager";
            wrapper.appendChild(frame);
        } else {
            const page = document.createElement("div");
            page.className = "app-placeholder";
            page.innerHTML = `<div class="placeholder-icon">${definition.icon}</div><h1>${definition.name}</h1><p>이 앱의 화면은 추후 버전에서 구현할 예정입니다.</p>`;
            wrapper.appendChild(page);
        }
        appHost.appendChild(wrapper);
        instance.element = wrapper;
        runningApps.set(appId, instance);
    }
    activeAppId = appId;
    [...appHost.children].forEach(el => { el.style.display = el.dataset.appId === appId ? "block" : "none"; });
    showOnlyScreen(appScreen);
    device.classList.add("app-running");
    renderRecents();
}

function returnHome() {
    closeDrawer();
    backgroundDialog.hidden = true;
    activeAppId = null;
    showOnlyScreen(homeScreen);
    device.classList.remove("app-running");
}

function showRecents() {
    if (isLocked()) return;
    closeDrawer();
    renderRecents();
    showOnlyScreen(recentsScreen);
    device.classList.remove("app-running");
}

function resumeApp(appId) { if (runningApps.has(appId)) openApp(appId); }

function closeApp(appId) {
    const instance = runningApps.get(appId);
    if (!instance) return;
    instance.element.remove();
    runningApps.delete(appId);
    if (activeAppId === appId) activeAppId = null;
    renderRecents();
}

function closeAllApps() {
    [...runningApps.keys()].forEach(closeApp);
    returnHome();
}

function renderRecents() {
    recentsCards.innerHTML = "";
    const apps = [...runningApps.values()].sort((a,b) => b.order-a.order);
    if (!apps.length) {
        recentsCards.innerHTML = '<div class="recent-empty">최근 실행한 앱이 없습니다.</div>';
        return;
    }
    apps.forEach(app => {
        const card = document.createElement("article");
        card.className = "recent-card";
        card.innerHTML = `<div class="recent-card-top"><div class="recent-app-icon">${app.icon}</div></div><button class="recent-card-preview" aria-label="${app.name}으로 돌아가기"><div class="recent-preview-content"><strong>${app.name}</strong><span>눌러서 앱으로 돌아가기</span></div></button><div class="recent-card-footer"><span>${app.name}</span><button class="recent-close" aria-label="${app.name} 닫기">×</button></div>`;
        card.querySelector(".recent-card-preview").addEventListener("click", () => resumeApp(app.id));
        card.querySelector(".recent-close").addEventListener("click", e => { e.stopPropagation(); closeApp(app.id); });
        recentsCards.appendChild(card);
    });
}

function renderBackgroundApps() {
    backgroundList.innerHTML = "";
    const apps = [...runningApps.values()];
    if (!apps.length) {
        backgroundList.innerHTML = '<div class="background-app-row">실행 중인 앱이 없습니다.</div>';
        return;
    }
    apps.forEach(app => {
        const row = document.createElement("div");
        row.className = "background-app-row";
        const label = document.createElement("span");
        label.textContent = app.icon + "  " + app.name;
        const stop = document.createElement("button");
        stop.textContent = "중지";
        stop.addEventListener("click", () => { closeApp(app.id); renderBackgroundApps(); });
        row.append(label, stop);
        backgroundList.appendChild(row);
    });
}

function openBackgroundDialog() { renderBackgroundApps(); backgroundDialog.hidden = false; }

function bindAppIcons() {
    document.querySelectorAll(".app-icon").forEach((el, index) => {
        const id = Object.keys(APP_DEFINITIONS)[index];
        if (id) el.addEventListener("click", () => openApp(id));
    });
    document.querySelectorAll(".drawer-app").forEach((el, index) => {
        const id = Object.keys(APP_DEFINITIONS)[index];
        if (id) { el.setAttribute("role", "button"); el.tabIndex = 0; el.addEventListener("click", () => openApp(id)); el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") openApp(id); }); }
    });
}

document.addEventListener("DOMContentLoaded", () => {
    bindAppIcons();
    document.getElementById("background-apps-button").addEventListener("click", openBackgroundDialog);
    document.getElementById("background-dialog-done").addEventListener("click", () => backgroundDialog.hidden = true);
    document.getElementById("close-all-apps").addEventListener("click", closeAllApps);
    console.log("One UI Sim v0.4.0 initialized");
});
