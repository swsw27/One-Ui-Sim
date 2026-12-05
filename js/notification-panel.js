// v0.6.0 알림 패널
// 샘플 알림 고정 목록(앱 이벤트 연동은 추후), 개별 삭제(카드 좌우 스와이프), "지우기"(모두 지우기), 빈 상태.
// 패널의 열림·닫힘·전환 제스처는 panel-gesture.js 가 맡는다.

const NOTIFICATION_DISMISS_DISTANCE_RATIO = 0.35;  // 카드 폭의 이만큼 이상 밀면 삭제
const NOTIFICATION_FLING_VELOCITY = 0.5;           // px/ms
const NOTIFICATION_AXIS_LOCK_DISTANCE = 8;         // px
const NOTIFICATION_REMOVE_MS = 200;

// 임시 샘플 데이터 (참고 스크린샷의 알림 + 몇 개). 카드 아이콘은 앱 아이콘 스타일을 따로 그린다.
const SAMPLE_NOTIFICATIONS = [
    { id: "n1", app: "phone", title: "부재중 전화", time: "오후 3:59", body: "엄마" },
    { id: "n2", app: "screenshot", title: "스크린샷 저장됨", time: "오후 5:27", body: "스크린샷을 보려면 여기를 누르세요." },
    { id: "n3", app: "clock", title: "알람", time: "오전 7:30", body: "기상 알람" },
    { id: "n4", app: "settings", title: "소프트웨어 업데이트", time: "오전 9:10", body: "새로운 소프트웨어 업데이트를 사용할 수 있습니다." }
];

const NOTIFICATION_ICONS = {
    phone: '<div class="icon phone-icon"><svg viewBox="0 0 24 24"><path class="solid" d="M7.2 3.5c.6-.6 1.5-.6 2.1 0l1.7 2.3c.4.6.4 1.4-.1 1.9l-1 1c.9 1.9 2.5 3.5 4.4 4.4l1-1c.5-.5 1.3-.5 1.9-.1l2.3 1.7c.6.6.6 1.5 0 2.1l-1 1c-1 1-2.600 1.300-3.900.8-4.700-1.900-8.500-5.700-10.400-10.400-.5-1.300-.2-2.900.8-3.900z"/></svg></div>',
    screenshot: '<div class="icon screenshot-icon"><svg viewBox="0 0 24 24"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M8.500 14.500v-5h5M15.500 9.500v5h-5"/></svg></div>',
    clock: '<div class="icon clock-icon"><svg viewBox="0 0 24 24" style="stroke:#2a2a33"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></div>',
    settings: '<div class="icon settings-icon"><svg viewBox="0 0 24 24"><circle class="solid" cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2.200" fill="#2b2231" stroke="none"/></svg></div>'
};
const NOTIFICATION_CHEVRON = '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';

const NotificationPanel = (() => {
    const panelEl = document.getElementById("notification-panel");
    const listEl = document.getElementById("notification-list");
    const emptyEl = document.getElementById("notification-empty");
    const clearButton = document.getElementById("notification-clear-all");
    let items = SAMPLE_NOTIFICATIONS.map(item => ({ ...item }));

    function createCard(item) {
        const wrapper = document.createElement("div");
        wrapper.className = "notif-item";
        wrapper.dataset.notificationId = item.id;

        const card = document.createElement("article");
        card.className = "notif-card";
        card.setAttribute("data-swipe-dismiss", "");   // 이 카드에서 시작한 좌우 스와이프는 패널 전환이 아니라 카드 삭제
        card.innerHTML = `
            <div class="notif-app-icon">${NOTIFICATION_ICONS[item.app] || ""}</div>
            <div class="notif-text">
                <div class="notif-title-row"><span class="notif-title"></span><span class="notif-time"></span></div>
                <div class="notif-body"></div>
            </div>
            <span class="notif-chevron" aria-hidden="true">${NOTIFICATION_CHEVRON}</span>`;
        card.querySelector(".notif-title").textContent = item.title;
        card.querySelector(".notif-time").textContent = item.time;
        card.querySelector(".notif-body").textContent = item.body;

        bindSwipe(card, wrapper, item.id);
        wrapper.appendChild(card);
        return wrapper;
    }

    function render() {
        listEl.innerHTML = "";
        items.forEach(item => listEl.appendChild(createCard(item)));
        updateEmptyState();
    }

    function updateEmptyState() {
        const isEmpty = items.length === 0;
        emptyEl.hidden = !isEmpty;
        clearButton.hidden = isEmpty;
    }

    // 개별 삭제: 데이터는 즉시 지우고, 화면에서는 접히는 애니메이션 뒤에 제거한다.
    function removeItem(id, wrapper) {
        items = items.filter(item => item.id !== id);
        clearButton.hidden = items.length === 0;
        wrapper.style.maxHeight = `${wrapper.offsetHeight}px`;
        void wrapper.offsetHeight;
        wrapper.classList.add("collapsing");
        setTimeout(() => {
            wrapper.remove();
            updateEmptyState();
        }, NOTIFICATION_REMOVE_MS + 20);
    }

    function clearAll() {
        if (!items.length) return;
        items = [];
        clearButton.hidden = true;
        [...listEl.children].forEach((wrapper, index) => {
            const card = wrapper.firstElementChild;
            card.classList.add("animating");
            card.style.transform = `translateX(${index % 2 ? "" : "-"}${panelEl.clientWidth}px)`;
            card.style.opacity = "0";
        });
        setTimeout(() => {
            listEl.innerHTML = "";
            updateEmptyState();
        }, NOTIFICATION_REMOVE_MS + 20);
    }

    // 카드 좌우 스와이프로 삭제. 세로로 먼저 움직이면 패널 닫기(panel-gesture.js)에 맡긴다.
    function bindSwipe(card, wrapper, id) {
        let start = null;

        card.addEventListener("pointerdown", event => {
            if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
            start = { id: event.pointerId, x: event.clientX, y: event.clientY, t: performance.now(), mode: null, vx: 0, lastX: event.clientX, lastT: performance.now() };
            card.classList.remove("animating");
            window.addEventListener("pointermove", onMove);
            window.addEventListener("pointerup", onUp);
            window.addEventListener("pointercancel", onCancel);
        });

        function onMove(event) {
            if (!start || event.pointerId !== start.id) return;
            const dx = event.clientX - start.x;
            const dy = event.clientY - start.y;
            if (!start.mode) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) < NOTIFICATION_AXIS_LOCK_DISTANCE) return;
                start.mode = Math.abs(dx) > Math.abs(dy) ? "swipe" : "ignore";
            }
            const now = performance.now();
            if (now - start.lastT > 0) start.vx = (event.clientX - start.lastX) / (now - start.lastT);
            start.lastX = event.clientX;
            start.lastT = now;
            if (start.mode !== "swipe") return;
            const width = card.offsetWidth || 1;
            card.style.transform = `translateX(${dx}px)`;
            card.style.opacity = String(Math.max(0.2, 1 - Math.abs(dx) / (width * 1.1)));
        }

        function finish(event, cancelled) {
            if (!start || event.pointerId !== start.id) return;
            const dx = event.clientX - start.x;
            const mode = start.mode;
            const vx = start.vx;
            start = null;
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onCancel);
            if (mode !== "swipe") return;

            const width = card.offsetWidth || 1;
            const dismisses = !cancelled && (Math.abs(dx) >= width * NOTIFICATION_DISMISS_DISTANCE_RATIO ||
                (Math.abs(vx) >= NOTIFICATION_FLING_VELOCITY && Math.sign(vx) === Math.sign(dx)));
            card.classList.add("animating");
            if (dismisses) {
                const direction = dx < 0 ? -1 : 1;
                card.style.transform = `translateX(${direction * width}px)`;
                card.style.opacity = "0";
                removeItem(id, wrapper);
            } else {
                card.style.transform = "";
                card.style.opacity = "";
            }
        }
        const onUp = event => finish(event, false);
        const onCancel = event => finish(event, true);
    }

    clearButton.addEventListener("click", clearAll);
    PanelGesture.register("notification", { el: panelEl });
    render();

    return { render, count: () => items.length };
})();
