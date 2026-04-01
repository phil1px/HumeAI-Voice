"use client";

import type { Attachment } from "@/lib/schemas/response";

interface AttachmentCardProps {
  attachment: Attachment;
  onOpenCaseStudy?: (slug: string, title: string) => void;
}

export function AttachmentCard({ attachment, onOpenCaseStudy }: AttachmentCardProps) {
  switch (attachment.type) {
    case "image":
      return (
        <div className="mt-2 rounded-lg overflow-hidden bg-white/[0.05] border border-white/[0.08]">
          <img
            src={attachment.url}
            alt={attachment.title ?? ""}
            className="w-full max-h-48 object-cover"
            loading="lazy"
          />
          {attachment.title && (
            <p className="px-3 py-2 text-xs text-white/50">{attachment.title}</p>
          )}
        </div>
      );

    case "video":
      return (
        <div className="mt-2 rounded-lg overflow-hidden bg-white/[0.05] border border-white/[0.08]">
          <video
            src={attachment.url}
            controls
            playsInline
            className="w-full max-h-48"
          />
          {attachment.title && (
            <p className="px-3 py-2 text-xs text-white/50">{attachment.title}</p>
          )}
        </div>
      );

    case "case_study":
      return (
        <button
          onClick={() => onOpenCaseStudy?.(attachment.url, attachment.title ?? "Case Study")}
          className="mt-2 flex items-center gap-2.5 w-full p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/15 hover:border-emerald-500/30 transition-all duration-200 group text-left"
        >
          <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4 text-emerald-400 flex-shrink-0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
            <polyline points="10 9 9 9 8 9" />
          </svg>
          <div className="flex-1 min-w-0">
            <p className="text-sm text-emerald-300 group-hover:text-emerald-200 font-medium truncate">
              View case study &rarr; {attachment.title}
            </p>
            {attachment.description && (
              <p className="text-xs text-white/40 mt-0.5 truncate">
                {attachment.description}
              </p>
            )}
          </div>
        </button>
      );

    case "link": {
      const isPdf = attachment.url.toLowerCase().endsWith(".pdf");
      return (
        <a
          href={attachment.url}
          target="_blank"
          rel="noopener noreferrer"
          {...(isPdf ? { download: true } : {})}
          className="mt-2 flex items-center gap-3 p-3 rounded-lg bg-sky-500/10 border border-sky-500/20 hover:bg-sky-500/15 hover:border-sky-500/30 transition-all duration-200 group"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="w-4 h-4 text-sky-400 flex-shrink-0"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {isPdf ? (
              <>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </>
            ) : (
              <>
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                <polyline points="15 3 21 3 21 9" />
                <line x1="10" y1="14" x2="21" y2="3" />
              </>
            )}
          </svg>
          <div className="flex-1 min-w-0">
            {attachment.title && (
              <p className="text-sm text-sky-300 group-hover:text-sky-200 font-medium truncate">
                {attachment.title}
              </p>
            )}
            {attachment.description && (
              <p className="text-xs text-white/40 mt-0.5 truncate">
                {attachment.description}
              </p>
            )}
          </div>
        </a>
      );
    }
  }
}
