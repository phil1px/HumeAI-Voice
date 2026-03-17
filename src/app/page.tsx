import { ChatWidget } from "@/components/ChatWidget/ChatWidget";

export default function Home() {
  return (
    <div className="min-h-screen bg-black text-white">
      <main className="flex flex-col items-center justify-center min-h-screen px-6">
        <h1 className="text-4xl font-bold tracking-tight mb-4">
          Clint&apos;s Portfolio
        </h1>
        <p className="text-white/60 text-lg max-w-md text-center">
          Designer, builder, and former touring musician. Chat with my digital
          twin to learn more about my work.
        </p>
      </main>

      {/* Digital Twin Chat Widget */}
      <ChatWidget spriteSheetUrl="/sprite-sheet.png" />
    </div>
  );
}
