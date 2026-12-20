import React from "react";
import ReactDOM from "react-dom/client";
import axios from "axios";
import { platformAxiosAdapter } from "./platform/network";
import "./styles/index.css";
import "./styles/web-responsive.css";
import {isWebBrowser, usesResponsiveLayout} from './platform/deviceLayout';
import App from "./App";
import "./styles/windows.css";
import "./styles/glass.css";
import "./styles/ambient.css";
import "./styles/controls.css";
import "./styles/motion.css";
import { modes, setMotion, type MotionMode } from "./lib/motion";
import { installVegaLog } from "./lib/logging/vegaLog";
import {installTvHost} from './platform/tvHost';
import {initializeUiScale} from './lib/uiScale';

// First, so startup errors reach the exportable log file.
const savedMotion = localStorage.getItem("vegaMotion");
setMotion(savedMotion && Object.prototype.hasOwnProperty.call(modes, savedMotion) ? savedMotion as MotionMode : "Cinematic");
installVegaLog();
installTvHost();
document.documentElement.dataset.transparency = localStorage.getItem("vegaTransparency") ?? "on";
document.documentElement.classList.toggle('web-app', usesResponsiveLayout());
if (isWebBrowser()) {
  const desktop = window.matchMedia('(min-width: 761px)');
  const syncLayout = () => document.body.classList.toggle('desktop-web', desktop.matches);
  syncLayout();
  desktop.addEventListener('change', syncLayout);
}
initializeUiScale();

// The current host supplies HTTP access; direct browser requests remain available.
axios.defaults.adapter = platformAxiosAdapter;

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
