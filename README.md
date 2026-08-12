# Kristallball Military Asset Management – Simple Recruitment Project

A simplified full-stack demonstration project based on the supplied reference material.

## Stack
- Frontend: React + Vite
- Backend: Node.js + Express
- Database: SQLite for easy local demonstration (the production design can use PostgreSQL)
- Authentication: JWT + bcrypt
- UI: simple CSS

## Roles
- Admin: all bases
- Base Commander: only assigned base
- Logistics Officer: purchase/transfer operations

## Features
- JWT login
- Role-based access control
- Base-level filtering
- Dashboard inventory calculation
- Purchases
- Transfers using an atomic database transaction
- Assignments
- Expenditures
- Audit log
- Simple React dashboard

## Run
### Backend
```bash
cd backend
npm install
npm run dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

Open the Vite URL shown in the terminal.

## Demo accounts
- Admin: admin_user / AdminPass123!
- Base Commander: commander_alpha / CommandPass123!
- Logistics Officer: logistics_officer / LogisticsPass123!

These are demo credentials only. Change them before any real deployment.

## Note
This is a recruitment/demo implementation. It is intentionally simplified and uses SQLite. For an enterprise deployment, replace SQLite with PostgreSQL, add stronger secrets/secret management, HTTPS, validation, rate limiting, secure cookie/token strategy, monitoring, backups and a complete audit/security review.
