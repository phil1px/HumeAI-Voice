import { getAccessToken } from "@/lib/hume/getAccessToken";
import { VoiceChatProvider } from "@/components/VoiceChat/VoiceChatProvider";

export default async function Home() {
  const accessToken = await getAccessToken();

  return <VoiceChatProvider accessToken={accessToken} />;
}
