import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { profileComponent } from "./dev/Profiler";
import "./styles.css";
import "./monitor";
import "./sync/sync";
const ProfiledApp = profileComponent("App", App);
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ProfiledApp />
  </React.StrictMode>,
);
