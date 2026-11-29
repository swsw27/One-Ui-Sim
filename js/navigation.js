const device = document.getElementById("device");
const lockScreen = document.getElementById("lock-screen");
const homeScreen = document.getElementById("home-screen");
const drawer = document.getElementById("app-drawer");
const lockContent = lockScreen.querySelector(".lock-content");
const UNLOCK_DISTANCE = 100;
const DOWN_TOLERANCE = 20;

function isLocked() { return lockScreen.classList.contains("active"); }
function unlockDevice() {
    resetLockContent();
    lockScreen.classList.remove("active");
    homeScreen.classList.add("active");
    device.classList.remove("locked");
}
function openDrawer() { drawer.classList.add("open"); }
function closeDrawer() { drawer.classList.remove("open"); }
function onRecentsButton() { if (!isLocked()) showRecents(); }
function onHomeButton() { if (isLocked()) return; returnHome(); }
function onBackButton() {
    if (isLocked()) return;
    if (backgroundDialog && !backgroundDialog.hidden) { backgroundDialog.hidden = true; return; }
    if (drawer.classList.contains("open")) { closeDrawer(); return; }
    if (recentsScreen.classList.contains("active")) { if (activeAppId) resumeApp(activeAppId); else returnHome(); return; }
    if (appScreen.classList.contains("active")) { returnHome(); return; }
}
document.getElementById("nav-recents").addEventListener("click", onRecentsButton);
document.getElementById("nav-home").addEventListener("click", onHomeButton);
document.getElementById("nav-back").addEventListener("click", onBackButton);
let lockStart = null;
function resetLockContent() { lockContent.style.transition = "transform 0.25s ease, opacity 0.25s ease"; lockContent.style.transform = ""; lockContent.style.opacity = ""; }
function getLockDelta(e) { return { dx:e.clientX-lockStart.x, dy:e.clientY-lockStart.y }; }
function isDownGesture(dy) { return dy > DOWN_TOLERANCE; }
lockScreen.addEventListener("pointerdown", e => { if (!isLocked()) return; lockStart={x:e.clientX,y:e.clientY}; lockScreen.setPointerCapture(e.pointerId); lockContent.style.transition="none"; });
lockScreen.addEventListener("pointermove", e => { if (!lockStart) return; const {dx,dy}=getLockDelta(e); if (isDownGesture(dy)) { lockContent.style.transform=""; lockContent.style.opacity=""; return; } const moveY=Math.min(0,dy); const progress=Math.min(1,Math.hypot(dx,moveY)/UNLOCK_DISTANCE); lockContent.style.transform=`translate(${dx}px, ${moveY}px)`; lockContent.style.opacity=String(1-progress*.6); });
function endLockDrag(e) { if (!lockStart) return; const {dx,dy}=getLockDelta(e); lockStart=null; const distance=Math.hypot(dx,Math.min(0,dy)); if (!isDownGesture(dy)&&distance>=UNLOCK_DISTANCE) unlockDevice(); else resetLockContent(); }
lockScreen.addEventListener("pointerup",endLockDrag); lockScreen.addEventListener("pointercancel",endLockDrag);
document.getElementById("app-drawer-button").addEventListener("click",openDrawer);
document.getElementById("close-drawer").addEventListener("click",closeDrawer);
let startY=0;
document.addEventListener("touchstart",e=>{if(e.touches.length===1)startY=e.touches[0].clientY;},{passive:true});
document.addEventListener("touchend",e=>{if(!e.changedTouches.length||!homeScreen.classList.contains("active")||drawer.classList.contains("open"))return; if(startY-e.changedTouches[0].clientY>=70)openDrawer();},{passive:true});
let mouseStartY=null;
document.addEventListener("pointerdown",e=>{if(e.pointerType!=="mouse"||e.button!==0||!homeScreen.classList.contains("active"))return;mouseStartY=e.clientY;});
document.addEventListener("pointerup",e=>{if(e.pointerType!=="mouse"||mouseStartY===null)return;const d=mouseStartY-e.clientY;mouseStartY=null;if(homeScreen.classList.contains("active")&&!drawer.classList.contains("open")&&d>=70)openDrawer();});
document.addEventListener("keydown",e=>{if(e.key==="Escape")onBackButton();});
