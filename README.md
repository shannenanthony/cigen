# CIGEN

A restaurant platform: an AI agent takes orders and table bookings by voice, and the owner and kitchen see them live.

![Owner dashboard](docs/cg-home.jpg)

| Live orders | Kitchen screen |
|---|---|
| ![Orders](docs/cg-orders.jpg) | ![Kitchen](docs/cg-kitchen.jpg) |

Screenshots use sample data.

## What it does

- **Owner dashboard:** sales overview, live order board, reservations, flip-book menu and staff management.
- **Kitchen screen:** separate login, with orders moving from New to Cooking to Ready.
- **AI voice agent:** takes orders and bookings in Hindi, English and Hinglish from the browser.
- **Reliable prices:** the AI never makes up a price. Every price comes from the database.
- **Access control:** Supabase Row Level Security keeps kitchen and waiter accounts to orders only.

## Built with

- **Dashboard:** Next.js 16, React 19, TypeScript, Tailwind CSS
- **Data and login:** Supabase (Postgres)
- **AI:** Gemini Live for voice

## Run it

This repository holds the frontend. The voice agent's server is private, so calls and staff editing need that server running.

1. Copy `.env.example` to `.env.local` and add your own Supabase keys.
2. Run `npm install`, then `npm run dev`
3. Open http://localhost:3000

