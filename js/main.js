const APP_DEFINITIONS = {
    settings: { name: "설정", type: "placeholder" },
    gallery: { name: "갤러리", type: "placeholder" },
    calculator: { name: "계산기", type: "placeholder" },
    clock: { name: "시계", type: "placeholder" },
    internet: { name: "인터넷", type: "placeholder" },
    games: {
        name: "술래잡기 with 미니게임",
        type: "iframe",
        url: "https://tag-with-minigame.vercel.app/"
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
        else container.appendChild(icon);
    });
}

function openApp(appId) {
    const definition = APP_DEFINITIONS[appId];
    if (!definition) return;

    closeDrawer();
    let instance = runningApps.get(appId);

    if (!instance) {
        instance = {
            id: appId,
            name: definition.name,
            order: ++appSequence,
            element: null
        };

        const wrapper = document.createElement("div");
        wrapper.className = "app-instance";
        wrapper.dataset.appId = appId;

        if (definition.type === "iframe") {
            const frameWrap = document.createElement("div");
            frameWrap.className = "game-frame-wrap";

            const frame = document.createElement("iframe");
            frame.className = "game-frame";
            frame.src = definition.url;
            frame.title = definition.name;
            frame.allow = "fullscreen; autoplay; gamepad";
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

function resumeApp(appId) {
    if (runningApps.has(appId)) openApp(appId);
}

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
    const apps = [...runningApps.values()].sort((a, b) => b.order - a.order);
    closeAllButton.hidden = apps.length === 0;

    if (!apps.length) {
        const emptyMessage = document.createElement("div");
        emptyMessage.className = "recent-empty";
        emptyMessage.textContent = "최근 실행한 앱이 없습니다.";
        recentsCards.appendChild(emptyMessage);
        return;
    }

    apps.forEach(app => {
        const card = document.createElement("article");
        card.className = "recent-card";

        const top = document.createElement("div");
        top.className = "recent-card-top";
        const iconContainer = document.createElement("div");
        iconContainer.className = "recent-app-icon";
        const icon = createAppIcon(app.id);
        if (icon) iconContainer.appendChild(icon);
        top.appendChild(iconContainer);

        const preview = document.createElement("button");
        preview.className = "recent-card-preview";
        preview.setAttribute("aria-label", `${app.name}으로 돌아가기`);
        const previewContent = document.createElement("div");
        previewContent.className = "recent-preview-content";
        const previewTitle = document.createElement("strong");
        previewTitle.textContent = app.name;
        const previewHint = document.createElement("span");
        previewHint.textContent = "눌러서 앱으로 돌아가기";
        previewContent.append(previewTitle, previewHint);
        preview.appendChild(previewContent);
        preview.addEventListener("click", () => resumeApp(app.id));

        const footer = document.createElement("div");
        footer.className = "recent-card-footer";
        const name = document.createElement("span");
        name.textContent = app.name;
        const closeButton = document.createElement("button");
        closeButton.className = "recent-close";
        closeButton.type = "button";
        closeButton.setAttribute("aria-label", `${app.name} 닫기`);
        closeButton.textContent = "×";
        closeButton.addEventListener("click", event => {
            event.stopPropagation();
            closeApp(app.id);
        });
        footer.append(name, closeButton);
        card.append(top, preview, footer);
        recentsCards.appendChild(card);
    });
}

function renderBackgroundApps() {
    backgroundList.innerHTML = "";
    const apps = [...runningApps.values()];

    if (!apps.length) {
        const emptyMessage = document.createElement("div");
        emptyMessage.className = "background-app-row";
        emptyMessage.textContent = "실행 중인 앱이 없습니다.";
        backgroundList.appendChild(emptyMessage);
        return;
    }

    apps.forEach(app => {
        const row = document.createElement("div");
        row.className = "background-app-row";
        const label = document.createElement("span");
        label.className = "background-app-label";

        const iconContainer = document.createElement("span");
        iconContainer.className = "background-app-icon";
        const icon = createAppIcon(app.id);
        if (icon) iconContainer.appendChild(icon);
        const name = document.createElement("span");
        name.textContent = app.name;
        label.append(iconContainer, name);

        const stop = document.createElement("button");
        stop.type = "button";
        stop.textContent = "중지";
        stop.addEventListener("click", () => {
            closeApp(app.id);
            renderBackgroundApps();
        });
        row.append(label, stop);
        backgroundList.appendChild(row);
    });
}

function openBackgroundDialog() {
    renderBackgroundApps();
    backgroundDialog.hidden = false;
}

function bindAppIcons() {
    document.querySelectorAll(".app-icon[data-app-id]").forEach(element => {
        element.addEventListener("click", () => openApp(element.dataset.appId));
    });

    document.querySelectorAll(".drawer-app[data-app-id]").forEach(element => {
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

    document.getElementById("background-apps-button").addEventListener("click", openBackgroundDialog);
    document.getElementById("background-dialog-done").addEventListener("click", () => {
        backgroundDialog.hidden = true;
    });
    closeAllButton.addEventListener("click", closeAllApps);
    console.log("One UI Sim v0.4.1 initialized");
});
