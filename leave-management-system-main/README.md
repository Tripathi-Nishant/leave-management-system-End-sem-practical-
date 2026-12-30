# Leave Management System (MERN)

A role-based Leave Management System based on the supplied one-page architecture diagram.

## Stack

- MongoDB + Mongoose
- Express + Node.js
- React + Vite
- JWT authentication, bcrypt password hashing
- Recharts for dashboard visualizations, Lucide icons

## Roles

`employee`, `manager`, `hr`, `payroll`, `auditor`, `technical_admin`

## Architecture Modules

1. User & Access Management
2. Leave Requests & Balances
3. Approval Workflow
4. HR Administration
5. Reporting & Audit
6. Payroll Integration
7. External Integrations (adapter-ready stubs)

## 📸 Screenshots

The screenshots below are stored in the repository's `screenshots/` directory.

### Login Page

![Login Page](./screenshots/Login.png)

### Employee Dashboard

![Employee Dashboard](./screenshots/Overview.png)

### Leave Balance

![Leave Balance](./screenshots/leave-Balance.png)

### User Leaves

![User Leaves](./screenshots/User-leaves.png)

## Run Locally

Requirements: Node.js 18+, MongoDB 6+.

### 1. Backend

```bash
cd server
cp .env.example .env
npm install
npm run seed
npm run dev
```

API: `http://localhost:5000/api`

### 2. Frontend

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`.

## Demo Accounts

All seeded accounts use password `Password@123`.

- employee@demo.com
- manager@demo.com
- hr@demo.com
- payroll@demo.com
- auditor@demo.com
- admin@demo.com

## Notes

- Change `JWT_SECRET` before deployment.
- Configure `MONGO_URI` in `server/.env`.
- Email, HRIS, SSO, payroll, and calendar integrations are represented by adapter-ready endpoints/stubs. The architecture PDF notes that payroll performs financial calculations and the LMS supplies approved leave quantities/corrections.
- Payroll export is a CSV-ready batch of approved leave data; it does not calculate salary.
- Calendar integration is optional. Integration failures do not roll back committed leave decisions.
- This is a functional starter application, not a certified production HR/payroll system. Add organization-specific policy, legal, privacy, retention, and security reviews before production.
