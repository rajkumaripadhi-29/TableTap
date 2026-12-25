# TableTap — QR-Based Restaurant Ordering & Order Management

**TableTap** is a single-restaurant **MERN stack** (MongoDB, Express.js, React, Node.js) web application for QR-based dine-in ordering and role-based restaurant operations. Customers scan a table QR code to browse the menu and place orders without creating an account, while kitchen staff, waiters, cashiers, and administrators collaborate through a shared order lifecycle backed by MongoDB.

> **Status Note:** This repository is a local development and assessment project. It is **not deployed** to a public server, and the existing application source code has been kept intact.

---

## Table of Contents

1. [Problem Statement & Project Objectives](#1-problem-statement--project-objectives)
2. [Features & Functionality](#2-features--functionality)
3. [API Endpoints & Data Models](#3-api-endpoints--data-models)
4. [Technologies Used](#4-technologies-used)
5. [MERN Architecture](#5-mern-architecture)
6. [Project Folder Structure](#6-project-folder-structure)
7. [Installation & Environment Configuration](#7-installation--environment-configuration)
8. [MongoDB Connection Instructions](#8-mongodb-connection-instructions)
9. [Database Seeding & Demo Login Credentials](#9-database-seeding--demo-login-credentials)
10. [Running Frontend & Backend](#10-running-frontend--backend)
11. [Application Screenshots](#11-application-screenshots)
12. [Demo Video](#12-demo-video)
13. [AI-Assisted Development Experience](#13-ai-assisted-development-experience)
14. [Code0 VS Code Extension Usage](#14-code0-vs-code-extension-usage)
15. [Future Enhancements](#15-future-enhancements)

---

## 1. Problem Statement & Project Objectives

### Problem Statement
Traditional dine-in restaurants often rely on printed menus, manual note-taking by waitstaff, verbal kitchen handoffs, and disconnected billing processes. During busy service hours this leads to order errors, longer wait times, unclear order status across teams, and slower table turnover.

### Project Objectives
- Enable **frictionless, account-free ordering** directly from a table QR link (`/table/:tableNumber`).
- Provide a **single source of truth** in MongoDB connecting customers, kitchen staff, waiters, cashiers, and administrators.
- Enforce **strict role-based order transitions** (`Placed → Preparing → Ready → Delivered → Paid`) so each staff role only performs its designated actions.
- Allow restaurant administrators to **manage menus, tables, downloadable QR codes, staff accounts, and paid order history** from one dashboard.
- Implement **secure authentication and OTP-based password recovery** for staff and admin accounts.

---

## 2. Features & Functionality

### Customer Interface (`/table/:tableNumber`)
- **No login required** — guests open the table URL directly (via QR code or demo link).
- **Table validation** — verifies the table exists and is active via `GET /api/tables/:tableNumber/public`.
- **Categorized menu browsing** — displays only items marked `available: true`, grouped by category (`Starters`, `Main Course`, `Desserts`, `Beverages`, etc.).
- **In-page shopping cart** — side panel supporting add, increment, decrement, item removal, and optional special instructions (up to 500 characters). Cart state lives in React memory until submitted (unsubmitted items reset on refresh).
- **Server-validated order placement** — `POST /api/orders` checks table status and menu availability, enforces integer quantities (`1–50`), recalculates `totalAmount` on the server, and generates a unique order number (`TT-<8 digits>-<2 digits>`).
- **In-page order confirmation** — after submission, a **Your Orders** panel appears at the top of the table page showing the order number, timestamp, and **Order Confirmed** badge. Confirmed order summaries persist for the tab in `sessionStorage` (`tabletap_orders_<tableNumber>`).
- **Order tracking note** — the backend exposes a public endpoint (`GET /api/orders/track/:orderNumber`) returning order items, total, order status, and payment status; however, a **dedicated live order tracking UI page is not yet implemented** in the frontend.

### Staff Dashboards (`/staff`)
All staff views require JWT authentication, enforce role permissions server-side, and **auto-refresh every 4 seconds** via HTTP polling (rather than WebSockets).

- **Kitchen (`kitchen`)**
  - Displays `Placed` and `Preparing` orders sorted **oldest first** (`createdAt` ascending).
  - Enforced status transitions: `Placed → Preparing → Ready`.
- **Waiter (`waiter`)**
  - Displays `Ready` orders awaiting table delivery.
  - Enforced status transition: `Ready → Delivered`.
- **Cashier (`cashier`)**
  - Displays `Delivered` orders sorted **newest first** on the client.
  - **Print bill** button with dedicated `@media print` styling that isolates a single order receipt (note: the receipt header currently displays a `Restaurant: —` placeholder).
  - Records manual payments with method selection (`Cash`, `UPI`, or `Card`) and marks the order `Paid`.

### Admin Dashboard (`/admin`)
Protected by JWT and restricted to the `admin` role across five tabs (orders auto-poll every 4 seconds):

- **Overview** — KPI stat cards (**Total orders**, **Active orders**, **Completed (Paid)**, **Paid revenue**), active unpaid orders grouped by status phase, and completed paid order history with a **Delete All** action (`DELETE /api/orders/history`) to free MongoDB storage.
- **Menu** — Full CRUD (`GET /api/menu/all`, `POST`, `PUT`, `DELETE`) for dish name, description, price (`₹`), category, optional image URL, and availability.
- **Tables & QR** — Add/delete tables and generate downloadable PNG QR codes (`qrcode` library) pointing to `<origin>/table/<tableNumber>`.
- **Staff** — Full CRUD (`GET`, `POST`, `PUT`, `DELETE`) for `kitchen`, `waiter`, and `cashier` accounts (admin accounts cannot be deleted through this endpoint).
- **Security** — Change password form for the signed-in admin account (`POST /api/auth/admin/change-password`).

### Authentication, Security & Password Recovery (`/login`)
- **JWT authentication** (`12h` token expiry) stored in `sessionStorage` (`tabletap_token`, `tabletap_user`) with an Axios interceptor that attaches `Authorization: Bearer <token>` and clears the session on `401` responses.
- **Password hashing** with `bcryptjs` (salt rounds: `10`).
- **3-step Forgot Password flow** (Forgot Password → Verify OTP → Reset Password → Success):
  - Uses `nodemailer` with Gmail SMTP (`GMAIL_USER`, `GMAIL_APP_PASSWORD`).
  - 6-digit OTP generated with `crypto.randomInt`, hashed with SHA-256, verified via `crypto.timingSafeEqual`.
  - 10-minute OTP and reset-token TTL, maximum 5 OTP verification attempts, 60-second resend cooldown, and in-memory IP-based rate limiters (`forgotPasswordLimiter`, `verifyOtpLimiter`, `resetPasswordLimiter`).
  - Generic responses prevent email enumeration on `/forgot-password`.

### Landing Page (`/`) & Responsive UI
- Hero section with restaurant QR-ordering illustration (`client/src/assets/hero-tabletap.jpg`), direct links to **Staff / Admin Login** (`/login`) and **Try customer demo** (`/table/01`), and an interactive **Fresh from the grill** specials toggle card (auto-cycles every 2.4s or pauses on manual click).
- Responsive layouts with breakpoints at `900px` and `650px` in `client/src/styles.css`.

---

## 3. API Endpoints & Data Models

### REST API Endpoints

| Group | Method | Endpoint | Access | Description |
| --- | --- | --- | --- | --- |
| **Health** | `GET` | `/api/health` | Public | API health check |
| **Auth** | `POST` | `/api/auth/login` | Public | Authenticate staff/admin and return 12h JWT |
| | `GET` | `/api/auth/me` | Authenticated | Return current user profile (without password) |
| | `GET` | `/api/auth/staff` | `admin` | List all non-admin staff accounts |
| | `POST` | `/api/auth/staff` | `admin` | Create a kitchen, waiter, or cashier account |
| | `PUT` | `/api/auth/staff/:id` | `admin` | Update staff details or password |
| | `DELETE` | `/api/auth/staff/:id` | `admin` | Delete a non-admin staff account |
| | `POST` | `/api/auth/admin/change-password` | `admin` | Change the signed-in admin's password |
| | `POST` | `/api/auth/forgot-password` | Public (rate-limited) | Email a 6-digit reset OTP (10 req / 15 min / IP) |
| | `POST` | `/api/auth/verify-otp` | Public (rate-limited) | Verify OTP and issue reset token (20 req / 15 min / IP) |
| | `POST` | `/api/auth/reset-password` | Public (rate-limited) | Reset password with valid token (10 req / 15 min / IP) |
| **Menu** | `GET` | `/api/menu` | Public | List available menu items |
| | `GET` | `/api/menu/all` | `admin` | List all menu items (including unavailable) |
| | `POST` | `/api/menu` | `admin` | Create a menu item |
| | `PUT` | `/api/menu/:id` | `admin` | Update a menu item |
| | `DELETE` | `/api/menu/:id` | `admin` | Delete a menu item |
| **Tables** | `GET` | `/api/tables` | `admin` | List all restaurant tables |
| | `GET` | `/api/tables/:tableNumber/public` | Public | Check if a table exists and is active |
| | `POST` | `/api/tables` | `admin` | Add a new table |
| | `PATCH` | `/api/tables/:id` | `admin` | Update table `isActive` status |
| | `DELETE` | `/api/tables/:id` | `admin` | Delete a table |
| **Orders** | `POST` | `/api/orders` | Public | Place a customer order (server-validated totals) |
| | `GET` | `/api/orders/track/:orderNumber` | Public | Fetch order status summary *(no frontend UI yet)* |
| | `GET` | `/api/orders` | Staff & Admin | Role-filtered order list sorted oldest first |
| | `PATCH` | `/api/orders/:id/status` | `admin`, `kitchen`, `waiter` | Advance order status with transition checks |
| | `PATCH` | `/api/orders/:id/payment` | `admin`, `cashier` | Mark order `Paid` (`Cash`, `UPI`, or `Card`) |
| | `DELETE` | `/api/orders/history` | `admin` | Delete all `Paid` orders from history |

### Mongoose Models (`server/models/`)

- **`User`** — `name`, `email` (unique, lowercase), `password` (bcrypt hash), `role` (`admin` | `kitchen` | `waiter` | `cashier`), plus hidden (`select: false`) OTP/reset-token hash, expiry, attempt count, and last-sent timestamp fields.
- **`MenuItem`** — `name`, `description`, `price` (non-negative), `category`, `image`, `available`.
- **`RestaurantTable`** — `tableNumber` (unique string, seeded as `01`–`10`), `isActive`.
- **`Order`** — `orderNumber` (unique), `tableNumber` (indexed), `items[]` (`menuItem` ref, `name`, `price`, `quantity`), `totalAmount`, `orderStatus` (`Placed` | `Preparing` | `Ready` | `Delivered`), `paymentStatus` (`Unpaid` | `Paid`), `paymentMethod` (`Cash` | `UPI` | `Card` | `""`), `notes`.

---

## 4. Technologies Used

| Layer | Technology | Version (from `package.json`) | Purpose |
| --- | --- | --- | --- |
| **Frontend** | React | `^18.3.1` | Component-based UI |
| | Vite | `^6.0.5` | Dev server & production bundler |
| | React Router DOM | `^6.28.1` | Client-side routing |
| | Axios | `^1.7.9` | HTTP client & JWT/401 interceptors |
| | Lucide React | `^0.468.0` | UI icon library |
| | qrcode | `^1.5.4` | Client-side PNG QR code generation |
| **Backend** | Node.js | `18+` (recommended) | ES-module JavaScript runtime |
| | Express | `^4.21.2` | REST API framework |
| | Mongoose | `^8.9.5` | MongoDB ODM & schema validation |
| | jsonwebtoken | `^9.0.2` | JWT signing & verification |
| | bcryptjs | `^2.4.3` | Password hashing |
| | cors | `^2.8.5` | Cross-origin resource sharing |
| | dotenv | `^16.4.5` | Environment variable loading |
| | Nodemailer | `^11.2.0` | Gmail SMTP OTP email delivery |
| | nodemon *(dev)* | `^3.1.9` | Auto-restarting dev server |
| **Database** | MongoDB | Atlas or local | Document database for users, menu, tables, orders |

---

## 5. MERN Architecture

```mermaid
flowchart LR
    subgraph Clients["Browser Clients"]
        C["Customer<br/>(/table/:tableNumber)"]
        S["Staff: Kitchen / Waiter / Cashier<br/>(/staff)"]
        A["Admin<br/>(/admin)"]
    end

    subgraph Frontend["Frontend — React + Vite (:5173)"]
        UI["App.jsx + React Router"]
        AX["Axios Client (api.js)<br/>Bearer JWT + 401 Interceptor"]
        QR["qrcode (PNG Generator)"]
    end

    subgraph Backend["Backend — Node.js + Express (:5000)"]
        API["REST Routes<br/>/auth, /menu, /tables, /orders"]
        MW["Middleware<br/>protect + allowRoles + Rate Limiters"]
        ML["Mailer Utility<br/>(Nodemailer)"]
    end

    subgraph Data["Data & External Services"]
        DB[("MongoDB<br/>(Mongoose ODM)")]
        SMTP["Gmail SMTP<br/>(Optional: OTP Reset)"]
    end

    C & S & A --> UI
    UI --> QR
    UI --> AX
    AX -- "HTTP JSON (4s polling on dashboards)" --> API
    API --> MW --> DB
    API --> ML --> SMTP
```

**Data flow highlights:**
- Customers place orders directly through public endpoints; totals are always recomputed server-side from MongoDB prices.
- Staff and Admin dashboards use **4-second HTTP polling** against `GET /api/orders` to keep queues synchronized across roles without WebSocket complexity.

---

## 6. Project Folder Structure

```text
TableTap/
├── client/
│   ├── src/
│   │   ├── assets/
│   │   │   └── hero-tabletap.jpg
│   │   ├── api.js              # Axios instance, token keys, JWT/401 interceptors
│   │   ├── apiExport.js        # Re-exports configured Axios instance
│   │   ├── App.jsx             # Routes, Home, Login/OTP, Admin, Staff, Customer
│   │   ├── main.jsx            # React root & BrowserRouter mount
│   │   └── styles.css          # Layout, responsive & @media print styles
│   ├── .env                    # Local only (gitignored — do not commit)
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.js
├── docs/
│   └── screenshots/            # Genuine application screenshots
│       ├── admin.png
│       ├── cashier.png
│       ├── customer-ordering.png
│       ├── kitchen.png
│       ├── landing.png
│       ├── login.png
│       ├── order-confirmation.png
│       └── waiter.png
├── server/
│   ├── config/
│   │   └── db.js               # Mongoose connection helper
│   ├── middleware/
│   │   └── auth.js             # JWT protect() & role allowRoles() guards
│   ├── models/
│   │   ├── MenuItem.js
│   │   ├── Order.js
│   │   ├── RestaurantTable.js
│   │   └── User.js
│   ├── routes/
│   │   ├── auth.js             # Login, staff CRUD, admin password, OTP reset
│   │   ├── menu.js             # Menu CRUD
│   │   ├── orders.js           # Place, track, filter, status, payment, history clear
│   │   └── tables.js           # Table CRUD & public table validation
│   ├── utils/
│   │   └── mailer.js           # Nodemailer Gmail SMTP OTP email sender
│   ├── .env                    # Local only (gitignored — do not commit)
│   ├── package.json
│   ├── package-lock.json
│   ├── seed.js                 # Idempotent demo seed script
│   └── server.js               # Express entry point & middleware setup
├── .gitignore
└── README.md
```

---

## 7. Installation & Environment Configuration

### Prerequisites
- **Node.js 18+** and **npm**
- **MongoDB Atlas** cluster (recommended) or a local MongoDB instance
- *(Optional)* A **Gmail account with an App Password** if you want to test the Forgot Password OTP email flow

### Clone and Install Dependencies

```bash
git clone https://github.com/rajkumaripadhi-29/TableTap.git
cd TableTap

# Install backend dependencies
cd server
npm install

# Install frontend dependencies
cd ../client
npm install
```

### Environment Variables

Create the following `.env` files locally (both are ignored by `.gitignore`; **never commit real credentials**):

#### Backend: `server/.env`

| Variable | Required | Default / Format | Purpose (verified in source) |
| --- | --- | --- | --- |
| `MONGO_URI` | **Yes** | MongoDB connection URI | Used in `server/config/db.js` to connect via Mongoose |
| `JWT_SECRET` | **Yes** | Long random secret string | Signs & verifies JWTs in `server/routes/auth.js` and `server/middleware/auth.js` |
| `CLIENT_ORIGIN` | No | `http://localhost:5173` | Allowed CORS origin(s); supports comma-separated list in `server/server.js` |
| `PORT` | No | `5000` | Express server port in `server/server.js` |
| `NODE_ENV` | No | *(unset)* | Includes error `detail` in 500 JSON responses when set to `development` |
| `GMAIL_USER` | No | Gmail address | Optional SMTP sender for password-reset OTPs (`server/utils/mailer.js`) |
| `GMAIL_APP_PASSWORD` | No | 16-char Gmail App Password | Optional SMTP app password for password-reset OTPs (`server/utils/mailer.js`) |

#### Frontend: `client/.env` *(optional)*

| Variable | Required | Default | Purpose (verified in source) |
| --- | --- | --- | --- |
| `VITE_API_URL` | No | `http://localhost:5000/api` | Base URL for Axios requests in `client/src/api.js` |

---

## 8. MongoDB Connection Instructions

### Option A: MongoDB Atlas (Cloud)
1. Sign in to [MongoDB Atlas](https://www.mongodb.com/atlas) and create (or resume) a cluster.
2. Under **Database Access**, create a database user with read/write permissions.
   - If the password contains special characters, **URL-encode them** (for example, `@` → `%40`, `#` → `%23`).
3. Under **Network Access**, add your current IP address to the IP Access List so the server can complete the TLS handshake.
4. Copy the driver connection string from **Connect → Drivers** and assign it to `MONGO_URI` in `server/.env`:
   ```text
   MONGO_URI=mongodb+srv://<username>:<url-encoded-password>@<cluster-host>/tabletap?retryWrites=true&w=majority
   ```
5. Verify the connection by running `npm run seed` or `npm run dev` inside `server/`. A successful connection logs:
   ```text
   MongoDB Connected Successfully!
   ```

> **Troubleshooting tip:** If startup fails with `SSL alert number 80` / `tlsv1 alert internal error`, confirm your current public IP is allowed in MongoDB Atlas **Network Access** and that the cluster is active (not paused).

### Option B: Local MongoDB
If running MongoDB locally (`mongod`), set `MONGO_URI` in `server/.env` to:
```text
MONGO_URI=mongodb://127.0.0.1:27017/tabletap
```

---

## 9. Database Seeding & Demo Login Credentials

Run the idempotent seed script from inside the `server/` directory:

```bash
cd server
npm run seed
```

What `server/seed.js` creates (without duplicating existing records):
- **4 demo user accounts** (bcrypt-hashed passwords) if not already present.
- **6 sample menu items** (`Paneer Tikka`, `Veg Spring Rolls`, `Veg Biryani`, `Butter Naan`, `Chocolate Brownie`, `Fresh Lime Soda`) — inserted only when the `MenuItem` collection is empty.
- **10 restaurant tables** numbered **`01` through `10`** (two-digit zero-padded strings).

### Demo Login Credentials

| Role | Email | Password | Lands On |
| --- | --- | --- | --- |
| **Admin** | `admin@tabletap.com` | `Admin123!` | `/admin` |
| **Kitchen** | `kitchen@tabletap.com` | `Kitchen123!` | `/staff` |
| **Waiter** | `waiter@tabletap.com` | `Waiter123!` | `/staff` |
| **Cashier** | `cashier@tabletap.com` | `Cashier123!` | `/staff` |

> **Security notice:** These credentials are strictly for local development and evaluation. Change all default passwords and use a strong `JWT_SECRET` before any public deployment.

---

## 10. Running Frontend & Backend

Open **two terminals** from the project root:

### Terminal 1 — Backend API (`http://localhost:5000`)

```bash
cd server
npm run dev
```

- Uses `nodemon server.js` for auto-reload (`npm start` runs `node server.js` without nodemon).
- Verify health check: `http://localhost:5000/api/health` → `{"status":"ok","app":"TableTap API"}`.

### Terminal 2 — Frontend App (`http://localhost:5173`)

```bash
cd client
npm run dev
```

- Starts Vite with `--host 0.0.0.0`, making the app accessible locally at `http://localhost:5173` and on the local Wi-Fi network for QR testing from a phone.
- Optional production build check: `npm run build` followed by `npm run preview`.

### Key Application URLs

| URL | Description |
| --- | --- |
| `http://localhost:5173/` | Landing / Home page |
| `http://localhost:5173/login` | Staff / Admin login & Forgot Password OTP flow |
| `http://localhost:5173/table/01` | Customer menu, cart & order confirmation for Table `01` (`01`–`10` seeded) |
| `http://localhost:5173/admin` | Admin dashboard (requires Admin login) |
| `http://localhost:5173/staff` | Role-specific Kitchen, Waiter, or Cashier dashboard |

---

## 11. Application Screenshots

All screenshots below are genuine captures taken directly from the running TableTap frontend and backend connected to MongoDB, with zero mock UI or modified application code.

### Landing and Authentication

#### Landing / Home Page (`/`)
![TableTap Landing Page](docs/screenshots/landing.png)

#### Staff / Admin Login Page (`/login`)
![TableTap Login Page](docs/screenshots/login.png)
*Password input is masked. The hint line at the bottom is hardcoded in `client/src/App.jsx` for local demo evaluation.*

### Customer Ordering Experience

#### Customer Menu & In-Page Cart (`/table/01`)
![TableTap Customer Ordering Page](docs/screenshots/customer-ordering.png)
*In TableTap, the cart is an in-page side panel on `/table/:tableNumber` rather than a separate route.*

### Order Confirmation and Tracking

#### Order Confirmation Panel (`/table/01`)
![TableTap Order Confirmation](docs/screenshots/order-confirmation.png)
*After placing an order, TableTap displays a **Your Orders** confirmation panel with the order number, timestamp, and **Order Confirmed** badge at the top of `/table/:tableNumber`.*

- **Customer Order Tracking Page** — *Not currently implemented in the frontend.* The backend provides `GET /api/orders/track/:orderNumber`, so a dedicated tracking UI page would need to be added before this screen can be captured.

### Staff and Admin Dashboards

#### Admin Dashboard (`/admin`)
![TableTap Admin Dashboard](docs/screenshots/admin.png)

#### Kitchen Order Dashboard (`/staff` as Kitchen)
![TableTap Kitchen Dashboard](docs/screenshots/kitchen.png)

#### Waiter Dashboard (`/staff` as Waiter)
![TableTap Waiter Dashboard](docs/screenshots/waiter.png)

#### Cashier Billing / Payment Page (`/staff` as Cashier)
![TableTap Cashier Billing Page](docs/screenshots/cashier.png)
*Shows an unpaid delivered order with payment method selection (`Cash` / `UPI` / `Card`), **Mark paid**, and **Print bill**, alongside completed paid orders.*

---

## 12. Demo Video

- **Walkthrough Video (2–3 minutes):** `[TODO: Add link to recorded walkthrough video here]`

Suggested walkthrough flow: Landing page → Table `01` QR link → Add items & place order → Kitchen (`Placed → Preparing → Ready`) → Waiter (`Ready → Delivered`) → Cashier (Print bill & Mark paid) → Admin dashboard overview, menu/staff/QR management.

---

## 13. AI-Assisted Development Experience

> `[TODO: Replace the prompts below with your own honest notes on how you used AI tools while building TableTap.]`

- **Planning & Architecture:** `[TODO: Briefly note how AI assisted with structuring the MERN stack, schemas, or role flow.]`
- **Debugging & Troubleshooting:** `[TODO: Note one or two real issues where AI helped you inspect logs, API errors, or CSS/UI behavior.]`
- **Code Review & Verification:** `[TODO: Explain how you independently tested endpoints, UI flows, and edge cases in your browser/terminal rather than blindly accepting generated code.]`

---

## 14. Code0 VS Code Extension Usage

Actual Code0 VS Code extension history could not be verified from this repository (it contains a single initial commit, `ea559f1`). Complete the **three genuine tasks** below with your real Code0 usage before submitting:

### Task 1: `[TODO: Short title of genuine task #1]`
- **What Code0 helped with:** `[TODO: Describe the exact prompt/assistance Code0 provided.]`
- **What I verified independently:** `[TODO: Describe the specific file, route, UI flow, or test you manually checked.]`
- **Outcome:** `[TODO: Summarize the verified result.]`

### Task 2: `[TODO: Short title of genuine task #2]`
- **What Code0 helped with:** `[TODO: Describe the exact prompt/assistance Code0 provided.]`
- **What I verified independently:** `[TODO: Describe the specific file, route, UI flow, or test you manually checked.]`
- **Outcome:** `[TODO: Summarize the verified result.]`

### Task 3: `[TODO: Short title of genuine task #3]`
- **What Code0 helped with:** `[TODO: Describe the exact prompt/assistance Code0 provided.]`
- **What I verified independently:** `[TODO: Describe the specific file, route, UI flow, or test you manually checked.]`
- **Outcome:** `[TODO: Summarize the verified result.]`

---

## 15. Future Enhancements

Based on the current implementation, practical next steps include:

1. **Customer Live Order Tracking UI** — Build a frontend route (e.g., `/track/:orderNumber`) connected to the existing `GET /api/orders/track/:orderNumber` endpoint so guests can watch `Placed → Preparing → Ready → Delivered` progress live.
2. **Real-Time Updates (WebSockets / Socket.IO)** — Replace 4-second HTTP polling on staff and admin dashboards with push events for instant updates and lower request overhead.
3. **Persistent Cart & Mobile Drawer** — Persist unsubmitted cart items in `localStorage` and optionally provide a dedicated mobile cart drawer or route.
4. **Online Payment Integration** — Integrate a payment gateway (such as Razorpay or Stripe) alongside manual Cash/UPI/Card recording.
5. **Production Security Hardening** — Move JWT storage from `sessionStorage` to `httpOnly` cookies, replace the in-memory `Map` rate limiter with a persistent store (e.g., Redis), add schema-level request validation (e.g., Zod/Joi), audit logging, and HTTPS.
6. **Configurable Restaurant Profile on Receipts** — Replace the `Restaurant: —` placeholder in the cashier printable bill header with database-backed restaurant name, address, and GST details.
7. **Automated Testing & Multi-Restaurant Support** — Add API integration tests (Jest/Supertest), frontend E2E tests, sales analytics charts, and tenant isolation for multiple restaurants.
