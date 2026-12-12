export function getUploadAuthorization(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const adminToken = window.localStorage.getItem("ftctv_admin_session");
    if (adminToken) return `Bearer ${adminToken}`;
    const userToken = JSON.parse(window.localStorage.getItem("ftctv_user_session") || "null")?.token;
    return typeof userToken === "string" && userToken ? `Bearer ${userToken}` : undefined;
  } catch {
    return undefined;
  }
}
