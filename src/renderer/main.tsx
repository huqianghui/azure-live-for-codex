import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Capsule } from "./Capsule";
import { Overlay } from "./Overlay";
import "./styles.css";

const isCapsule = location.hash === "#capsule";
const isOverlay = location.hash === "#overlay";
document.documentElement.classList.toggle("capsule-window", isCapsule || isOverlay);
createRoot(document.getElementById("root")!).render(isOverlay ? <Overlay /> : isCapsule ? <Capsule /> : <App />);
