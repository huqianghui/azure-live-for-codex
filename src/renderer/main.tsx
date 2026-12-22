import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Capsule } from "./Capsule";
import "./styles.css";

const isCapsule = location.hash === "#capsule";
document.documentElement.classList.toggle("capsule-window", isCapsule);
createRoot(document.getElementById("root")!).render(isCapsule ? <Capsule /> : <App />);
