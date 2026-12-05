function updateClock() {
    const now = new Date();

    // 12시간제 (v0.5.0): 큰 시계는 "3:45", 상태바는 갤럭시처럼 "오후 3:45"
    const hours24 = now.getHours();
    const hours12 = hours24 % 12 || 12;
    const time = `${hours12}:${String(now.getMinutes()).padStart(2, "0")}`;
    const statusTime = `${hours24 < 12 ? "오전" : "오후"} ${time}`;

    const date = now.toLocaleDateString("ko-KR", {
        month: "long",
        day: "numeric",
        weekday: "long"
    });

    document.getElementById("lock-clock").textContent = time;
    document.getElementById("home-clock").textContent = time;
    document.getElementById("status-time").textContent = statusTime;
    document.getElementById("lock-date").textContent = date;
    document.getElementById("home-date").textContent = date;
    // v0.6.0: 알림 패널 헤더의 큰 시계와 날짜
    document.getElementById("notif-clock").textContent = time;
    document.getElementById("notif-date").textContent = date;

    updateClockIcons(now);
}

// 홈 화면과 앱 서랍의 시계 아이콘 바늘을 현재 시각에 맞춤
function updateClockIcons(now) {
    const hour = now.getHours() % 12;
    const minute = now.getMinutes();
    const second = now.getSeconds();

    const hourDeg = hour * 30 + minute * 0.5;
    const minuteDeg = minute * 6 + second * 0.1;

    document.querySelectorAll(".hand-hour").forEach((el) => {
        el.setAttribute("transform", `rotate(${hourDeg} 12 12)`);
    });
    document.querySelectorAll(".hand-minute").forEach((el) => {
        el.setAttribute("transform", `rotate(${minuteDeg} 12 12)`);
    });
}

updateClock();
setInterval(updateClock, 1000);
