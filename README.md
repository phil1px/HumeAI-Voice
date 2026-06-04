# Digital Twin Portfolio Chatbot

An interactive AI-powered digital twin that represents you through a real-time conversational avatar. This project combines a wireframe animated head with lip-sync, conversational intelligence powered by Claude AI, and natural voice responses generated using a Hume voice clone.

The goal is to create a personalized portfolio experience where visitors can have a natural conversation with your digital twin, learn about your skills, projects, experience, and interact as if they were speaking directly with you.

## Features

### 🎭 Real-Time Digital Avatar

* Animated wireframe head visualization
* Real-time facial movement and lip-sync
* Lightweight and responsive rendering
* Suitable for portfolio websites and personal branding

### 🧠 AI-Powered Conversations

* Integration with Claude AI for natural dialogue
* Context-aware conversations
* Customizable personality and knowledge base
* Portfolio-focused question answering

### 🎤 Voice Cloning with Hume

* Human-like voice responses
* Personalized voice clone
* Low-latency speech generation
* Natural conversational flow

### 💼 Portfolio Assistant

The chatbot can answer questions about:

* Professional background
* Technical skills
* Work experience
* Projects and case studies
* Services offered
* Contact information
* Career achievements

## Architecture

```text
User
 │
 ▼
Frontend Avatar
(Wireframe Head + Lip Sync)
 │
 ▼
Speech Input
 │
 ▼
Claude AI
(Conversation Engine)
 │
 ▼
Generated Response
 │
 ▼
Hume Voice Clone
(Text-to-Speech)
 │
 ▼
Audio + Lip Sync Animation
 │
 ▼
User
```

## Tech Stack

### Frontend

* React
* TypeScript
* Three.js / WebGL
* Web Audio API

### AI

* Claude AI API
* Prompt Engineering
* Conversation Context Management

### Voice

* Hume AI
* Voice Cloning
* Real-Time Speech Synthesis

### Animation

* Lip-sync engine
* Facial animation system
* Audio-driven mouth movement

## Use Cases

### Personal Portfolio

Allow visitors to talk directly with an AI version of you and explore your experience naturally.

### Professional Showcase

Demonstrate expertise in:

* AI integration
* Conversational interfaces
* Voice technologies
* Real-time web applications
* Interactive user experiences

### Digital Identity

Create a persistent digital representative capable of engaging with visitors 24/7.

## Installation

```bash
git clone https://github.com/yourusername/digital-twin-portfolio-chatbot.git

cd digital-twin-portfolio-chatbot

npm install
```

## Environment Variables

Create a `.env` file:

```env
CLAUDE_API_KEY=your_claude_api_key
HUME_API_KEY=your_hume_api_key
```

## Run Locally

```bash
npm run dev
```

Application will be available at:

```text
http://localhost:3000
```

## Future Enhancements

* Full facial rigging and expressions
* Emotion-aware voice responses
* Long-term memory system
* Resume and project ingestion
* Multi-language support
* Video avatar support
* RAG-based portfolio knowledge base

## Project Vision

Traditional portfolios are static. This project transforms a portfolio into an interactive digital experience where visitors can speak directly with an AI representation of the portfolio owner.

By combining conversational AI, voice cloning, and avatar animation, the digital twin becomes a more engaging and memorable way to present professional experience and expertise.

## License

MIT License

---

**Digital Twin Portfolio Chatbot** — Turning portfolios into conversations. 🚀
