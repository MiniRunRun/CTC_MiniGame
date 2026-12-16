// App entry point: mounts the React app into #root in index.html.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import { applyScheme } from "./play/scheme";

applyScheme(); // ?scheme=…: a colour scheme to try (preview only)

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
