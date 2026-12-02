import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import "./terminal.css";

const container = document.getElementById("root");
if (!container) throw new Error("ShotLog needs a root element to render.");

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
