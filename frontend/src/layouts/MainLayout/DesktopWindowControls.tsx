import { useEffect, useState } from "react";
import { Box, IconButton, Tooltip } from "@mui/material";
import { Close, Remove, Fullscreen, FullscreenExit } from "@mui/icons-material";

interface DesktopWindowBridge {
  minimize(): Promise<void>;
  toggleFullscreen(): Promise<void>;
  isFullscreen(): Promise<boolean>;
  requestClose(): Promise<void>;
  confirmClose(): Promise<void>;
  onFullscreenChange(callback: (fullscreen: boolean) => void): () => void;
  onCloseRequested(callback: () => void): () => void;
}

declare global {
  interface Window { posDesktop?: DesktopWindowBridge }
}

export default function DesktopWindowControls({ language }: { language: "EN" | "SI" }) {
  const desktop = window.posDesktop;
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    if (!desktop) return;
    let active = true;
    const unsubscribe = desktop.onFullscreenChange(value => { if (active) setFullscreen(value); });
    void desktop.isFullscreen().then(value => { if (active) setFullscreen(value); }).catch(console.error);
    return () => { active = false; unsubscribe(); };
  }, [desktop]);
  if (!desktop) return null;
  const si = language === "SI";
  const actions = [
    { label: si ? "අවම කරන්න" : "Minimize", icon: <Remove />, run: () => desktop.minimize() },
    { label: fullscreen ? (si ? "පූර්ණ තිරයෙන් ඉවත් වන්න" : "Exit fullscreen") : (si ? "පූර්ණ තිරය" : "Fullscreen"), icon: fullscreen ? <FullscreenExit /> : <Fullscreen />, run: () => desktop.toggleFullscreen() },
    { label: si ? "වසන්න" : "Close", icon: <Close />, run: () => desktop.requestClose() },
  ];
  return (
    <Box role="group" aria-label={si ? "කවුළු පාලක" : "Window controls"} sx={{
      display: "flex", flexShrink: 0, alignItems: "center", gap: .25,
      borderLeft: "1px solid rgba(54,74,82,.15)", pl: .5, WebkitAppRegion: "no-drag",
    }}>
      {actions.map((action, index) => (
        <Tooltip key={index} title={action.label} arrow>
          <IconButton aria-label={action.label} size="small" onClick={() => { void action.run().catch(console.error); }}
            sx={{ width: 34, height: 34, borderRadius: 0.5, color: "inherit",
              "& .MuiSvgIcon-root": { fontSize: 21 },
              "&:hover": index === 2 ? { bgcolor: "#b42318", color: "#fff" } : { bgcolor: "rgba(0,69,53,.10)" },
            }}>{action.icon}</IconButton>
        </Tooltip>
      ))}
    </Box>
  );
}
