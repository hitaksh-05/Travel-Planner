# 🌍 GlobeTrotter — Plan less. Travel more.

GlobeTrotter is a full-stack, personalized multi-city travel planning platform designed to transform complex travel ideas into day-by-day itineraries, real-time budget analytics, 3D route mapping, and shareable trip workspaces with persistent MongoDB storage and JWT authentication.

---

## ✨ Features

- **🔐 Real JWT Authentication & Authorization**: Secure authentication with 15-minute Access Tokens and 7-day Refresh Tokens stored in encrypted `HttpOnly`, `SameSite=Lax` cookies. Strict server-side ownership checks on all trip modifications.
- **💾 Persistent MongoDB Atlas Database**: Production Mongoose models (`User`, `Trip`, `City`, `Activity`) with indexed queries, cached connection pooling, and automatic database seeding.
- **🌐 3D Interactive Globe**: Three.js interactive globe with destination markers, flight path arcs, smooth rotation, mouse parallax, and `prefers-reduced-motion` compliance.
- **🗺️ Multi-City Stop Chain Engine**: Add, reorder, and configure stay durations across 15+ global destinations with real coordinates.
- **📍 Leaflet / OpenStreetMap Route Maps**: Interactive map with city markers and connected route paths.
- **📊 Recharts Budget Analytics**: Visual category breakdowns (Transport, Accommodation, Activities, Food, Misc) and daily spending metrics.
- **⚡ 1-Click Smart Budget Optimizer**: Rule-based optimization algorithm that detects over-budget trips and auto-applies itemized accommodation and activity savings.
- **🛡️ 0–100 Trip Health Score**: Real-time evaluation of schedule density, budget headroom, and travel flow.
- **📅 Flexible Itinerary Views**: Toggle between Timeline, List, and Calendar schedule grid views.
- **🔗 Public Trip Sharing & 1-Click Cloning**: Instant shareable read-only trip URLs (`/share/[tripId]`) with a **Copy Trip** clone feature for companions.
- **💱 Multi-Currency Support**: Switch between INR (₹), USD ($), EUR (€), and GBP (£) on the fly.
- **🎨 Emerald Ink & Champagne Aesthetic**: Tailored color palette (`#064E3B`, `#F8E7C9`, `#F8F7F4`) with responsive design from 320px mobile to 1440px desktop.

---

## 🛠️ Technology Stack

- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript 5
- **Database**: MongoDB Atlas / Mongoose ODM
- **Authentication**: JSON Web Tokens (JWT) + bcryptjs + HTTP-only cookies
- **Validation**: Zod schema validation
- **3D Engine**: Three.js
- **Data Visualization**: Recharts
- **Mapping**: Leaflet / OpenStreetMap
- **Styling**: Tailwind CSS v4
- **Icons**: Lucide React

---

## 🚀 Getting Started

### 1. Prerequisites
- Node.js 18+ installed
- MongoDB instance (local or MongoDB Atlas connection URI)

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

Configure your secrets:
```env
MONGODB_URI=mongodb://127.0.0.1:27017/globetrotter
JWT_ACCESS_SECRET=your_jwt_access_secret_key_here
JWT_REFRESH_SECRET=your_jwt_refresh_secret_key_here
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Run Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 5. Production Build & Test
```bash
npm run build
npm run start
```

---

## 🔑 Demo Credentials

A seeded demo account is pre-configured out of the box:
- **Email**: `alex.morgan@globetrotter.io`
- **Password**: `demo123456`
*(Or click the "One-Click Demo Account" shortcut on the login page)*

---

## 📂 Project Architecture

```
globetrotter/
├── app/
│   ├── api/
│   │   ├── auth/              # JWT Register, Login, Refresh, Logout, Me, Reset
│   │   ├── trips/             # Authenticated Trip CRUD & Copy API
│   │   ├── cities/            # Search & Filter Cities API
│   │   ├── activities/        # Activities Query API
│   │   ├── share/[id]/        # Public Trip Share API
│   │   └── user/profile/      # Profile & Settings API
│   ├── dashboard/             # Authenticated Dashboard
│   ├── trips/                 # Trips List, New Trip Wizard, and Trip Workspace
│   ├── share/[id]/            # Public Read-only Share Page
│   ├── login/ & signup/       # Auth Pages
│   ├── profile/               # Settings & Saved Destinations
│   ├── privacy/ & terms/      # Legal & Privacy Pages
│   ├── not-found.tsx          # Custom 404 Page
│   ├── error.tsx              # Error Boundary
│   ├── robots.ts & sitemap.ts # Dynamic SEO
│   └── page.tsx               # Redesigned Landing Page with 3D Globe
├── components/
│   ├── Globe3D.tsx            # Three.js Interactive 3D Globe
│   ├── ProductWorkspacePreview.tsx # Interactive Live Preview
│   ├── TripMap.tsx            # Leaflet Route Map
│   ├── BudgetChart.tsx        # Recharts Analytics
│   ├── HealthScoreGauge.tsx   # Trip Health Score
│   └── Navbar.tsx & Footer.tsx # Layout Navigation
├── models/                    # Mongoose Models (User, Trip, City, Activity)
├── lib/
│   ├── auth/                  # JWT & Session Token Helpers
│   ├── db/                    # Cached Mongoose Connection
│   ├── services/              # Business Logic & Seeding Services
│   ├── validation/            # Zod Validation Schemas
│   └── context/AuthContext.tsx # Frontend Auth State Layer
└── types/                     # TypeScript Interfaces
```

---

## 🛡️ Security & Privacy
- Passwords hashed with bcrypt (salt rounds = 10).
- Tokens stored exclusively in HTTP-only, secure cookies.
- Server-side route handlers verify trip ownership (`trip.userId === authenticatedUser.id`) before any read, update, or deletion.
- Private trips return 404/403 to unauthenticated requests.
- Password hashes are explicitly excluded from all API responses.
