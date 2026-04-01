import "server-only";
import { fetchAccessToken } from "hume";

export async function getAccessToken(): Promise<string | null> {
  const apiKey = process.env.HUME_API_KEY;
  const secretKey = process.env.HUME_SECRET_KEY;

  if (!apiKey || !secretKey) {
    return null;
  }

  try {
    return await fetchAccessToken({ apiKey: apiKey.trim(), secretKey: secretKey.trim() });
  } catch {
    console.error("Failed to fetch Hume access token");
    return null;
  }
}
