// T-25 RUN A (LLMTELEMET-296): Settings page — port of the legacy settings
// section (dashboard.html:259-373). The current numbers come from the SAME
// config file the collectors read (readConfig), profiles come from the
// analytics artifact; the interactive cards live in the client component.
import "../../styles/settings-view.css";

import { loadAnalyticsData } from "@/lib/health/load";
import { configPath, current, tilde } from "@/lib/api/settings";
import { APP_BUILD, APP_VERSION } from "@/lib/version";
import SettingsView from "@/components/settings/SettingsView";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  let values: Record<string, number> = {};
  let configFile = "";
  try {
    values = current();
    configFile = tilde(configPath()).replace(/^.*[/\\]/, "");
  } catch {
    values = {};
  }
  const analytics = await loadAnalyticsData().catch(() => null);
  const profiles = Object.keys(analytics?.profiles ?? {}).filter((n) => n !== "All");

  return (
    <SettingsView
      values={values}
      configFile={configFile}
      profiles={profiles}
      appVersion={APP_VERSION}
      appBuild={APP_BUILD}
    />
  );
}
