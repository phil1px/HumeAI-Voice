"use client";

import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import { motion } from "framer-motion";
import type { VoiceContextType } from "./VoiceChatProvider";
import { VideoHead, type VideoClip } from "@/components/VideoHead/VideoHead";
import { AudioReactiveOverlay } from "@/components/AudioReactiveOverlay/AudioReactiveOverlay";
import { useSDKAudioAnalysis } from "@/hooks/useSDKAudioAnalysis";
import { useConversation, type Message } from "@/hooks/useConversation";
import { usePendingActions } from "@/hooks/usePendingActions";
import { useChatState } from "@/components/ChatWidget/useChatState";
import { TranscriptArea } from "./TranscriptArea";
import { SuggestionChips } from "./SuggestionChips";
import { CaseStudyWindow } from "@/components/CaseStudyWindow/CaseStudyWindow";
import { YouTubeWindow, extractYouTubeId } from "@/components/YouTubeWindow/YouTubeWindow";
import { MemoryGraphWindow } from "@/components/MemoryGraphWindow/MemoryGraphWindow";
import { LeftPanel } from "@/components/LeftPanel/LeftPanel";
import { usePanelState } from "@/hooks/usePanelState";
import { SLUG_TO_PROJECT_ID, type PanelState, type ProjectId } from "@/lib/panels/panelTypes";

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
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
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

  // Panel state machine for the left content panel
  const { panelState, activeProject, transcript, dotsActive, tealFlash, switchPanel } = usePanelState();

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
          if (slug) {
            const pid = SLUG_TO_PROJECT_ID[slug];
            if (pid) {
              switchPanel("detail", pid);
            } else if (CASE_STUDY_TITLES[slug]) {
              openCaseStudy(slug, CASE_STUDY_TITLES[slug]);
            }
          }
          break;
        }
        case "open_all_case_studies":
          // Switch to the work grid when all case studies are requested
          switchPanel("work");
          break;
        case "set_panel": {
          const target = action.target as PanelState;
          const pid = (action as { action: string; target: string | null; projectId?: string }).projectId as ProjectId | undefined;
          if (target) switchPanel(target, pid);
          break;
        }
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

    // Switch left panel based on AI's panelState field
    if (lastResponse.panelState) {
      switchPanel(
        lastResponse.panelState as PanelState,
        (lastResponse.projectId as ProjectId | undefined) ?? undefined
      );
    }

    const replyText = lastResponse.reply_text;

    // Collect attachment windows to open once the response is fully delivered
    const openAttachmentWindows = () => {
      for (const att of lastResponse.attachments ?? []) {
        if (att.type === "case_study") {
          const pid = SLUG_TO_PROJECT_ID[att.url];
          if (pid) {
            switchPanel("detail", pid);
          } else if (CASE_STUDY_TITLES[att.url]) {
            openCaseStudy(att.url, CASE_STUDY_TITLES[att.url]);
          }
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

  const startVoiceWithFallback = useCallback(
    async (message: string) => {
      if (!voice || !accessToken || !HUME_CONFIG_ID) {
        // No EVI available — go straight to text
        setVoiceMode(false);
        startThinking();
        sendTextMessage(message);
        return;
      }

      setVoiceMode(true);
      pendingMessageRef.current = message;

      try {
        await voice.connect({
          auth: { type: "accessToken", value: accessToken },
          configId: HUME_CONFIG_ID,
        });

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
    [voice, accessToken, startThinking, sendTextMessage]
  );

  // Clear timeout when connection succeeds
  useEffect(() => {
    if (voice?.status.value === "connected" && connectionTimeoutRef.current) {
      clearTimeout(connectionTimeoutRef.current);
      connectionTimeoutRef.current = null;
    }
  }, [voice?.status.value]);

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
    if (!voice || !accessToken || !HUME_CONFIG_ID || hasConnectedRef.current) return;
    hasConnectedRef.current = true;
    try {
      // Mute EVI audio before connecting — EVI may auto-generate a greeting
      // which we want to suppress (we already played our own)
      voice.muteAudio();

      await voice.connect({
        auth: { type: "accessToken", value: accessToken },
        configId: HUME_CONFIG_ID,
      });
      console.log("[VoiceChat] EVI connected — mic active, isMuted:", voice.isMuted);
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
  }, [voice, accessToken]);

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
  const HEAD_SIZE = 200;

  return (
    <div
      style={{
        display: "flex",
        height: "100vh",
        width: "100vw",
        background: "#080808",
        overflow: "hidden",
      }}
    >
      {/* ─── LEFT PANEL ─────────────────────────────────── */}
      <div
        style={{
          flex: 1,
          borderRight: "0.5px solid rgba(255,255,255,0.07)",
          overflow: "hidden",
          position: "relative",
        }}
      >
        <LeftPanel
          panelState={panelState}
          activeProject={activeProject}
          tealFlash={tealFlash}
          onPanelSwitch={switchPanel}
          onOpenCaseStudy={openCaseStudy}
        />
      </div>

      {/* ─── RIGHT PANEL ────────────────────────────────── */}
      <div
        style={{
          width: "50%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          position: "relative",
        }}
      >
        {/* Avatar + transcript area */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "flex-start",
            paddingTop: "6vh",
            width: "100%",
            overflow: "hidden",
          }}
        >
          <VideoHead activeClip={activeClip} size={HEAD_SIZE} playbackRate={currentPlaybackRate}>
            <AudioReactiveOverlay
              analysis={analysis}
              isPlaying={isPlaying}
              chatState={state}
              size={HEAD_SIZE}
            />
          </VideoHead>

          {/* Speaking dots */}
          <SpeakingDots active={dotsActive} />

          {/* Panel transcript — hi/tl lines */}
          <div
            style={{
              padding: "12px 24px",
              textAlign: "center",
              maxWidth: 380,
            }}
          >
            <p style={{ fontSize: 12, lineHeight: 1.6, color: "rgba(255,255,255,0.72)" }}>
              <span style={{ color: "#ffffff", fontWeight: 500 }}>{transcript.hi}</span>{" "}
              <span style={{ color: "#2ecfa8" }}>{transcript.tl}</span>
            </p>
          </div>

          {/* Conversation messages (shown once conversation starts) */}
          {captionMessages.length > 0 && (
            <div
              style={{
                width: "100%",
                maxWidth: 420,
                flex: 1,
                overflow: "hidden",
                padding: "0 16px",
              }}
            >
              <TranscriptArea
                messages={captionMessages}
                isThinking={state === "thinking" || isLoading}
                isListening={
                  voiceMode &&
                  !(voice?.isMuted) &&
                  state === "idle" &&
                  !greetingActiveRef.current
                }
                audioDuration={currentAudioDuration}
                onOpenCaseStudy={(slug) => {
                  const pid = SLUG_TO_PROJECT_ID[slug];
                  if (pid) switchPanel("detail", pid);
                  else if (CASE_STUDY_TITLES[slug])
                    openCaseStudy(slug, CASE_STUDY_TITLES[slug]);
                }}
                onOpenYouTube={handleOpenYouTube}
              />
            </div>
          )}
        </div>

        {/* ─── Persistent chat bar ────────────────────── */}
        <div
          style={{
            width: "100%",
            borderTop: "0.5px solid rgba(255,255,255,0.07)",
            padding: "14px 20px 20px",
            flexShrink: 0,
          }}
        >
          {/* Label row */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 12,
            }}
          >
            <span
              style={{
                fontSize: 9,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: "rgba(255,255,255,0.42)",
                fontFamily: "monospace",
              }}
            >
              CLINT_OS
            </span>
            <span
              style={{
                fontSize: 10,
                color: "#2ecfa8",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: "#2ecfa8",
                  display: "inline-block",
                }}
              />
              Online
            </span>
          </div>

          {/* EVI voice controls — visible when EVI is active */}
          {isActive && voiceMode && (
            <div
              style={{
                display: "flex",
                gap: 8,
                marginBottom: 10,
                justifyContent: "center",
              }}
            >
              <button
                onClick={
                  voice?.isMuted ? handleUnmuteEVIMic : handleMuteEVIMic
                }
                className="icon-btn"
                style={{ padding: "5px 12px", fontSize: 10 }}
              >
                {voice?.isMuted ? "Unmute mic" : "Mute mic"}
              </button>
              <button
                onClick={handleEndChat}
                className="icon-btn"
                style={{ padding: "5px 12px", fontSize: 10, color: "#ff5a5f" }}
              >
                End call
              </button>
            </div>
          )}

          {/* Input row */}
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            {/* Mic button — starts EVI on first press */}
            <button
              onClick={() => {
                if (!isActive) handleStartChat();
              }}
              className={`icon-btn${isActive && voiceMode ? " active" : ""}`}
              style={{
                flexShrink: 0,
                width: 36,
                height: 36,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              title={isActive && voiceMode ? "Voice active" : "Start voice chat"}
            >
              <MicIcon className="w-4 h-4" />
            </button>

            {/* Text input form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const input = (
                  e.currentTarget.elements.namedItem("msg") as HTMLInputElement
                );
                const text = input.value.trim();
                if (!text) return;
                if (!isActive) setIsActive(true);
                handleSendText(text);
                input.value = "";
              }}
              style={{ flex: 1, display: "flex", gap: 8 }}
            >
              <input
                name="msg"
                placeholder="Ask me anything…"
                disabled={isLoading || state === "speaking"}
                maxLength={500}
                style={{
                  flex: 1,
                  background: "rgba(255,255,255,0.04)",
                  border: "0.5px solid rgba(255,255,255,0.10)",
                  borderRadius: 6,
                  padding: "8px 12px",
                  fontSize: 12,
                  color: "#ffffff",
                  outline: "none",
                }}
              />
              <button
                type="submit"
                className="icon-btn"
                disabled={isLoading || state === "speaking"}
                style={{
                  flexShrink: 0,
                  width: 36,
                  height: 36,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                →
              </button>
            </form>
          </div>

          {/* Suggestion chips */}
          <SuggestionChips
            onSelect={handleSendText}
            onPanelSwitch={switchPanel}
          />
        </div>
      </div>

      {/* ─── Floating windows ───────────────────────────── */}
      {openCaseStudies.map((cs, i) => (
        <CaseStudyWindow
          key={cs.id}
          slug={cs.slug}
          title={cs.title}
          index={i}
          onClose={() => closeCaseStudy(cs.id)}
        />
      ))}
      {openYouTubeVideos.map((v, i) => (
        <YouTubeWindow
          key={v.id}
          videoId={v.videoId}
          title={v.title}
          index={i + openCaseStudies.length}
          onClose={() => closeYouTubeVideo(v.id)}
        />
      ))}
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

/** Three animated dots that pulse on panel switches */
function SpeakingDots({ active }: { active: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        gap: 4,
        alignItems: "center",
        height: 16,
        margin: "10px 0 6px",
      }}
    >
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          style={{
            width: 3,
            borderRadius: 2,
            background: "#2ecfa8",
          }}
          animate={active ? "pulse" : "idle"}
          variants={{
            idle: { height: 3, opacity: 0.3 },
            pulse: {
              height: [3, 11, 3],
              opacity: [0.3, 1, 0.3],
              transition: {
                duration: 0.7,
                delay: i * 0.15,
                ease: "easeInOut",
              },
            },
          }}
        />
      ))}
    </div>
  );
}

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
