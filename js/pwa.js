// v0.10.0 PWA 등록: 서비스 워커(sw.js)를 등록해 오프라인에서도 열리고 설치할 수 있게 한다.
// 서비스 워커는 HTTPS 또는 localhost 에서만 동작한다. 그 밖의 환경에서는 조용히 건너뛴다.
(() => {
    if (!("serviceWorker" in navigator)) return;
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js", { scope: "./" })
            .then(registration => console.log("One UI Sim PWA ready", registration.scope))
            .catch(error => console.warn("One UI Sim PWA 등록 실패:", error));
    });
})();
