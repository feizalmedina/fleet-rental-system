# FleetFlow — Real-Time Fleet & Rental Booking System

A full-stack fleet management and vehicle reservation web application built with **Node.js**, **Express**, **SQLite (`better-sqlite3`)**, and **Tailwind CSS**. Designed to prevent double-booking through atomic database transactions and date-overlap validation.

## Key Engineering Highlights
- **Anti-Double Booking Engine:** Implements inclusive date-range overlap detection (`ExistingStart <= RequestedEnd AND ExistingEnd >= RequestedStart`) wrapped inside SQLite atomic transactions, returning HTTP `409 Conflict` upon schedule collisions.
- **Real-Time Availability Filtering:** Dynamically evaluates vehicle availability across custom date ranges and categories.
- **Dynamic Pricing Calculator:** Automatically calculates inclusive rental duration and optional chauffeur/driver fees.
- **Digital E-Receipt & Booking Tracker:** Generates unique booking codes (`RNT-YYYYMM-XXXX`) with print-ready PDF receipts and real-time status lookup.
- **Role-Based Admin Operations Panel:** Password-protected dashboard featuring KPI revenue tracking, reservation lifecycle management (`Pending` -> `Confirmed` -> `Completed`), fleet status toggles (`Available` / `Maintenance`), and unit onboarding.

## Tech Stack
- **Backend:** Node.js, Express.js, Better-SQLite3 (WAL mode)
- **Frontend:** HTML5, Tailwind CSS, Vanilla JavaScript
- **Deployment:** Railway

## Local Setup
```bash
npm install
echo "PORT=3000" > .env
echo "ADMIN_PASSWORD=admin123" >> .env
npm start
```
