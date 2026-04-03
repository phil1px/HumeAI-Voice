/**
 * Media items displayed in the carousel at the top of each case study window.
 * Supports up to 10 items per case study.
 *
 * Types:
 *   { type: "image", src: "/case-studies/my-img.png", alt: "Description" }
 *   { type: "video", src: "https://www.youtube.com/embed/VIDEO_ID", poster?: "/thumb.png" }
 *
 * - Images are hosted in /public (e.g. /case-studies/transient-labs/...)
 * - Videos use YouTube embed URLs (https://www.youtube.com/embed/VIDEO_ID)
 * - Clicking an image opens the lightbox; videos play inline in the carousel
 */

export interface MediaItem {
  type: "image" | "video";
  src: string;
  alt?: string;     // alt text / caption for images
  poster?: string;  // optional thumbnail for video slides
}

export const CASE_STUDY_MEDIA: Record<string, MediaItem[]> = {
  "transient-labs-the-lab": [
    // Add up to 10 items here, e.g.:
    { type: "image", src: "/case-studies/transient-labs/cover.jpg", alt: "The Lab dashboard" },
    { type: "image", src: "/case-studies/transient-labs/Transient-Labs-Lab-5.gif", alt: "The Lab dashboard" },
    { type: "image", src: "/case-studies/transient-labs/Transient-Labs-Lab-11.gif", alt: "The Lab dashboard" },
    { type: "image", src: "/case-studies/transient-labs/Transient-Labs-Lab-12.jpg", alt: "The Lab dashboard" },
    { type: "image", src: "/case-studies/transient-labs/Transient-Labs-Lab-10.jpg", alt: "The Lab dashboard" },
    { type: "image", src: "/case-studies/transient-labs/Transient-Labs-Lab-9.jpg", alt: "The Lab dashboard" },
    { type: "image", src: "/case-studies/transient-labs/Transient-Labs-Lab-8.jpg", alt: "The Lab dashboard" },
    { type: "image", src: "/case-studies/transient-labs/Transient-Labs-Lab-1.jpg", alt: "The Lab dashboard" },
    { type: "image", src: "/case-studies/transient-labs/Transient-Labs-Lab-2.jpg", alt: "The Lab dashboard" },
    { type: "image", src: "/case-studies/transient-labs/Transient-Labs-Lab-3.jpg", alt: "The Lab dashboard" },
    { type: "image", src: "/case-studies/transient-labs/Transient-Labs-Lab-7.jpg", alt: "The Lab dashboard" },
    // { type: "video", src: "https://www.youtube.com/embed/VIDEO_ID" },
  ],

  "united-masters-wallet": [
    { type: "image", src: "/case-studies/unitedmasters/UM-Wallet-1.jpg", alt: "Artist Wallet" },
    { type: "image", src: "/case-studies/unitedmasters/UM-Wallet-15.gif", alt: "Artist Wallet" },
    { type: "image", src: "/case-studies/unitedmasters/UM-Wallet-2.png", alt: "Artist Wallet" },
    { type: "image", src: "/case-studies/unitedmasters/UM-Wallet-7.png", alt: "Artist Wallet" },
    { type: "image", src: "/case-studies/unitedmasters/UM-Wallet-6.png", alt: "Artist Wallet" },
    { type: "image", src: "/case-studies/unitedmasters/UM-Wallet-11.png", alt: "Artist Wallet" },
    { type: "image", src: "/case-studies/unitedmasters/UM-Wallet-13.png", alt: "Artist Wallet" },
    { type: "image", src: "/case-studies/unitedmasters/UM-Wallet-14.png", alt: "Artist Wallet" },
    { type: "image", src: "/case-studies/unitedmasters/wallet-cover.jpeg", alt: "Artist Wallet" },
  ],

  "united-masters-subscriptions": [
    { type: "image", src: "/case-studies/unitedmasters/UM-Distro-5.jpg", alt: "Subscriptions flow" },
    { type: "image", src: "/case-studies/unitedmasters/UM-Distro-9.png", alt: "Subscriptions flow" },
    { type: "image", src: "/case-studies/unitedmasters/UM-Distro-3.gif", alt: "Subscriptions flow" },
    { type: "image", src: "/case-studies/unitedmasters/UM-Distro-2.png", alt: "Subscriptions flow" },
    { type: "image", src: "/case-studies/unitedmasters/UM-Distro-4.gif", alt: "Subscriptions flow" },
  ],
};
