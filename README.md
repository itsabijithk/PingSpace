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
- Responsive layout, dark/light theme toggle and search

## Stack

React 18, Vite, Tailwind CSS, Lucide, Node.js, Express, MongoDB/Mongoose, Socket.IO, JWT, bcryptjs.

## Run locally

Requirements: Node.js 18+ and MongoDB 6+ (local or Atlas).

```bash
git clone https://github.com/itsabijithk/PingSpace.git
cd PingSpace
npm install
cp server/.env.example server/.env
# Set MONGODB_URI and JWT_SECRET in server/.env
npm run dev
```

The Vite client runs at http://localhost:5173 and the API at http://localhost:5000. The Vite dev server proxies `/api` and `/socket.io` to the backend. For production, set `CLIENT_URL` and `VITE_API_URL` as appropriate, then run `npm run build` and `npm start`.

Optional: seed a demo account and conversations (requires reachable MongoDB):

```bash
npm run seed
```

Demo credentials: `demo@pingspace.app` / `PingSpace123!`.

## Environment

See [`server/.env.example`](server/.env.example). Never commit `.env` or real credentials. `JWT_SECRET` should be a long random value.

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
| DELETE | `/api/messages/:id` | Delete your message |
| POST | `/api/messages/:id/reactions` | Toggle emoji reaction (`{ emoji }`) |

Socket events: `conversation:join`, `message:new`, `typing:start`, `typing:stop`, and `presence:update`. Socket authentication uses `socket.handshake.auth.token`.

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

## Future improvements

- Image/file uploads backed by object storage
- Read receipts, message editing and pagination
- Account verification, password reset and refresh-token rotation
- End-to-end encrypted conversations
- Automated tests and deployment workflow

## License

MIT. See [LICENSE](LICENSE).
