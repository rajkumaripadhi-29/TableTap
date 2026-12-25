# TableTap — QR-Based Restaurant Ordering & Live Order Tracking

A single-restaurant MERN starter with three interfaces:
- Admin: menu, tables/QR codes, staff accounts, overview
- Customer: scan table QR, browse menu, cart, place orders, track status
- Staff: kitchen queue, waiter delivery, cashier billing/payment

## Requirements
- Node.js 18+
- MongoDB Atlas account / connection string

## 1. Configure MongoDB
Create `server/.env` from `server/.env.example` and set:
- `MONGO_URI` to your Atlas connection string
- `JWT_SECRET` to a long random secret
- `CLIENT_ORIGIN=http://localhost:5173`

Do not commit `.env` or share your database password. If the database password contains special characters, URL-encode it (for example `@` becomes `%40`).

## 2. Install and run backend
```bash
cd server
npm install
npm run seed
npm run dev
```
Backend: http://localhost:5000

## 3. Install and run frontend
Open another terminal:
```bash
cd client
npm install
npm run dev
```
Frontend: http://localhost:5173

## Demo accounts (created by `npm run seed`)
- Admin: `admin@tabletap.com` / `Admin123!`
- Kitchen: `kitchen@tabletap.com` / `Kitchen123!`
- Waiter: `waiter@tabletap.com` / `Waiter123!`
- Cashier: `cashier@tabletap.com` / `Cashier123!`

Change these passwords and use a strong JWT secret before any public deployment.

## Main URLs
- `/login` — staff/admin login
- `/admin` — admin dashboard
- `/staff` — role-specific staff dashboard
- `/table/1` — customer menu for table 1

## Included behaviour
- Customer does not need an account.
- Cart exists in browser memory until order submission; an unsubmitted cart is lost on refresh/close.
- Submitted orders are stored in MongoDB.
- Kitchen queue sorts oldest first (`createdAt` ascending).
- Kitchen: Placed → Preparing → Ready.
- Waiter: Ready → Delivered.
- Cashier can print a bill and mark an order Paid.
- Staff pages refresh order data every 4 seconds (polling rather than WebSockets).
- QR codes point to `/table/:tableNumber`.

## Scope / assessment notes
This is a working starter intended for rapid development and demonstration, not a hardened production system. It uses a simple bearer-token login for staff/admin, basic input validation, and manual payment recording. Before real-world use, add rate limiting, stronger validation, audit logging, secure token storage/cookie strategy, HTTPS, backups, and proper restaurant operational controls.
