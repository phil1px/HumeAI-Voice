/**
 * reset-supermemory.js
 *
 * Clears ALL stale Supermemory entries and re-ingests everything fresh:
 *   1. Delete all docs in clintos-knowledge and clintos-memories containers
 *   2. Re-ingest knowledge/*.md files → clintos-knowledge
 *   3. Re-ingest personal narrative memories → clintos-memories
 *
 * Usage:
 *   node reset-supermemory.js
 *
 * Requires env var: SUPERMEMORY_API_KEY
 */

import Supermemory from "supermemory";
import { readFileSync, readdirSync, statSync } from "fs";
import { join, relative } from "path";

const KNOWLEDGE_CONTAINER = "clintos-knowledge";
const MEMORIES_CONTAINER = "clintos-memories";

// Path to knowledge directory (relative to portfolio-workspace root)
const KNOWLEDGE_DIR = "../knowledge";

// ─── Personal narrative memories (from ingest-memories.js) ───────────────────

const MEMORIES = [
  {
    title: "Where I grew up",
    category: "roots-and-upbringing",
    tags: ["roots", "upbringing", "midwest", "identity", "resourcefulness"],
    content: `There's a specific feeling I associate with where I grew up and it's hard to put into words but I'll try. It wasn't a big city. It wasn't the middle of nowhere either. It was the kind of place where you knew enough people that you couldn't really disappear, but not so many that you felt like anyone was actually paying attention.

I think about the specific streets, the specific light in the afternoon, the way summers felt endless and kind of directionless in the best way. You made your own thing happen or nothing happened. And I think that shaped me more than I realized at the time — this idea that if you want something to exist you kind of have to build it yourself.

There wasn't a blueprint for what I ended up doing. Nobody in my immediate world was making art for a living or starting bands or designing things. So there was this mix of feeling like an outsider and also feeling totally free because nobody was telling me what the rules were.

I carry that place with me even now. Even when I've lived somewhere completely different. The midwest has a way of getting in you.`,
  },
  {
    title: "Things I was into growing up",
    category: "roots-and-upbringing",
    tags: ["interests", "soccer", "baseball", "collecting", "music", "community"],
    content: `I was one of those kids who was into a lot of things at once and couldn't really rank them. Soccer was huge — like genuinely loved it, not just played it. Baseball too, but differently. Soccer felt kinetic and creative. Baseball felt almost meditative. Two completely different relationships with a sport.

And then there was collecting. Toys, figures, stuff with a visual identity to it. I think that was my first real encounter with design as a concept even though I didn't have that word for it yet. I was drawn to things that were made with intention. Where somebody had clearly thought about what it looked like and why.

Music was always underneath everything though. It wasn't just something I listened to — it was something I organized my identity around. The bands you were into said something about who you were and who you were trying to be. I took that seriously maybe more than I should have as a teenager but honestly I think that seriousness is what eventually led to actually being in a band and making records.

The throughline between all of it — the sports, the collecting, the music — is that I was always drawn to things that had a community around them. Things where people who cared found each other.`,
  },
  {
    title: "Family and early influences",
    category: "roots-and-upbringing",
    tags: ["family", "influences", "midwest", "work-ethic", "resourcefulness"],
    content: `I'm careful talking about this one because I think it's easy to either oversimplify it or make it sound more dramatic than it was. The people who shaped me weren't always the obvious ones.

There were adults in my life who took what I was into seriously. Who didn't make me feel like my interests were a phase or something to grow out of. That sounds small but it wasn't. When you're a kid and someone treats your passion like it matters, it plants something.

I think I also learned a lot from watching people who worked hard at things that weren't glamorous. There's a midwestern work ethic that I absorbed kind of by osmosis — this idea that you just show up and do the thing, you don't make a big deal about it, you don't wait for applause. I have a complicated relationship with that now because I think sometimes you should make a bigger deal about the work. But the foundation of just doing it, that came from the people around me early on.

And honestly some of it came from absence too. Things I didn't have or didn't get that made me go find them myself. I think that's true for a lot of people and I don't say it with any bitterness. It just made me resourceful.`,
  },
  {
    title: "How Sub Seven started",
    category: "sub-seven-and-music",
    tags: ["sub-seven", "subseven", "band", "music", "high-school", "origin", "drumming"],
    content: `The honest origin story is that it started the way most high school bands start — a few people who were into the same stuff and thought, why not us. There was no grand vision at first. It was more like, we have this energy and we need somewhere to put it.

What made it different pretty quickly was that we actually took it seriously. Like we weren't just jamming in somebody's basement for fun — though we were doing that too — we were writing actual songs and thinking about what we sounded like and what we were trying to say. That felt unusual for where we were and how old we were.

The early practices were chaotic. Everybody had opinions. Everybody thought their part was the most important part. But there was something in that friction that actually made the music better. We pushed each other in a way that I don't think any of us would have done alone.

And there was a moment pretty early where I remember thinking — this is real. This isn't a hobby. I don't know what it becomes but it's real. That feeling never fully went away even through all the hard parts that came later.`,
  },
  {
    title: "Going to college as a band",
    category: "sub-seven-and-music",
    tags: ["sub-seven", "subseven", "band", "college", "music", "transition"],
    content: `Going to college as a band is a strange thing because you're doing this thing that's supposed to be about expanding your world and in some ways you brought your whole world with you. The same people, the same dynamic, the same arguments — just in a new city.

But it also gave us something. A new scene to play in, new ears, people who hadn't already made up their mind about us. We could experiment a little more. Try things. And college itself — even though none of us were super checked in academically at that point if I'm being honest — gave us time. Time to write, time to play, time to figure out what we actually wanted to be.

The tension between school and the band was always there though. It wasn't hidden. We knew where this was going even before the call came. It was more a question of when than if. I think we all knew we weren't going to finish.

And I don't regret that. But I also think about what I missed. Not the degree necessarily — more the experience of being fully in something without one foot already out the door.`,
  },
  {
    title: "The record deal and quitting school",
    category: "sub-seven-and-music",
    tags: ["sub-seven", "subseven", "band", "record-deal", "music", "milestone", "signed"],
    content: `This is the one people always want to hear about and I never quite know how to tell it because it felt so fast and so slow at the same time.

We got signed. And that sentence sounds simple but the weight of it — when you're that age, when you've been grinding at something since high school — it felt like the world rearranging itself. Like something shifted and there was a before and an after.

Quitting school was the decision that made it real. Up until that point it was still theoretical in some way. You could tell yourself you were keeping your options open. The day you actually leave, you close that door and you have to be okay with that.

I was okay with it. I think all of us were. But there's a version of scared underneath okay that doesn't fully show up until later — when you're on the road and things aren't going the way you thought and you think, well, I made a choice and now I'm living inside it.

I'd make the same choice again. But I understand it differently now than I did then.`,
  },
  {
    title: "Life on tour",
    category: "sub-seven-and-music",
    tags: ["sub-seven", "subseven", "band", "touring", "music", "van-life", "shows"],
    content: `Touring is the thing that sounds the most romantic from the outside and is the most complicated from the inside. And I mean that in both directions — it's better than people think in some ways and harder than people think in others.

The better part is the actual connection. You play a show in a city you've never been to and there are people in that room who found your music somehow and they care about it. That's a real thing. That doesn't get old in the way you'd think it would.

The harder part is everything else. The logistics, the money, the relationships that stretch and sometimes break under the weight of being in a van with the same people for weeks. The weird in-between time in parking lots and truck stops. The way time gets slippery — you lose track of what day it is, what city you're in, what you were even doing before this was your life.

What I miss most is the sense of purpose. Every day had a clear objective. Load in, soundcheck, show, load out. That simplicity is something I've chased in different ways ever since. What I don't miss is the financial anxiety. That part I could leave permanently.`,
  },
  {
    title: "Recording the first two records",
    category: "sub-seven-and-music",
    tags: ["sub-seven", "subseven", "band", "recording", "studio", "music", "albums"],
    content: `The first record was us trying to capture something we'd already been doing live. Which sounds straightforward and is actually really hard. The energy of a live show doesn't just transfer to tape — you have to reconstruct it, layer by layer, and hope it still breathes when you're done.

I remember being in the studio and feeling simultaneously like we knew exactly what we were doing and like we had no idea what we were doing. Both things were true. We had strong instincts. We didn't always have the language to communicate them. A lot of the early sessions were us trying to explain a feeling to an engineer who was very patient with us.

The second record was different. We'd lived more by then. There were things we actually had something to say about. The process felt less like capturing lightning and more like actually building something with intention. We were better musicians. We were better collaborators. We'd had enough hard moments on the road that it showed up in the songs without us having to try.

I'm proud of both of them for different reasons. The first one for its nerve. The second one for its honesty.`,
  },
  {
    title: "What music still means to me",
    category: "sub-seven-and-music",
    tags: ["music", "identity", "design", "creative", "listening", "taste", "rhythm"],
    content: `Music never stopped being part of my identity even when it stopped being my job. That's the thing about something you did at that level — it doesn't just become a memory. It becomes part of how you hear everything.

I still listen constantly. And my taste has gotten wider over time, not narrower. I think that's a good sign. When I was younger I was pretty tribal about it — this genre, this scene, these bands. Now I'll move between Americana and electronic and stuff I can't even categorize and it all feels connected to me in some way.

I don't perform the way I used to. But music shows up in my work more than people might realize. The way I think about rhythm and pacing in design, the way I think about what a product feels like to move through — some of that comes directly from being a musician. There's a temporal quality to good design that I think is underappreciated. Things have a beat. Things have a tempo. I learned that from making records.

The band chapter closed but it didn't end. It just changed form.`,
  },
  {
    title: "Getting into film and documentary work",
    category: "creative-work",
    tags: ["film", "documentary", "nonprofit", "storytelling", "creative", "empathy", "impact"],
    content: `The move into film felt natural in a way I didn't fully anticipate. I'd always been drawn to storytelling and I'd been designing long enough to understand visual language. Film was just another way to do the same thing — put something in front of a person and make them feel something.

The nonprofit angle came from wanting the work to matter. I'd done enough commercial work by that point to know that I could make things that looked good but didn't mean anything to me. Documentary work for causes I actually cared about flipped that. The craft was in service of something real.

The first time I finished a short film for an organization and watched it land with an audience — watched people actually respond to it emotionally — that was a different feeling than finishing a design project. Not better necessarily. Just different in a way that I needed to understand.

I think what it taught me is that I'm most motivated when the work has a human at the end of it. Not a user. Not a metric. A person whose life is actually touched by what you made. That sounds idealistic but I've seen it happen and once you see it you can't unfeel it.`,
  },
  {
    title: "Traveling the world for creative work",
    category: "creative-work",
    tags: ["travel", "documentary", "storytelling", "perspective", "nonprofit", "international"],
    content: `I've been lucky enough to do work that took me places I never would have ended up otherwise. And I mean that literally — not tourist places, but the actual texture of somewhere. The inside of a community, a story, a situation.

There's a place I keep coming back to mentally when I think about this. I won't get too specific but it was somewhere that had very little in the material sense and an enormous amount in every other sense. The people I was there to document had a relationship to their lives and their work that genuinely recalibrated something in me. I came back different. Not in a way I could fully articulate but in a way I could feel.

Travel for creative work is different from travel for vacation because you're not consuming a place — you're trying to witness it honestly. That requires slowing down in a way that's uncomfortable at first. You have to resist the urge to interpret too quickly. Just let it be what it is before you start making something out of it.

I carry those experiences into design work now. The ability to sit with something before judging it. The patience for complexity. The belief that the most interesting story is usually not the obvious one.`,
  },
  {
    title: "Art collecting and visual taste",
    category: "creative-work",
    tags: ["collecting", "art", "design", "visual-taste", "toys", "figures", "aesthetics"],
    content: `The collecting thing is hard to explain to people who don't do it because from the outside it looks like accumulation. Like you just have a lot of stuff. But it's not about the stuff — it's about the decision. Every piece you choose to bring into your space is a statement about what you respond to visually and why.

I've always been drawn to things that are designed with a point of view. Not just functional, not just pretty — but opinionated. Where you can tell someone made a choice and stood behind it. A figure, a print, a piece of industrial design — the ones that stick with me are the ones where the maker clearly had something to say.

That has directly shaped how I design. I have pretty low tolerance for work that's trying to please everyone because I've spent years collecting things that weren't made for everyone. They were made for the person who gets it. And that's who shows up.

My taste has gotten quieter over time. When I was younger I was drawn to things that announced themselves. Now I'm more interested in things that reveal themselves slowly. I think my design work has followed the same arc.`,
  },
  {
    title: "Starting out as a freelance designer",
    category: "design-career",
    tags: ["design", "freelance", "career", "early-career", "craft", "hustle"],
    content: `Freelancing at the beginning is basically a masterclass in figuring out what you're worth and then immediately discounting it because you're scared. I did that. Most people do. You take the work that's available, you charge less than you should, and you tell yourself you're building a portfolio. Which is true. But you're also just surviving and trying to look like you know what you're doing.

The thing that saved me early was that I genuinely loved the craft. Not in a precious way — in a way where I would stay up too late solving a problem not because I had to but because I couldn't leave it alone. That drive covered for a lot of inexperience. Clients can feel when someone actually cares about the work versus when someone is just completing a task.

My early clients were all over the place. Small businesses, bands, nonprofits, the occasional thing that had no clear category. I think that chaos was actually good for me. It meant I couldn't get too comfortable in one mode. Every project required me to learn something new or figure out something I hadn't figured out before.

There was a specific project — I won't name it — where I delivered something I was genuinely proud of and the client hated it. Not because it was bad. Because it wasn't what they expected. That was the first time I understood that design is a communication problem before it's an aesthetic problem. You can make the right thing for the wrong conversation and it lands like a failure even when it isn't one. I've never forgotten that.`,
  },
  {
    title: "My design philosophy",
    category: "design-career",
    tags: ["design", "philosophy", "craft", "opinion", "values", "empathy", "invisible-design"],
    content: `Almost twenty years in I've earned the right to have opinions about this and I'm going to use that right.

Good design is not decoration. That's the first thing. It's not making something pretty. It's making something that works so well and feels so right that the person using it never has to think about the design at all. The best work I've ever done is invisible in that sense. Nobody notices it because it's doing its job.

The thing most designers get wrong — and I've gotten this wrong too — is optimizing for other designers. Making something that will get applause in the portfolio or the awards show but that real people find confusing or cold or just kind of alienating. That's a failure dressed up as success and the industry rewards it more than it should.

What I've come to believe is that empathy is a design skill. Not a soft skill. Not a nice to have. An actual core competency that either makes your work better or its absence makes it worse. The designers I most respect are the ones who are genuinely curious about the person on the other end of what they're making. Not as a user to be optimized. As a human with a life and a context and limited patience.

I'm still figuring things out. That's the honest answer. But I know what I believe and I know what I'm trying to do. That took a long time to be able to say.`,
  },
  {
    title: "The Web3 chapter and walking away",
    category: "design-career",
    tags: ["web3", "crypto", "nft", "career", "transition", "values", "givebutter", "transient-labs"],
    content: `I want to be honest about this one without being preachy because I think the preachy version is both boring and unfair to what the space actually was.

I got into Web3 because the creative possibilities were genuinely interesting to me. The idea that artists could have a direct relationship with their audience and actually own what they made — that wasn't hype, that was a real idea worth exploring. And I explored it. I built things there. I worked with artists who were doing genuinely creative work with the technology. Transient Labs was my Web3 role — the only blockchain/crypto/NFT work in my career.

But there was always a tension I couldn't resolve. The gap between what the technology could be and what the culture around it actually was. The speculation, the noise, the way the financial layer kept eating the creative layer. I kept trying to work in the creative layer and kept finding myself swimming in the financial one.

Walking away wasn't a dramatic moment. It was more like a slow accumulation of realizations. The biggest one was that I wanted my work to be legible to real people. Not just to people who already understood the ecosystem. I wanted to make things that mattered to someone who had never heard the word blockchain and never would. Givebutter is that. The nonprofit sector is that. Real organizations, real causes, real people trying to do something good.

I don't regret the Web3 chapter. I learned things there I couldn't have learned anywhere else. But I know why I left and I'm clear about it in a way that feels clean.`,
  },
  {
    title: "Joining Givebutter and why it matters",
    category: "life-now",
    tags: ["givebutter", "nonprofit", "work", "values", "impact", "design", "staff-designer"],
    content: `I want to be careful not to make this sound like a press release because it's not. It's genuinely personal.

When I was looking at what came next after Web3 I had a list of things I needed to be true about wherever I landed. The work had to matter in a way I could explain to someone who didn't work in tech. The product had to actually help people. And I had to be able to do my best work there — not just execute someone else's vision but actually shape something.

Givebutter checked all of those. But what I didn't fully anticipate was how much the sector itself would get to me. Nonprofits are organizations run by people who chose to work harder for less money because they believe in something. That's the customer. And my job is to make their experience of the platform better — to reduce the friction between them and the people they're trying to help.

That's not abstract to me. Every time we improve a conversion flow or make onboarding clearer or help an organization raise more money, there's a real downstream effect. A shelter gets more funding. A community program keeps its doors open. I'm not the one doing that work but I'm making the tool that makes the tool work. That chain of impact matters to me.

I've been a designer for almost twenty years and this is the first time I've felt like the craft and the cause are fully aligned. That's not nothing. That's actually everything.`,
  },
  {
    title: "Life now — midwest, family, Waylon and Bruno",
    category: "life-now",
    tags: ["life-now", "midwest", "family", "dogs", "waylon", "bruno", "empty-nest", "kansas-city", "horror-films", "live-music"],
    content: `I live a quieter life than I used to and I mean that as a compliment to where I am now, not a criticism of where I was.

The midwest gets a bad reputation from people who've never actually lived here. There's a pace to it that I've come to really value. Things are a little more spread out. People are a little more direct. The noise is lower. And after years of living in places where the energy was very high and very performative, low noise feels like a feature not a bug.

My kids are college-aged which is its own strange thing — and my wife and I are right in the middle of figuring out what empty nest actually means in practice. You spend so long being the people they need and then suddenly the house has a different energy. It's quieter in a way that takes some getting used to. But honestly we're finding our way back to each other in it. We've been going to more live shows — local bands, small venues, the kind of night where you don't know who's playing until you get there and it doesn't matter. That's been good for us. And we've been leaning hard into indie horror. Friday night, something weird and low-budget and genuinely unsettling. That's become a thing. I'm into it.

And then there are the dogs. Waylon first — treeing walker coonhound. If you know the breed you're already laughing. He is an extremely specific kind of chaos — incredibly lovable, completely certain that his nose knows better than any human thought ever could, and constitutionally incapable of ignoring a scent. Walking him is essentially being dragged through the neighborhood by a very enthusiastic detective.

And then there's Bruno. Bruno is a dachshund. Bruno is technically my wife's dog. Bruno has made it very clear that this hierarchy is correct and non-negotiable. He tolerates me. That's the word — tolerates. He's not mean about it. He just has a look that communicates, very efficiently, that I am present in his home under terms he did not set and has not fully accepted. I respect it honestly. There's an integrity to that level of commitment to a preference.

This is the life I built. Intentionally, slowly, by making a series of choices that kept pointing toward the same thing — being somewhere real, doing something that matters, with people I actually love. The dogs are part of that too. Even Bruno.`,
  },
  {
    title: "What I'm building toward",
    category: "life-now",
    tags: ["future", "vision", "givebutter", "ai", "hume", "clint-os", "through-lines", "connection"],
    content: `There's a through-line in everything I've done — the band, the film work, the design work, the Web3 stuff, and now this. It's always been about connection. About making something that lets people feel seen or heard or like they're part of something real.

Givebutter is the most direct version of that I've ever worked on. Like, the platform literally exists to help people raise money for things they care about. Nonprofits, causes, communities. And my job is to make the door wider — to make it easier for more organizations to walk in and actually use it. That's not abstract to me. That matters.

But at the same time I'm watching what's happening with AI and I can't look away. Not because it's shiny — I've been around enough hype cycles to know the difference — but because I think we're at a moment where the tools are finally starting to catch up to what's actually possible. And the Hume project is part of me trying to figure out what that means for how I show up. Not just professionally. Like, what does it mean to put a version of yourself into a tool that lives on your website and talks to people?

That's a weird question. And I don't have a clean answer. But I think the next chapter is about staying in that discomfort and building anyway. Less waiting for permission, more making the thing and seeing what it does.

I'm closer to fifty than I am to thirty and I feel more clear about what I'm doing than I ever have. That's not nothing.`,
  },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getAllMarkdownFiles(dir) {
  const results = [];
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...getAllMarkdownFiles(fullPath));
    } else if (entry.name.endsWith(".md")) {
      results.push(fullPath);
    }
  }
  return results;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  if (!process.env.SUPERMEMORY_API_KEY) {
    throw new Error("Missing SUPERMEMORY_API_KEY env var");
  }

  const client = new Supermemory({ apiKey: process.env.SUPERMEMORY_API_KEY });

  // ── Step 1: Delete all stale content ───────────────────────────────────────
  console.log("\n🗑️  Deleting all stale Supermemory entries...");

  try {
    await client.documents.deleteBulk({ containerTags: [KNOWLEDGE_CONTAINER] });
    console.log(`   ✓ Cleared container: ${KNOWLEDGE_CONTAINER}`);
  } catch (err) {
    console.warn(`   ⚠ Could not clear ${KNOWLEDGE_CONTAINER}:`, err.message);
  }

  try {
    await client.documents.deleteBulk({ containerTags: [MEMORIES_CONTAINER] });
    console.log(`   ✓ Cleared container: ${MEMORIES_CONTAINER}`);
  } catch (err) {
    console.warn(`   ⚠ Could not clear ${MEMORIES_CONTAINER}:`, err.message);
  }

  // Give Supermemory a moment to process the deletes
  await new Promise((r) => setTimeout(r, 2000));

  // ── Step 2: Re-ingest knowledge files ──────────────────────────────────────
  console.log("\n📚 Ingesting knowledge files → clintos-knowledge...");

  const knowledgeFiles = getAllMarkdownFiles(KNOWLEDGE_DIR);
  console.log(`   Found ${knowledgeFiles.length} markdown files\n`);

  let kAdded = 0, kFailed = 0;
  for (const filePath of knowledgeFiles) {
    const content = readFileSync(filePath, "utf-8");
    const relPath = relative(KNOWLEDGE_DIR, filePath);
    process.stdout.write(`   Adding: ${relPath}... `);
    try {
      await client.add({
        content,
        containerTag: KNOWLEDGE_CONTAINER,
        metadata: { source_file: relPath },
      });
      console.log("✓");
      kAdded++;
    } catch (err) {
      console.log(`✗ (${err.message})`);
      kFailed++;
    }
  }

  // ── Step 3: Re-ingest personal memories ────────────────────────────────────
  console.log("\n🧠 Ingesting personal narrative memories → clintos-memories...");

  let mAdded = 0, mFailed = 0;
  for (const memory of MEMORIES) {
    const formatted = `# ${memory.title}\nCategory: ${memory.category}\nTags: ${memory.tags.join(", ")}\n\n${memory.content}`;
    process.stdout.write(`   Adding: "${memory.title}"... `);
    try {
      await client.add({ content: formatted, containerTag: MEMORIES_CONTAINER });
      console.log("✓");
      mAdded++;
    } catch (err) {
      console.log(`✗ (${err.message})`);
      mFailed++;
    }
  }

  // ── Summary ────────────────────────────────────────────────────────────────
  console.log("\n────────────────────────────────────────");
  console.log(`Knowledge files:  ${kAdded} added, ${kFailed} failed`);
  console.log(`Personal memories: ${mAdded} added, ${mFailed} failed`);
  console.log("────────────────────────────────────────");
  console.log("\n✅ Supermemory reset complete. Fresh content is live.\n");
}

main().catch((err) => {
  console.error("\nReset error:", err.message);
  process.exit(1);
});
