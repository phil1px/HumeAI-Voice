"use client";

import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import type { VoiceContextType } from "./VoiceChatProvider";
import { VideoHead, type VideoClip } from "@/components/VideoHead/VideoHead";
import { AudioReactiveOverlay } from "@/components/AudioReactiveOverlay/AudioReactiveOverlay";
import { useSDKAudioAnalysis } from "@/hooks/useSDKAudioAnalysis";
import { useConversation, type Message } from "@/hooks/useConversation";
import { usePendingActions } from "@/hooks/usePendingActions";
import { useChatState } from "@/components/ChatWidget/useChatState";
import { ChatPanel } from "@/components/ChatPanel/ChatPanel";
import { ControlBar } from "./ControlBar";
import { Captions } from "./Captions";
import { TranscriptArea } from "./TranscriptArea";
import { VoiceCommandsInfo } from "./VoiceCommandsInfo";
import { SuggestionChips } from "./SuggestionChips";
import { RotatingSubtitle } from "./RotatingSubtitle";
import { CaseStudyWindow } from "@/components/CaseStudyWindow/CaseStudyWindow";
import { YouTubeWindow, extractYouTubeId } from "@/components/YouTubeWindow/YouTubeWindow";
import { MemoryGraphWindow } from "@/components/MemoryGraphWindow/MemoryGraphWindow";

const PROXY_URL = process.env.NEXT_PUBLIC_PROXY_URL ?? "";
const HUME_CONFIG_ID = process.env.NEXT_PUBLIC_HUME_CONFIG_ID ?? "";

function getOrCreateUserId(): string {
  if (typeof window === "undefined") return "anonymous";
  const KEY = "clintos-user-id";
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = `user-${crypto.randomUUID()}`;
    localStorage.setItem(KEY, id);
  }
  return id;
}

const SCENE_TO_CLIP: Record<string, VideoClip> = {
  farming: "scene-farming",
  horror: "scene-horror",
};

function getVideoClip(
  chatState: string,
  tone?: string,
  scene?: string | null
): VideoClip {
  switch (chatState) {
    case "thinking":
      return "thinking";
    case "speaking":
      if (scene && SCENE_TO_CLIP[scene]) return SCENE_TO_CLIP[scene];
      if (tone === "laughing" || tone === "humorous") return "laughing";
      if (tone === "excited" || tone === "passionate") return "talking-excited";
      return "talking-neutral";
    default:
      return "idle";
  }
}

interface VoiceChatProps {
  voice: VoiceContextType | null;
  accessToken: string | null;
}

export function VoiceChat({ voice, accessToken }: VoiceChatProps) {
  const [isActive, setIsActive] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true); // On by default like RyBot
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [currentTone, setCurrentTone] = useState<string>("neutral");
  const [currentScene, setCurrentScene] = useState<string | null>(null);
  const [greetingMessage, setGreetingMessage] = useState<Message | null>(null);
  // Track how many messages are ready to show in captions
  // Assistant messages are only revealed when their audio is loaded
  const [visibleMessageCount, setVisibleMessageCount] = useState(0);
  const [openCaseStudies, setOpenCaseStudies] = useState<Array<{ id: string; slug: string; title: string }>>([]);
  const [openYouTubeVideos, setOpenYouTubeVideos] = useState<Array<{ id: string; videoId: string; title: string }>>([]);
  const [showMemoryGraph, setShowMemoryGraph] = useState(false);
  const [currentAudioDuration, setCurrentAudioDuration] = useState<number | undefined>(undefined);
  const [currentPlaybackRate, setCurrentPlaybackRate] = useState(1.0);
  /** Non-null when EVI has a detectable problem (mic blocked, socket dropped, etc.) */
  const [eviError, setEviError] = useState<"mic-denied" | "disconnected" | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  /** Latest micFft stored in a ref so timer callbacks always read a fresh value */
  const micFftRef = useRef<number[]>([]);
  const micCheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Session ID for pending actions polling.
  // Must match what the proxy uses. When EVI calls /chat/completions,
  // Hume doesn't forward custom headers, so the proxy defaults to "evi-default".
  // We use the same ID here so polls retrieve the stored metadata.
  const sessionIdRef = useRef("evi-default");

  const openCaseStudy = useCallback((slug: string, title: string) => {
    setOpenCaseStudies((prev) => {
      if (prev.some((cs) => cs.slug === slug)) return prev;
      return [...prev, { id: `cs-${slug}`, slug, title }];
    });
  }, []);

  const closeCaseStudy = useCallback((id: string) => {
    setOpenCaseStudies((prev) => prev.filter((cs) => cs.id !== id));
  }, []);

  const openYouTubeVideo = useCallback((videoId: string, title: string) => {
    setOpenYouTubeVideos((prev) => {
      if (prev.some((v) => v.videoId === videoId)) return prev;
      return [...prev, { id: `yt-${videoId}`, videoId, title }];
    });
  }, []);

  const closeYouTubeVideo = useCallback((id: string) => {
    setOpenYouTubeVideos((prev) => prev.filter((v) => v.id !== id));
  }, []);

  const handleOpenYouTube = useCallback((url: string, title: string) => {
    const videoId = extractYouTubeId(url);
    if (videoId) {
      openYouTubeVideo(videoId, title);
    }
  }, [openYouTubeVideo]);

  const hasEVI = !!voice;
  const [voiceMode, setVoiceMode] = useState(false);
  const greetingActiveRef = useRef(false);
  // Skip EVI assistant messages that arrive before any user message — these are EVI's auto-greeting
  const hasUserSpokenRef = useRef(false);

  // Attachments from EVI poll responses, keyed by assistant message index
  const [eviAttachments, setEviAttachments] = useState<Map<number, import("@/lib/schemas/response").Attachment[]>>(new Map());

  // Queue an initial message to send once EVI socket opens
  const pendingMessageRef = useRef<string | null>(null);

  const { state, startThinking, startSpeaking, goIdle } = useChatState();

  // Text fallback
  const {
    messages: textMessages,
    isLoading,
    lastResponse,
    sendMessage: sendTextMessage,
    cancelMessage,
    resetConversation,
  } = useConversation();

  // FFT adapter for AudioReactiveOverlay
  const fftData = voice?.fft ?? [];
  const micFftData = voice?.micFft ?? [];
  // Keep ref current so timer/async callbacks always read the latest FFT data
  micFftRef.current = micFftData;
  const analysis = useSDKAudioAnalysis(fftData);
  const isPlaying = voice?.isPlaying ?? false;

  // Pending actions polling
  const { poll: pollActions } = usePendingActions(PROXY_URL);

  // Map SDK messages to our Message format, merging in polled attachments
  const voiceMessages = useMemo<Message[]>(() => {
    if (!voice) return [];
    let assistantIdx = 0;
    let seenUserMessage = false;
    return voice.messages
      .filter((m) => {
        if (m.type === "user_message") {
          seenUserMessage = true;
          hasUserSpokenRef.current = true;
          const um = m as { interim?: boolean };
          return !um.interim;
        }
        if (m.type === "assistant_message") {
          // Skip ALL assistant messages that arrive before the first user message —
          // these are EVI's auto-generated greeting which duplicates our canned greeting
          if (!seenUserMessage && !hasUserSpokenRef.current) {
            return false;
          }
          return true;
        }
        return false;
      })
      .map((m) => {
        const msg: Message = {
          role:
            m.type === "user_message"
              ? ("user" as const)
              : ("assistant" as const),
          content:
            "message" in m && m.message && typeof m.message === "object" && "content" in m.message
              ? String((m.message as { content?: string }).content ?? "")
              : "",
        };
        // Merge polled attachments for assistant messages
        if (m.type === "assistant_message") {
          const atts = eviAttachments.get(assistantIdx);
          if (atts?.length) {
            msg.attachments = atts;
          }
          assistantIdx++;
        }
        return msg;
      })
      .filter((m) => m.content.length > 0);
  }, [voice?.messages, eviAttachments]);

  // Merge voice messages (from EVI speech) and text messages (from chips/typing)
  // Both sources can be active simultaneously
  const baseMessages = useMemo(() => {
    const msgs = !voiceMode ? textMessages : [...textMessages, ...voiceMessages];
    // Debug: log messages with attachments
    const withAttachments = msgs.filter(m => m.attachments?.length);
    if (withAttachments.length > 0) {
      console.log("[VoiceChat] Messages with attachments:", withAttachments.length, withAttachments.map(m => m.attachments));
    }
    return msgs;
  }, [voiceMode, textMessages, voiceMessages]);
  // Prepend the instant greeting if it exists and isn't already in the messages
  const allMessages = useMemo(() => {
    if (!greetingMessage) return baseMessages;
    if (baseMessages.length > 0 && baseMessages[0].content === greetingMessage.content) {
      return baseMessages;
    }
    return [greetingMessage, ...baseMessages];
  }, [greetingMessage, baseMessages]);

  // Auto-reveal messages in captions:
  // - User messages: always revealed immediately
  // - Assistant messages in voice mode: revealed immediately (SDK handles audio)
  // - Assistant messages in text mode: held until TTS audio is loaded (set by response handler)
  // Flush memories on page unload
  useEffect(() => {
    if (!PROXY_URL) return;
    const handleUnload = () => {
      const sid = sessionIdRef.current;
      navigator.sendBeacon(
        `${PROXY_URL}/session/${encodeURIComponent(sid)}/end`
      );
    };
    window.addEventListener("beforeunload", handleUnload);
    return () => window.removeEventListener("beforeunload", handleUnload);
  }, []);

  useEffect(() => {
    if (allMessages.length > visibleMessageCount) {
      const nextMsg = allMessages[visibleMessageCount];
      if (nextMsg) {
        if (nextMsg.role === "user") {
          // User messages always show immediately
          setVisibleMessageCount(allMessages.length);
        } else if (voiceMode && !greetingActiveRef.current) {
          // Only auto-reveal EVI assistant messages (SDK plays their audio).
          // Text-pipeline responses (from typed/clicked messages) must wait for
          // TTS audio to load — the TTS handler calls setVisibleMessageCount when ready.
          const isEVIMessage = voiceMessages.some(
            (vm) => vm.content === nextMsg.content && vm.content.length > 0
          );
          if (isEVIMessage) {
            setVisibleMessageCount(allMessages.length);
          }
        }
        // In text fallback mode, assistant messages are revealed by the TTS handler
      }
    }
  }, [allMessages, visibleMessageCount, voiceMode, voiceMessages]);

  // Messages visible in captions (assistant messages held until audio ready)
  const messages = allMessages;
  const captionMessages = useMemo(
    () => allMessages.slice(0, visibleMessageCount),
    [allMessages, visibleMessageCount]
  );

  // Poll pending actions when new assistant message arrives
  const lastAssistantCountRef = useRef(0);
  useEffect(() => {
    if (!voiceMode || !voice || !PROXY_URL) return;

    const assistantCount = voice.messages.filter(
      (m) => m.type === "assistant_message"
    ).length;

    if (assistantCount > lastAssistantCountRef.current) {
      lastAssistantCountRef.current = assistantCount;

      // Got a response — clear the fallback tracker and timeout
      eviSentMessageRef.current = null;
      if (connectionTimeoutRef.current) {
        clearTimeout(connectionTimeoutRef.current);
        connectionTimeoutRef.current = null;
      }

      console.log("[VoiceChat] Polling pending actions for session:", sessionIdRef.current, "assistantCount:", assistantCount);
      pollActions(sessionIdRef.current).then(({ metadata, actions }) => {
        console.log("[VoiceChat] Poll result — metadata:", metadata, "actions:", actions);
        if (metadata) {
          setCurrentTone(metadata.tone);
          setCurrentScene(metadata.scene);

          // Store attachments for this assistant message and auto-open windows
          if (metadata.attachments?.length) {
            console.log("[VoiceChat] Storing attachments for assistant msg", assistantCount - 1, ":", metadata.attachments);
            const typedAtts = metadata.attachments as import("@/lib/schemas/response").Attachment[];
            setEviAttachments((prev) => {
              const next = new Map(prev);
              next.set(assistantCount - 1, typedAtts);
              return next;
            });
            for (const att of typedAtts) {
              if (att.type === "case_study" && CASE_STUDY_TITLES[att.url]) {
                openCaseStudy(att.url, CASE_STUDY_TITLES[att.url]);
              } else if (att.type === "youtube") {
                const vid = extractYouTubeId(att.url);
                if (vid) openYouTubeVideo(vid, att.title ?? "Video");
              }
            }
          }
        }
        for (const action of actions) {
          executeUIAction(action);
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice?.messages, voiceMode, pollActions]);

  // Chat state: track speaking via SDK isPlaying
  // Skip during greeting — the greeting manages its own speaking state
  useEffect(() => {
    if (!voiceMode || greetingActiveRef.current) return;
    if (isPlaying) {
      startSpeaking();
    } else if (state === "speaking" && !audioRef.current) {
      // Only go idle when EVI stops playing. If our own TTS (audioRef) is active,
      // let the TTS playback promise call goIdle() when it actually finishes.
      goIdle();
    }
  }, [isPlaying, voiceMode, state, startSpeaking, goIdle]);

  // Chat state: detect "thinking" when user message count increases
  const lastUserCountRef = useRef(0);
  useEffect(() => {
    if (!voiceMode || !voice) return;

    const userCount = voice.messages.filter(
      (m) => m.type === "user_message"
    ).length;

    if (userCount > lastUserCountRef.current) {
      lastUserCountRef.current = userCount;
      startThinking();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice?.messages, voiceMode, startThinking]);

  // Case study title map (must match proxy allowlist)
  const CASE_STUDY_TITLES: Record<string, string> = {
    "transient-labs-the-lab": "Transient Labs — The Lab",
    "united-masters-wallet": "UnitedMasters — Wallet",
    "united-masters-subscriptions": "UnitedMasters — Subscriptions",
  };

  // Execute UI actions — strict allowlist only, no external navigation
  const executeUIAction = useCallback(
    (action: { action: string; target: string | null }) => {
      switch (action.action) {
        case "open_memory_graph":
          setShowMemoryGraph(true);
          break;
        case "open_video_sub7":
          openYouTubeVideo("stDz7XEsl5U", "subseven");
          break;
        case "open_case_study": {
          const slug = action.target;
          if (slug && CASE_STUDY_TITLES[slug]) {
            openCaseStudy(slug, CASE_STUDY_TITLES[slug]);
          }
          break;
        }
        case "open_all_case_studies":
          Object.entries(CASE_STUDY_TITLES).forEach(([slug, title]) => {
            openCaseStudy(slug, title);
          });
          break;
        case "close_window":
          switch (action.target) {
            case "memory_graph":
              setShowMemoryGraph(false);
              break;
            case "all_case_studies":
              setOpenCaseStudies([]);
              break;
            case "all_videos":
              setOpenYouTubeVideos([]);
              break;
            case "all":
              setShowMemoryGraph(false);
              setOpenCaseStudies([]);
              setOpenYouTubeVideos([]);
              break;
          }
          break;
        case "open_chat":
          setPanelOpen(true);
          break;
        case "close_chat":
          setPanelOpen(false);
          break;
        case "end_call":
          handleEndChat();
          break;
        default:
          console.warn("[VoiceChat] Disallowed or unknown UI action blocked:", action.action);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [openCaseStudy, openYouTubeVideo]
  );

  // Track which text response we've already handled
  const handledResponseRef = useRef<object | null>(null);

  // Handle text response arrival — speak via Hume TTS
  // Runs for ALL text pipeline responses (even when voiceMode is true,
  // since typed/clicked messages always go through the text pipeline)
  useEffect(() => {
    if (!lastResponse || isLoading) return;
    if (handledResponseRef.current === lastResponse) return;
    handledResponseRef.current = lastResponse;

    console.log("[VoiceChat] Text response received — attachments:", lastResponse.attachments);

    if (lastResponse.tone) setCurrentTone(lastResponse.tone);
    if (lastResponse.scene !== undefined)
      setCurrentScene(lastResponse.scene ?? null);

    // Execute validated UI action from text pipeline
    if (lastResponse.ui_action) {
      executeUIAction(lastResponse.ui_action);
    }

    const replyText = lastResponse.reply_text;

    // Collect attachment windows to open once the response is fully delivered
    const openAttachmentWindows = () => {
      for (const att of lastResponse.attachments ?? []) {
        if (att.type === "case_study" && CASE_STUDY_TITLES[att.url]) {
          openCaseStudy(att.url, CASE_STUDY_TITLES[att.url]);
        } else if (att.type === "youtube") {
          const vid = extractYouTubeId(att.url);
          if (vid) openYouTubeVideo(vid, att.title ?? "Video");
        }
      }
    };

    // Keep thinking state while TTS audio loads
    startThinking();

    // Fetch Hume TTS audio, preload it fully, then fire video + captions + audio in sync
    if (replyText) {
      fetchHumeAudio(replyText).then(async (audioData) => {
        if (audioData) {
          // Preload audio completely before starting anything
          const preloaded = await preloadAudio(audioData.audio, audioData.format);
          if (preloaded) {
            // Sync video playback rate to speech pace
            const BASELINE_CHARS_PER_SEC = 15;
            const charsPerSec = replyText.length / preloaded.duration;
            const rate = Math.max(0.75, Math.min(1.5, charsPerSec / BASELINE_CHARS_PER_SEC));
            setCurrentPlaybackRate(rate);

            // Fire all three simultaneously:
            setCurrentAudioDuration(preloaded.duration); // 1. Set duration for typewriter sync
            setVisibleMessageCount(allMessages.length + 1); // 2. Reveal caption (typewriter starts)
            startSpeaking(); // 3. Switch video to talking
            // 4. Play audio — open attachment windows after TTS finishes (response fully delivered)
            playPreloadedAudio(preloaded.audio).then(() => { goIdle(); setCurrentPlaybackRate(1.0); openAttachmentWindows(); });
          } else {
            setVisibleMessageCount(allMessages.length + 1);
            startSpeaking();
            setTimeout(() => { goIdle(); openAttachmentWindows(); }, 2000);
          }
        } else {
          setVisibleMessageCount(allMessages.length + 1);
          startSpeaking();
          setTimeout(() => { goIdle(); openAttachmentWindows(); }, 2000);
        }
      });
    } else {
      setVisibleMessageCount(allMessages.length + 1);
      startSpeaking();
      setTimeout(() => { goIdle(); openAttachmentWindows(); }, 2000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastResponse, isLoading]);

  // Timer
  useEffect(() => {
    if (isActive) {
      setElapsedSeconds(0);
      timerRef.current = setInterval(() => {
        setElapsedSeconds((s) => s + 1);
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setElapsedSeconds(0);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isActive]);

  const hasConnectedRef = useRef(false);
  /** True once EVI status has reached "connected" — prevents false disconnect on initial setVoiceMode(true) */
  const wasEverConnectedRef = useRef(false);

  // Send queued message once EVI socket opens
  // Use status.value ('connected') as it's more reliable than readyState
  useEffect(() => {
    if (
      voice &&
      voice.status.value === "connected" &&
      pendingMessageRef.current
    ) {
      voice.sendUserInput(pendingMessageRef.current);
      pendingMessageRef.current = null;
      if (connectionTimeoutRef.current) {
        clearTimeout(connectionTimeoutRef.current);
        connectionTimeoutRef.current = null;
      }
      startThinking();
    }
  }, [voice?.status.value, voice, startThinking]);

  // Fallback: if EVI doesn't connect within 5s, switch to text mode
  const connectionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track the message we sent to EVI so we can fall back if no response comes
  const eviSentMessageRef = useRef<string | null>(null);

  /**
   * Fetch a fresh Hume access token right before connecting, along with the
   * server-side voice clone ID so it never leaks into the JS bundle.
   * The page-load token has a short TTL — refreshing here prevents silent auth failures
   * when the user takes time before clicking Chat.
   */
  const refreshAccessToken = useCallback(async (): Promise<{ token: string; voiceId: string | null }> => {
    try {
      const res = await fetch("/api/hume-token");
      if (res.ok) {
        const data = await res.json() as { token?: string; voiceId?: string | null };
        if (data.token) return { token: data.token, voiceId: data.voiceId ?? null };
      }
    } catch { /* fall through to page-load token */ }
    return { token: accessToken ?? "", voiceId: null };
  }, [accessToken]);

  const startVoiceWithFallback = useCallback(
    async (message: string) => {
      if (!voice || !accessToken) {
        // No EVI available — go straight to text
        setVoiceMode(false);
        startThinking();
        sendTextMessage(message);
        return;
      }

      setVoiceMode(true);
      pendingMessageRef.current = message;

      try {
        // Refresh token right before connecting — also retrieves the server-side voice clone ID
        const { token: freshToken, voiceId } = await refreshAccessToken();
        const connectOpts: Parameters<typeof voice.connect>[0] = {
          auth: { type: "accessToken", value: freshToken },
          // Override the config's voice with our own voice clone so EVI always speaks
          // in Clint's voice regardless of what voice the EVI config has assigned
          ...(voiceId ? { sessionSettings: { type: "session_settings" as const, voiceId } } : {}),
        };
        if (HUME_CONFIG_ID) connectOpts.configId = HUME_CONFIG_ID;
        await voice.connect(connectOpts);

        // Send pending message now that connection is established
        if (pendingMessageRef.current) {
          const msg = pendingMessageRef.current;
          voice.sendUserInput(msg);
          pendingMessageRef.current = null;
          eviSentMessageRef.current = msg; // Track for fallback
          startThinking();
        }
      } catch (err) {
        console.error("[VoiceChat] EVI connect failed:", err);
        // Connection failed — fall back to text immediately
        const msg = pendingMessageRef.current ?? message;
        pendingMessageRef.current = null;
        setVoiceMode(false);
        startThinking();
        sendTextMessage(msg);
        return;
      }

      // If no assistant response arrives within 8s of sending, fall back to text
      connectionTimeoutRef.current = setTimeout(() => {
        const sentMsg = eviSentMessageRef.current ?? pendingMessageRef.current;
        if (sentMsg) {
          console.warn("[VoiceChat] No EVI response, falling back to text");
          eviSentMessageRef.current = null;
          pendingMessageRef.current = null;
          setVoiceMode(false);
          voice.disconnect();
          startThinking();
          sendTextMessage(sentMsg);
        }
      }, 8000);
    },
    [voice, accessToken, refreshAccessToken, startThinking, sendTextMessage]
  );

  // Clear timeout when connection succeeds
  useEffect(() => {
    if (voice?.status.value === "connected" && connectionTimeoutRef.current) {
      clearTimeout(connectionTimeoutRef.current);
      connectionTimeoutRef.current = null;
    }
  }, [voice?.status.value]);

  // Track when EVI achieves a real connection so we can distinguish genuine disconnects
  // from the initial "disconnected" state that's present before connect() is called.
  useEffect(() => {
    if (voice?.status.value === "connected") {
      wasEverConnectedRef.current = true;
    }
  }, [voice?.status.value]);

  // Detect EVI disconnect/error while voiceMode is true — avoids phantom "Listening" state.
  // The SDK uses BOTH "disconnected" and "error" as terminal states; check both.
  // wasEverConnectedRef guards against false positives: immediately after setVoiceMode(true)
  // the React-rendered status can still be "disconnected" (before the WS open fires).
  useEffect(() => {
    if (!isActive || greetingActiveRef.current) return;
    const s = voice?.status.value;
    if ((s === "disconnected" || s === "error") && voiceMode && wasEverConnectedRef.current) {
      wasEverConnectedRef.current = false;
      console.warn("[VoiceChat] EVI status became", s, "— error:", voice?.error, "mic?", voice?.isMicrophoneError);
      setVoiceMode(false);
      setEviError(voice?.isMicrophoneError ? "mic-denied" : "disconnected");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice?.status.value, voiceMode, isActive]);

  // Also catch when voice.isError flips on — SDK sets this for socket/audio/mic failures
  // before the status necessarily transitions to "error"
  useEffect(() => {
    if (!voice?.isError || !isActive || !voiceMode || !wasEverConnectedRef.current) return;
    wasEverConnectedRef.current = false;
    console.warn("[VoiceChat] voice.isError=true — reason:", voice.error?.reason, "type:", voice.error?.type);
    setVoiceMode(false);
    setEviError(voice.isMicrophoneError ? "mic-denied" : "disconnected");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice?.isError, voiceMode, isActive]);

  // Silent mic detection: after 4 s in voiceMode, check if any audio is actually being captured
  useEffect(() => {
    if (!voiceMode) {
      if (micCheckTimerRef.current) {
        clearTimeout(micCheckTimerRef.current);
        micCheckTimerRef.current = null;
      }
      setEviError(null);
      return;
    }

    micCheckTimerRef.current = setTimeout(async () => {
      const hasAudio = micFftRef.current.some((v) => Math.abs(v) > 0.008);
      if (!hasAudio) {
        try {
          const result = await navigator.permissions.query({ name: "microphone" as PermissionName });
          if (result.state === "denied") setEviError("mic-denied");
        } catch { /* Safari doesn't support Permissions API */ }
      }
    }, 4000);

    return () => {
      if (micCheckTimerRef.current) {
        clearTimeout(micCheckTimerRef.current);
        micCheckTimerRef.current = null;
      }
    };
  }, [voiceMode]);

  const GREETINGS = [
    "Hey there! I'm Clint's digital twin — a conversational version of him here on his portfolio site. I'm here to chat about his design work, creative process, and background. What would you like to know?",
    "Yo! Digital Clint here. Ask me about the work, the background, whatever — I'm an open book. What's on your mind?",
    "Hey, what's up? I'm a conversational version of Clint, set up here so you can dig into his work and story. What are you curious about?",
    "Hey! I'm a digital version of Clint — here to talk design, background, creative process, all of it. What do you want to know?",
    "Yo yo yo! This is Clint's digital twin. Design work, background, process — ask me anything. What's up?",
    "Hey there. Think of me as a conversational version of Clint's portfolio. What would you like to dig into?",
  ];

  const WELCOME_BACKS = [
    "Hey, welcome back! Where were we?",
    "Oh hey, you're back! What else you got?",
    "Hey! Good to see you again — what's on your mind?",
    "Back already — nice. What's up?",
    "Welcome back. What are we getting into?",
  ];

  const hasStartedBeforeRef = useRef(false);

  function pickGreeting(): string {
    if (hasStartedBeforeRef.current) {
      return WELCOME_BACKS[Math.floor(Math.random() * WELCOME_BACKS.length)];
    }
    return GREETINGS[Math.floor(Math.random() * GREETINGS.length)];
  }

  // Play audio from base64 data using an HTMLAudioElement
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Preload audio and return a ready-to-play element with duration
  const preloadAudio = useCallback((base64: string, format: string): Promise<{ audio: HTMLAudioElement; duration: number } | null> => {
    return new Promise((resolve) => {
      const audio = new Audio(`data:audio/${format};base64,${base64}`);
      audio.muted = false;
      audio.preload = "auto";

      audio.oncanplaythrough = () => {
        resolve({ audio, duration: audio.duration || 0 });
      };
      audio.onerror = () => resolve(null);

      // Fallback if canplaythrough doesn't fire
      setTimeout(() => {
        if (audio.readyState >= 3) {
          resolve({ audio, duration: audio.duration || 0 });
        } else {
          resolve(null);
        }
      }, 3000);
    });
  }, []);

  // Play an already-preloaded audio element — returns promise that resolves when done
  const playPreloadedAudio = useCallback((audio: HTMLAudioElement): Promise<void> => {
    return new Promise((resolve) => {
      // Stop any existing playback
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      audioRef.current = audio;
      audio.onended = () => { audioRef.current = null; setCurrentAudioDuration(undefined); resolve(); };
      audio.onerror = () => { audioRef.current = null; setCurrentAudioDuration(undefined); resolve(); };
      audio.play().catch(() => resolve());
    });
  }, []);

  // Fetch TTS audio from Hume voice clone — returns base64 audio without playing
  const fetchHumeAudio = useCallback(async (text: string): Promise<{ audio: string; format: string } | null> => {
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) return null;

      const data = await res.json();
      if (data.audio) return { audio: data.audio, format: data.format || "mp3" };
    } catch (err) {
      console.warn("[VoiceChat] Hume TTS fetch failed:", err);
    }
    return null;
  }, []);

  // Fetch audio, preload, then start speaking + play in sync
  const speakWithHume = useCallback(async (text: string): Promise<void> => {
    const audioData = await fetchHumeAudio(text);
    if (audioData) {
      const preloaded = await preloadAudio(audioData.audio, audioData.format);
      if (preloaded) {
        setCurrentAudioDuration(preloaded.duration);
        startSpeaking();
        await playPreloadedAudio(preloaded.audio);
      }
    }
    goIdle();
  }, [fetchHumeAudio, preloadAudio, playPreloadedAudio, startSpeaking, goIdle]);

  // Connect EVI after greeting finishes — called from the greeting completion callback
  const connectEVI = useCallback(async () => {
    if (!voice || !accessToken || hasConnectedRef.current) return;
    hasConnectedRef.current = true;
    try {
      // Mute EVI audio before connecting — EVI may auto-generate a greeting
      // which we want to suppress (we already played our own)
      voice.muteAudio();

      // Refresh token right before connecting — also retrieves the server-side voice clone ID.
      // The page-load token has a short TTL; greeting TTS + user idle time can push past it.
      const { token: freshToken, voiceId } = await refreshAccessToken();
      console.log("[VoiceChat] Connecting EVI — configId:", HUME_CONFIG_ID || "(none — using account default)", "voiceId:", voiceId || "(none)", "token prefix:", freshToken ? freshToken.substring(0, 12) + "…" : "(null)");
      // Pass configId only when set — omitting it uses the account's default EVI config
      const connectOpts: Parameters<typeof voice.connect>[0] = {
        auth: { type: "accessToken", value: freshToken },
        // Override the config's voice with our own voice clone — ensures EVI always speaks
        // in Clint's voice regardless of what voice the EVI config has assigned
        ...(voiceId ? { sessionSettings: { type: "session_settings" as const, voiceId } } : {}),
      };
      if (HUME_CONFIG_ID) connectOpts.configId = HUME_CONFIG_ID;
      await voice.connect(connectOpts);
      console.log("[VoiceChat] voice.connect() resolved — status:", voice.status.value, "isError:", voice.isError, "error:", voice.error, "isMuted:", voice.isMuted);
      voice.unmute(); // ensure mic is active regardless of SDK default state
      setVoiceMode(true);

      // Unmute audio output after a delay to let EVI's initial greeting pass silently
      setTimeout(() => {
        voice.unmuteAudio();
      }, 3000);
    } catch (err) {
      console.warn("[VoiceChat] EVI connect failed:", err);
      hasConnectedRef.current = false;
    }
  }, [voice, accessToken, refreshAccessToken]);

  // Play a canned greeting — fetch audio first, then play in sync with video
  const greetingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const greetingPlayedRef = useRef(false);
  const playInstantGreeting = useCallback((greetingText: string) => {
    // Guard: only play greeting once per open
    if (greetingPlayedRef.current) return;
    greetingPlayedRef.current = true;

    greetingActiveRef.current = true;
    startThinking(); // Show thinking.mp4 + "Thinking..." in captions while TTS loads

    // Fetch audio, preload fully, then fire video + captions + audio in sync
    fetchHumeAudio(greetingText).then(async (audioData) => {
      if (audioData) {
        const preloaded = await preloadAudio(audioData.audio, audioData.format);
        if (preloaded) {
          // Fire all at once:
          setCurrentAudioDuration(preloaded.duration);
          setVisibleMessageCount((c) => c + 1);
          startSpeaking();
          playPreloadedAudio(preloaded.audio).then(() => {
            greetingActiveRef.current = false;
            goIdle();
            connectEVI(); // Connect EVI only after greeting is done
          });
        } else {
          setVisibleMessageCount((c) => c + 1);
          startSpeaking();
          setTimeout(() => {
            greetingActiveRef.current = false;
            goIdle();
            connectEVI();
          }, 3000);
        }
      } else {
        setVisibleMessageCount((c) => c + 1);
        startSpeaking();
        setTimeout(() => {
          greetingActiveRef.current = false;
          goIdle();
          connectEVI();
        }, 3000);
      }
    });

    // Safety: if TTS takes longer than 20s total, go idle anyway
    greetingTimerRef.current = setTimeout(() => {
      greetingActiveRef.current = false;
      goIdle();
    }, 20000);
  }, [startThinking, startSpeaking, goIdle, fetchHumeAudio, preloadAudio, playPreloadedAudio, connectEVI]);

  const startingRef = useRef(false);

  const handleStartChat = useCallback(async () => {
    // Prevent double-clicks / StrictMode double-fires
    if (startingRef.current || isActive) return;
    startingRef.current = true;

    setIsActive(true);
    setShowCaptions(true);

    // Register userId with proxy for memory personalization
    if (PROXY_URL) {
      const userId = getOrCreateUserId();
      fetch(`${PROXY_URL}/ui-state/evi-default`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId }),
      }).catch(() => {});
    }

    // Pick greeting (random first-time or welcome back)
    const greeting = pickGreeting();
    hasStartedBeforeRef.current = true;

    // Inject greeting into messages
    setGreetingMessage({ role: "assistant" as const, content: greeting });

    // Play greeting audio — EVI connects AFTER greeting finishes
    // This prevents EVI from generating its own greeting that overlaps with ours
    playInstantGreeting(greeting);
  }, [playInstantGreeting, isActive]);

  const handleStartWithTopic = useCallback(
    async (text: string) => {
      setIsActive(true);
      startVoiceWithFallback(text);
    },
    [startVoiceWithFallback]
  );

  const handleEndChat = useCallback(() => {
    // Flush memories to Supermemory before closing
    if (PROXY_URL) {
      const sid = sessionIdRef.current;
      navigator.sendBeacon(
        `${PROXY_URL}/session/${encodeURIComponent(sid)}/end`
      );
    }

    setIsActive(false);
    setPanelOpen(false);
    setVoiceMode(false);
    voice?.disconnect();
    // Stop any ongoing audio playback
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (greetingTimerRef.current) {
      clearTimeout(greetingTimerRef.current);
      greetingTimerRef.current = null;
    }
    greetingActiveRef.current = false;
    greetingPlayedRef.current = false;
    startingRef.current = false;
    eviSentMessageRef.current = null;
    hasConnectedRef.current = false;
    wasEverConnectedRef.current = false;
    setEviError(null);
    if (micCheckTimerRef.current) {
      clearTimeout(micCheckTimerRef.current);
      micCheckTimerRef.current = null;
    }
    hasUserSpokenRef.current = false;
    goIdle();
    resetConversation();
    setGreetingMessage(null);
    setVisibleMessageCount(0);
    setCurrentTone("neutral");
    setCurrentScene(null);
    setEviAttachments(new Map());
    lastAssistantCountRef.current = 0;
    lastUserCountRef.current = 0;
    sessionIdRef.current = "evi-default";
  }, [voice, goIdle, resetConversation]);

  const handleSendText = useCallback(
    async (text: string) => {
      // Typed/clicked text always goes through the text pipeline.
      // Spoken words go through EVI automatically via the SDK.
      console.log("[VoiceChat] handleSendText:", text);
      startThinking();
      await sendTextMessage(text);
      console.log("[VoiceChat] sendTextMessage completed");
    },
    [startThinking, sendTextMessage]
  );

  const handleMuteEVIMic = useCallback(() => {
    voice?.mute();
  }, [voice]);

  const handleUnmuteEVIMic = useCallback(() => {
    voice?.unmute();
  }, [voice]);

  // Stop ClintOS mid-response — cancels fetch, stops audio, goes idle
  const handleStop = useCallback(() => {
    cancelMessage();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    voice?.unmute();
    goIdle();
  }, [cancelMessage, voice, goIdle]);

  const activeClip = getVideoClip(state, currentTone, currentScene);

  const showFollowUps =
    isActive &&
    state === "idle" &&
    !isLoading &&
    messages.length > 0;

  // Compute suggestion chips based on conversation depth
  const currentSuggestions = useMemo(() => {
    const POOLS = [
      ["Tell me about Sub Seven", "What projects are you working on?", "How did you get into design?", "What's your design philosophy?"],
      ["Tell me about United Masters", "What was Transient Labs like?", "How do you approach product thinking?", "What's your creative process?"],
      ["What tools do you use?", "How does music influence your design?", "What's a project you're most proud of?", "Tell me about working remotely"],
    ];
    const poolIndex = Math.min(Math.floor(messages.length / 4), POOLS.length - 1);
    const pool = POOLS[poolIndex];
    return [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
  }, [messages.length]);

  return (
    <div className="fixed inset-0 flex items-center justify-center overflow-hidden" style={{ background: "var(--bg)" }}>
      {!isActive ? (
        /* Pre-chat: vertically + horizontally centered unit */
        <div className="flex flex-col items-center animate-fade-in">
          <VideoHead activeClip={activeClip} size={480} playbackRate={currentPlaybackRate}>
            <AudioReactiveOverlay
              analysis={analysis}
              isPlaying={isPlaying}
              chatState={state}
              size={480}
            />
          </VideoHead>
          <div className="mt-6 flex flex-col items-center gap-4">
            <RotatingSubtitle />
            <div className="relative z-10 flex items-center gap-3 mt-2">
              <button
                onClick={handleStartChat}
                className="flex items-center gap-3 px-7 py-3.5 rounded-full animate-start-button-in start-btn"
              >
                <MicIcon className="w-4.5 h-4.5" />
                <span className="text-xs font-mono font-medium tracking-wide" style={{ color: "var(--text-secondary)" }}>
                  Chat with ClintOS™
                </span>
              </button>
              <button
                onClick={() => setShowMemoryGraph((v) => !v)}
                className={`w-11 h-11 rounded-full flex items-center justify-center icon-btn${showMemoryGraph ? " active" : ""}`}
                title="Memory Graph"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="6" cy="6" r="3" />
                  <circle cx="18" cy="6" r="3" />
                  <circle cx="6" cy="18" r="3" />
                  <circle cx="18" cy="18" r="3" />
                  <line x1="8.5" y1="7.5" x2="15.5" y2="16.5" />
                  <line x1="15.5" y1="7.5" x2="8.5" y2="16.5" />
                </svg>
              </button>
              <VoiceCommandsInfo />
            </div>
          </div>
        </div>
      ) : (
        /* Active: hero at natural size, transcript pinned to bottom 160px, composer below */
        <div className="flex flex-col items-center w-full">
          {/* Hero section — VideoHead at natural size */}
          <div className="relative w-full flex justify-center overflow-hidden" style={{ height: 480 }}>
            <VideoHead activeClip={activeClip} size={480} playbackRate={currentPlaybackRate}>
              <AudioReactiveOverlay
                analysis={analysis}
                isPlaying={isPlaying}
                chatState={state}
                size={480}
              />
            </VideoHead>
          </div>

          {/* EVI error banner — shown when mic is blocked or socket dropped */}
          {eviError && (
            <div className="w-full max-w-[500px] px-4 py-1.5">
              <p className="text-[11px] font-mono" style={{ color: "rgba(251,191,36,0.85)" }}>
                {eviError === "mic-denied"
                  ? "⚠ Microphone blocked — grant mic access in browser settings, then reconnect."
                  : `⚠ Voice unavailable${voice?.error?.reason ? ` (${voice.error.reason})` : ""} — you can still type below.`}
              </p>
            </div>
          )}

          {/* EVI connecting indicator — shown while socket is establishing */}
          {voiceMode && voice?.status.value === "connecting" && (
            <div className="w-full max-w-[500px] px-4 py-1.5">
              <p className="text-[11px] font-mono" style={{ color: "rgba(255,255,255,0.35)" }}>
                Connecting voice…
              </p>
            </div>
          )}

          {/* Transcript + composer anchored together */}
          <div className="w-full max-w-[500px] flex flex-col">
            {showCaptions && (
              <div className="w-full" style={{ height: 160 }}>
                <TranscriptArea
                  messages={captionMessages}
                  isThinking={state === "thinking" || isLoading}
                  isListening={voiceMode && voice?.status.value === "connected" && !(voice?.isMuted) && state === "idle" && !greetingActiveRef.current}
                  micFftData={micFftData}
                  audioDuration={currentAudioDuration}
                  onOpenCaseStudy={openCaseStudy}
                  onOpenYouTube={handleOpenYouTube}
                  suggestions={showFollowUps ? currentSuggestions : undefined}
                  onSelectSuggestion={handleSendText}
                />
              </div>
            )}
            <Captions
              isThinking={state === "thinking" || isLoading}
              onStop={handleStop}
              onClose={handleEndChat}
              onSelectSuggestion={handleSendText}
              voiceMode={voiceMode}
              onUnmuteEVIMic={handleUnmuteEVIMic}
              onMuteEVIMic={handleMuteEVIMic}
              micFftData={micFftData}
              isAudioPlaying={state === "speaking" || isPlaying}
              onToggleMemoryGraph={() => setShowMemoryGraph((v) => !v)}
              memoryGraphOpen={showMemoryGraph}
              suggestions={showFollowUps ? currentSuggestions : undefined}
            />
          </div>
        </div>
      )}

      {/* ChatPanel — draggable fallback */}
      <ChatPanel
        messages={messages}
        isLoading={isLoading}
        isOpen={panelOpen}
        onClose={() => setPanelOpen(false)}
        onSendText={handleSendText}
        disabled={isLoading || state === "speaking"}
        onOpenCaseStudy={openCaseStudy}
      />

      {/* Case study floating windows */}
      {openCaseStudies.map((cs, i) => (
        <CaseStudyWindow
          key={cs.id}
          slug={cs.slug}
          title={cs.title}
          index={i}
          onClose={() => closeCaseStudy(cs.id)}
        />
      ))}

      {/* YouTube video floating windows */}
      {openYouTubeVideos.map((v, i) => (
        <YouTubeWindow
          key={v.id}
          videoId={v.videoId}
          title={v.title}
          index={i + openCaseStudies.length}
          onClose={() => closeYouTubeVideo(v.id)}
        />
      ))}

      {/* Memory Graph floating window */}
      {showMemoryGraph && (
        <MemoryGraphWindow
          index={openCaseStudies.length + openYouTubeVideos.length}
          onClose={() => setShowMemoryGraph(false)}
          onAskAbout={(question) => {
            setShowMemoryGraph(false);
            handleSendText(question);
          }}
        />
      )}
    </div>
  );
}

const IDLE_TOPICS = [
  {
    label: "Music & Touring",
    prompt: "Tell me about your time touring with Sub Seven",
  },
  { label: "Design Process", prompt: "What's your design process like?" },
  { label: "Projects", prompt: "Tell me about a project you're proud of" },
  {
    label: "Philosophy",
    prompt: "What's your philosophy on design and technology?",
  },
];

function MicIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="23" />
      <line x1="8" y1="23" x2="16" y2="23" />
    </svg>
  );
}
