# TableTap — QR-Based Restaurant Ordering & Order Management

**TableTap** is a single-restaurant **MERN stack** (MongoDB, Express.js, React, Node.js) web application for QR-based dine-in ordering and role-based restaurant operations. Customers scan a table QR code to browse the menu and place orders without creating an account, while kitchen staff, waiters, cashiers, and administrators collaborate through a shared order lifecycle backed by MongoDB.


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
- **No login required** — guests open the table URL directly (via QR code).
- **Table validation** — verifies the table exists and is active via `GET /api/tables/:tableNumber/public`.
- **Categorized menu browsing** — displays only items marked `available: true`, grouped by category (`Starters`, `Main Course`, `Desserts`, `Beverages`, etc.).
- **In-page shopping cart** — side panel supporting add, increment, decrement, item removal, and optional special instructions (up to 500 characters). Cart state lives in React memory until submitted (unsubmitted items reset on refresh).
- **Server-validated order placement** — `POST /api/orders` checks table status and menu availability, enforces integer quantities (`1–50`), recalculates `totalAmount` on the server, and generates a unique order number (`TT-<8 digits>-<2 digits>`).
- **In-page order confirmation** — after submission, a **Your Orders** panel appears at the top of the table page showing the order number, timestamp, and **Order Confirmed** badge. Confirmed order summaries persist for the tab in `sessionStorage` (`tabletap_orders_<tableNumber>`).
- **Order tracking note** — the backend exposes a public endpoint (`GET /api/orders/track/:orderNumber`) returning order items, total, order status, and payment status; however, a **dedicated live order tracking UI page is not yet implemented** in the frontend.

### Staff Dashboards (`/staff`)
All staff views require JWT authentication, enforce role permissions server-side, and **auto-refresh every 4 seconds** via HTTP polling.

- **Kitchen (`kitchen`)**
  - Displays `Placed` and `Preparing` orders sorted **oldest first** (`createdAt` ascending).
  - Enforced status transitions: `Placed → Preparing → Ready`.
- **Waiter (`waiter`)**
  - Displays `Ready` orders awaiting table delivery.
  - Enforced status transition: `Ready → Delivered`.
- **Cashier (`cashier`)**
  - Displays `Delivered` orders sorted **newest first** on the client.
  - **Print bill** button with dedicated `@media print` styling that isolates a single order receipt.
  - Records manual payments with method selection (`Cash`, `UPI`, or `Card`) and marks the order `Paid`.

### Admin Dashboard (`/admin`)
Protected by JWT and restricted to the `admin` role across five tabs (orders auto-poll every 4 seconds):

- **Overview** — KPI stat cards (**Total orders**, **Active orders**, **Completed (Paid)**, **Paid revenue**), active unpaid orders grouped by status phase, and completed paid order history with a **Delete All** action (`DELETE /api/orders/history`) to free MongoDB storage.
- **Menu** — Full CRUD (`GET /api/menu/all`, `POST`, `PUT`, `DELETE`) for dish name, description, price (`₹`), category, optional image URL, and availability.
- **Tables & QR** — Add/delete tables and generate downloadable PNG QR codes (`qrcode` library) pointing to `<origin>/table/<tableNumber>`.
- **Staff** — Full CRUD (`GET`, `POST`, `PUT`, `DELETE`) for `kitchen`, `waiter`, and `cashier` accounts.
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

## 3. API overview & Database Models

### API Overview

The backend provides REST APIs for:
- **Authentication:** Staff login, profile management, staff management and password reset.
- **Menu:** View, add, update and delete menu items.
- **Tables:** Manage restaurant tables and their availability.
- **Orders:** Place orders, track order status, update order progress and manage payments.

All protected endpoints use JWT-based authentication and role-based authorization.

### Database Models

The application uses four Mongoose models:

- **User:** Stores staff details, login credentials and roles.
- **MenuItem:** Stores food item details, prices, categories and availability.
- **RestaurantTable:** Stores restaurant table numbers and active status.
- **Order:** Stores customer orders, ordered items, totals, order status and payment details.

---

## 4. Technologies Used

- **Frontend:** React.js, Vite, React Router DOM, Axios, Lucide React.
- **Backend:** Node.js, Express.js.
- **Database:** MongoDB Atlas, Mongoose.
- **Authentication & Security:** JWT, bcryptjs.
- **Email Service:** Nodemailer.
- **QR Code Generation:** qrcode.
- **Development Tools:** Git, GitHub, VS Code.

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

## 7. Setup & Installation

### Prerequisites
- Node.js (18 or above) and npm
- MongoDB Atlas account or local MongoDB

### Clone the Repository

```bash
git clone https://github.com/rajkumaripadhi-29/TableTap.git
cd TableTap
```

### Install Dependencies

```bash
cd server
npm install

cd ../client
npm install
```

### Environment Configuration

Create `.env` files locally.

**server/.env**
```env
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secret_key
CLIENT_ORIGIN=http://localhost:5173
PORT=5000
GMAIL_USER=your_gmail_address
GMAIL_APP_PASSWORD=your_gmail_app_password
```

**client/.env** 
```env
VITE_API_URL=http://localhost:5000/api
```

Configure your MongoDB connection and use your own credentials. Gmail variables are needed only for testing the password-reset email feature.

### Database Seeding

Run the following command inside the `server` folder:

```bash
npm run seed
```

This creates demo staff accounts, sample menu items and 10 restaurant tables.

**Demo Login Credentials**

| Role | Email | Password |
|---|---|---|
| Admin | admin@tabletap.com | Admin123! |
| Kitchen | kitchen@tabletap.com | Kitchen123! |
| Waiter | waiter@tabletap.com | Waiter123! |
| Cashier | cashier@tabletap.com | Cashier123! |

*These credentials are for local testing only.*

## 8. Running the Application

Open two terminals from the project root.

**Terminal 1 – Backend**
```bash
cd server
npm run dev
```

Backend: `http://localhost:5000`

**Terminal 2 – Frontend**
```bash
cd client
npm run dev
```

Frontend: `http://localhost:5173`

### Important Application Routes

| Page | URL |
|---|---|
| Home | `/` |
| Staff Login | `/login` |
| Customer Menu | `/table/01` |
| Admin Dashboard | `/admin` |
| Staff Dashboard | `/staff` |

**API Health Check:** `http://localhost:5000/api/health`
---

## 9. Application Screenshots

### Landing and Authentication

#### Landing / Home Page (`/`)
![TableTap Landing Page](docs/screenshots/landing.png)

#### Staff / Admin Login Page (`/login`)
![TableTap Login Page](docs/screenshots/login.png)

### Customer Ordering Experience

#### Customer Menu & In-Page Cart (`/table/01`)
![TableTap Customer Ordering Page](docs/screenshots/customer-ordering.png)

### Order Confirmation

#### Order Confirmation Panel (`/table/01`)
![TableTap Order Confirmation](docs/screenshots/order-confirmation.png)

### Staff and Admin Dashboards

#### Admin Dashboard (`/admin`)
![TableTap Admin Dashboard](docs/screenshots/admin.png)

#### Kitchen Order Dashboard (`/staff` as Kitchen)
![TableTap Kitchen Dashboard](docs/screenshots/kitchen.png)

#### Waiter Dashboard (`/staff` as Waiter)
![TableTap Waiter Dashboard](docs/screenshots/waiter.png)

#### Cashier Billing / Payment Page (`/staff` as Cashier)
![TableTap Cashier Billing Page](docs/screenshots/cashier.png)

---

## 10. Demo Video

- **Walkthrough Video:** [Watch the TableTap demo](https://drive.google.com/file/d/1RgUaEvZayJzNLVGkcSG1glHFF5mljPGv/view?usp=sharing)

---

## 11. AI-Assisted Development Experience

- **Planning:** Used AI assistance to understand the MERN architecture and plan application features.
- **Debugging:** Used AI to investigate errors, understand backend issues and improve the implementation.
- **Code Improvement:** Occasionally used AI suggestions to improve code readability and refine existing functionality.
---

## 12. Code0 VS Code Extension Usage

### Task 1: Exploring Repository History Using Git Tree
- **What Code0 helped with:** Used the Git Tree feature to visualize the repository's commit history, branches and file changes.
- **What I verified independently:** Reviewed commits, tracked file modifications and checked local and remote branches.
- **Outcome:** Gained a better understanding of Git version control and project development history.

### Task 2: Understanding Project Architecture
- **What Code0 helped with:** Explored the TableTap repository structure and understood the interaction between the React frontend, Express backend and MongoDB database by using the AI assistant.
- **What I verified independently:** Reviewed the frontend API configuration, backend routes, middleware and Mongoose models.
- **Outcome:** Gained a clearer understanding of the application's architecture and data flow.

### Task 3: Code Review and Improvement Suggestions
- **What Code0 helped with:** Explored existing application code and identified potential improvements in code readability, validation and error handling by using the AI assistant.
- **What I verified independently:** Reviewed the suggested improvements against the existing implementation and considered their relevance to the application.
- **Outcome:** Identified opportunities to improve code quality, maintainability and reliability.

---

## 13. Future Enhancements

The following features can be considered for future development of TableTap:

1. **Customer Live Order Tracking:** Provide customers with a dedicated interface to monitor their order progress from placement to delivery.

2. **Online Payment Integration:** Integrate payment gateways such as Razorpay or Stripe to support secure online transactions.

3. **Enhanced Security:** Implement additional security measures, including secure cookie-based authentication, improved API validation, persistent rate limiting and audit logging.

4. **Customizable Restaurant Details:** Allow restaurant owners to configure their restaurant name, address and GST details for printed bills and receipts.

5. **Multi-Restaurant Support:** Extend TableTap to support multiple restaurants, each with its own menu, staff, tables and orders.
