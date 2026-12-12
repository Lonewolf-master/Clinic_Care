# Local Startup Guide

This guide explains how to run the Clinic Care frontend and the enterprise
platform API gateway locally on Windows.

## Prerequisites

- Node.js 20 LTS or later
- npm, included with Node.js

## Run the frontend and API gateway

Start each project in its own PowerShell terminal. Run these commands from the
repository root.

### Enterprise platform

In the first terminal:

```powershell
cd .\enterprise-platform
npm install
npm run dev:gateway
```

The API gateway runs at <http://localhost:8000>. Check that it is running at
<http://localhost:8000/health/ready>; the liveness probe is at
<http://localhost:8000/health/live>; the Swagger UI is at
<http://localhost:8000/api-docs>.

### Frontend

In a second terminal:

```powershell
cd .\frontend
npm install
npm run dev
```

Open the URL Vite prints in the terminal (normally
<http://localhost:5173>). Keep both terminals open while using the app. Press
`Ctrl+C` in each terminal to stop its server.

Run `npm install` once for each project, and again if that project's
`package.json` changes.

## Docker option for the gateway

If Docker Compose is installed and running, you can start the gateway instead
of using `npm run dev:gateway`:

```powershell
cd .\enterprise-platform
docker compose up --build
```

Stop it with `Ctrl+C`, then run `docker compose down` to remove the container.
The current Compose file starts only the API gateway; it does not start
databases or microservices.

## Current API availability

The gateway currently provides a health check and Swagger UI. Application API
routes require microservices to be created and registered with the gateway.
