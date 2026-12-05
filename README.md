# PingSpace

A real-time messaging app built with React, Vite, Express, MongoDB and Socket.IO. Designed as a polished portfolio project with secure JWT authentication and a responsive dark-first interface.

## Features

- Register and sign in with bcrypt-hashed passwords and JWTs
- Profile display names, bios and avatar URLs
- Search registered users and start private conversations
- Create group chats and browse recent conversations
- Persistent one-to-one and group messages stored in MongoDB
- Real-time message delivery, online presence and typing indicators with Socket.IO
- Message reactions and sender-only deletion
- Responsive desktop and mobile layouts with four persistent themes
- PingSpace AI conversations and saved assistant history
- Private image and document attachments with authenticated downloads
- One-to-one WebRTC audio/video calls with Socket.IO signaling

## Stack

React 18, Vite, Tailwind CSS, Lucide, Node.js, Express, MongoDB/Mongoose, Socket.IO, JWT, bcryptjs, and Google's Gemini SDK.

## Run locally

Requirements: Node.js 22+ and MongoDB 6+ (local or Atlas). The Gemini Node SDK version in the server dependencies requires Node.js 22 or newer.

```bash
git clone https://github.com/itsabijithk/PingSpace.git
cd PingSpace
npm install
npm --prefix client install
npm --prefix server install
cp server/.env.example server/.env
# Set MONGODB_URI and JWT_SECRET in server/.env. Set GEMINI_API_KEY to enable PingSpace AI.
npm run dev
```

The Vite client runs at http://localhost:5173 and the API at http://localhost:5000. The Vite dev server proxies `/api` and `/socket.io` to the backend. For a separate Vercel frontend and Render backend, see the deployment section below.

Optional: seed a demo account and conversations (requires reachable MongoDB). **Only use this with a disposable development database:** the seed script deletes all conversations and messages, and removes existing users whose email ends in `@pingspace.app` before adding demo data. Never run it against production or any database containing data you want to keep.

```bash
npm run seed
```

Demo credentials: `demo@pingspace.app` / `PingSpace123!`.

## Environment

See [`server/.env.example`](server/.env.example). Never commit `.env` or real credentials. `JWT_SECRET` should be a long random value.

PingSpace AI uses Gemini. Store `GEMINI_API_KEY` only in the server environment, never in a `VITE_` variable or client bundle. The model is configurable with `GEMINI_MODEL` and defaults to `gemini-3.5-flash-lite`. File uploads are stored privately in `server/uploads` during development; the directory is excluded from Git. Production deployments should use durable private object storage through the storage adapter (`put`, `open`, `remove`).

## Deploying to Vercel and Render

Import the GitHub repository into Vercel and set the Project Root Directory to `client`. Vercel should use the Vite framework, `npm run build`, and `dist` as the output directory. Set `VITE_API_URL` to the public Render service origin. `VITE_SOCKET_URL` is optional and defaults to `VITE_API_URL`. These are public browser configuration values; never put database or AI credentials in Vercel's `VITE_` variables. Redeploy after changing them.

Create a Render Web Service from the same repository with Root Directory `server`, Build Command `npm ci`, Start Command `npm start`, and Health Check Path `/api/health`. Set `CLIENT_URL` to the production Vercel origin. Configure `MONGODB_URI`, a strong `JWT_SECRET`, and `GEMINI_API_KEY` in Render's secret environment settings. Render supplies `PORT`; the server binds to `0.0.0.0` and uses it. The frontend must connect to the Render origin for both `/api` requests and Socket.IO over TLS.

The attachment adapter currently writes to local disk. Do not use Render's ephemeral filesystem for production attachments; use durable private object storage or a paid persistent disk. Call signaling and rate limits are process-local, so keep one backend instance unless shared storage and a Socket.IO adapter are added. Review Render's current free-service limitations before choosing a plan.

## Audio and video calls

Calls are supported in direct conversations. The browser needs microphone access for audio and microphone plus camera access for video. Production sites must use HTTPS; `localhost` is allowed for development. STUN is configured through `STUN_URLS` and defaults to Google's public STUN endpoint.

For reliable calls across restrictive networks, deploy a TURN server such as Coturn and configure `TURN_URLS` and `TURN_SHARED_SECRET` in the server environment. PingSpace generates short-lived TURN credentials for authenticated users; the shared secret stays on the server. Set `TURN_CREDENTIAL_TTL_SECONDS` to control their lifetime. TURN infrastructure, DNS, TLS, and its UDP/TCP ports must be available in the deployment network.

## API overview

All protected routes use `Authorization: Bearer <token>`.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Sign in |
| GET | `/api/auth/me` | Current profile |
| PATCH | `/api/users/profile` | Update profile |
| GET | `/api/users?search=...` | Search users |
| GET | `/api/conversations` | List conversations |
| POST | `/api/conversations` | Start private chat or create a group (`{ participantId }` or `{ name, participantIds }`) |
| GET | `/api/messages/:conversationId` | Fetch recent messages |
| POST | `/api/messages` | Send message (`{ conversationId, text }`) |
| POST | `/api/messages/:conversationId/attachments` | Upload one private message attachment (multipart form) |
| GET | `/api/messages/:id/attachments/:attachmentId` | Download an attachment as a conversation participant |
| DELETE | `/api/messages/:id` | Delete your message |
| POST | `/api/messages/:id/reactions` | Toggle emoji reaction (`{ emoji }`) |
| GET | `/api/calls/ice-servers` | Get STUN and short-lived TURN configuration |

Socket events include message, typing, presence, and call signaling (`call:request`, `call:accept`, `call:reject`, `call:offer`, `call:answer`, `call:ice-candidate`, `call:end`). Socket authentication uses `socket.handshake.auth.token`; signaling is restricted to the two authenticated participants in a direct conversation.

## Screenshots

Add screenshots of the sign-in page and active chat here once captured.

## Project layout

```text
client/                 React + Vite frontend
  src/components/        Reusable UI
  src/context/           Authentication state
  src/pages/             Sign-in and chat views
server/
  config/                Database connection
  controllers/           Request handlers
  middleware/            Authentication and errors
  models/                Mongoose schemas
  routes/                REST endpoints
  sockets/               Socket.IO behavior
  seed.js                Demo data
```

## Deployment notes

- Configure a shared rate-limit store before running multiple Express instances; the default limiter store is in-memory.
- Call sessions are held in the backend process memory. Run one backend instance for calls, or add a shared call-session store alongside a Socket.IO adapter before horizontal scaling. Sticky sessions alone do not share call state.
- Account verification, password reset and refresh-token rotation
- End-to-end encrypted conversations
- Back up MongoDB and private attachment storage together.

## License

MIT. See [LICENSE](LICENSE).
