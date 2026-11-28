import { createRoot } from "react-dom/client";
import Home from "./app/page";
createRoot(document.getElementById("app")!).render(<Home/>);
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").then(() => navigator.serviceWorker.ready)
    .then(() => window.dispatchEvent(new Event("offline-ready")))
    .catch(() => { /* The online app can still store and export records. */ });
}
