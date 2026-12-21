import { definePlugin } from "@decky/api";
import { Router, staticClasses } from "@decky/ui";
import { FaFan } from "react-icons/fa";
import { setActiveApp } from "./backend";
import { FanPanel } from "./components/FanPanel";

const DEFAULT_APP_ID = "0";
const APP_POLL_MS = 1500;

export default definePlugin(() => {
  let lastAppId = "";

  const syncActiveApp = () => {
    try {
      const runningApp = Router.MainRunningApp;
      const appId = runningApp?.appid ? String(runningApp.appid) : DEFAULT_APP_ID;
      const appName = runningApp?.display_name
        ? String(runningApp.display_name)
        : "Default";
      if (appId !== lastAppId) {
        lastAppId = appId;
        setActiveApp(appId, appName).catch(() => {});
      }
    } catch {
      // Ignore if Steam Router isn't ready yet
    }
  };

  syncActiveApp();
  const appPollTimer = window.setInterval(syncActiveApp, APP_POLL_MS);

  return {
    name: "WM3FanControl",
    titleView: <div className={staticClasses.Title}>WM3FanControl</div>,
    content: <FanPanel />,
    icon: <FaFan />,
    onDismount() {
      window.clearInterval(appPollTimer);
    },
  };
});
