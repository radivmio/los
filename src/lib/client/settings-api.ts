import type { WorkspaceSettings, WorkspaceSettingsDraft } from "../domain/settings";
import { request } from "./api-client";

export { ApiError } from "./api-client";

export async function updateSettingsRequest(
  input: WorkspaceSettingsDraft,
): Promise<WorkspaceSettings> {
  const body = await request<{ settings: WorkspaceSettings }>("/api/settings", {
    method: "PUT",
    body: JSON.stringify(input),
  });
  return body.settings;
}
