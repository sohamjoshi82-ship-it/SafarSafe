# TrackIT

[![Flutter CI](https://github.com/Aryan010N/TrackIT/actions/workflows/flutter-ci.yml/badge.svg?branch=main)](https://github.com/Aryan010N/TrackIT/actions/workflows/flutter-ci.yml)
[![Prototype Web CI](https://github.com/Aryan010N/TrackIT/actions/workflows/prototype-ci.yml/badge.svg?branch=main)](https://github.com/Aryan010N/TrackIT/actions/workflows/prototype-ci.yml)

School transport safety, tracking, and operations platform built as a multi-sided vertical SaaS for Indian K–12 transport.

## Problem Statement

Over 100 million children in India commute daily on school transport that still relies on phone calls, handwritten attendance registers, and cash fee collection.

- **Parents** have no live location visibility, no independent verification that a child boarded or exited the vehicle, and no structured way to verify driver/vehicle credentials.
- **Schools** manage multiple transport vendors with manual attendance logs, scattered compliance paperwork, and no unified view of delays, incidents, or vendor reliability.
- **Drivers and private operators** handle route changes, cash collections, and maintenance records informally with no purpose-built digital tools.

Existing products (such as Track School Bus and iSchool Bus) address isolated pieces—typically GPS tracking alone—without tying together verified boarding, multi-vendor school oversight, compliance, and digital fee collection for private van/auto operators.

## Domain & Stakeholders

**Domain:** EdTech x Transportation Safety x FinTech (multi-sided SaaS)

| Stakeholder | Core Need | Primary Interface |
| :--- | :--- | :--- |
| **Parents / Guardians** | Live visibility, verified boarding/alighting alerts, easy fee payment for private operators | Flutter Mobile App (Parent role) |
| **Schools & Platform Admins** | Multi-vendor oversight, synced attendance, compliance tracking, incident logs, parent broadcasts | Web Admin Dashboard |
| **Drivers & Private Operators** | Clear turn-by-turn routes, one-tap delay alerts, digital trip logs, UPI fee reconciliation | Flutter Mobile App (Driver role) |

## Core Features

### Parent App (Flutter)
- **Live bus tracking & ETA:** Real-time vehicle position on map with traffic-adjusted arrival estimates.
- **Verified boarding / alighting alerts:** Automated notifications triggered by RFID, BLE beacon, or optional face-match scans rather than manual driver input.
- **Geofenced alerts:** Triggered when the vehicle leaves school, approaches the assigned stop, or skips a stop.
- **SOS / emergency button:** Immediate alert with live GPS coordinates to school transport desk and emergency contacts.
- **UPI fee payments & reminders (private operators only):** In-app UPI collection and automated reminders for private vans, autos, and independent operators. Fees for school-operated or school-contracted vehicles continue to be paid with regular school tuition fees.
- **Driver & vehicle verification badge:** Visibility into license validity, background check status, fitness certificate, and insurance.
- **Substitute-driver alerts:** Push notification with substitute driver details whenever a vehicle assignment changes.
- **Leave / absence marking:** Notifies the driver and adjusts expected stop counts before the trip begins.
- **Multi-child dashboard:** Single account switching across siblings on different routes or schools.
- **Trip history & replay:** Route playback with timestamps for boarding, stops, and delays.

### School / Admin Dashboard (Web)
- **Multi-vendor overview:** Live map and status table across school-owned and third-party vendor fleets.
- **Auto-synced digital attendance:** Boarding/alighting scans populate daily transport attendance without manual registers.
- **Compliance tracking & expiry alerts:** Tracks DL, RC, fitness certificate, permit, PUC, and insurance with automated expiry warnings.
- **Incident & complaint log:** Structured records linked to specific trips, drivers, vehicles, and vendors.
- **Bulk parent communication:** Route-wide or school-wide announcements for delays, breakdowns, or schedule changes.
- **Vendor performance scoring:** Metrics derived from on-time arrival rate, missed stops, compliance gaps, and incident counts.
- **On-demand CCTV / dashcam access:** Hook for viewing authorized live/recorded feeds from vehicles equipped with supported IP/4G dashcams.

### Driver / Operator App (Flutter)
- **Route optimization with live traffic:** Stop sequencing with turn-by-turn navigation and absent-student skips.
- **Digital fee collection & auto-reconciliation:** UPI payment links/QR tracking for private operators with automated ledger updates.
- **Digital trip logs:** Odometer readings, fuel entries, and maintenance records per vehicle.
- **One-tap delay broadcast:** Sends pre-filled delay notices to all parents on the active route.
- **Simplified UI:** High-contrast, large touch targets and voice prompts designed for minimal distraction.

### Platform-Level Capabilities (Post-MVP)
- **Verified-driver marketplace:** Pool of pre-verified drivers for school hiring and substitute dispatch.
- **Bundled insurance:** Optional child-safety and vehicle liability coverage.
- **Multi-vendor aggregator API:** REST/webhook layer for external fleet vendors and school ERP systems.
- **Compliance-as-a-service:** Auto-generated reports and documentation formatted for regional transport authorities.

## System Architecture

```mermaid
flowchart TB
    subgraph Clients["Client Layer"]
        PA["Parent App (Flutter - Android/iOS)"]
        DA["Driver App (Flutter - Android)"]
        AD["School & Admin Dashboard (React / Next.js)"]
    end

    subgraph Edge["Vehicle / Hardware Inputs"]
        RFID["RFID / BLE Scanner"]
        CAM["4G Dashcam / CCTV Stream"]
    end

    subgraph Firebase["Firebase Backend"]
        AUTH["Firebase Auth (Phone OTP & Email/SSO)"]
        RTDB["Realtime Database (Live GPS Telemetry)"]
        FS["Cloud Firestore (Entities, Trips, Logs, Fees)"]
        CF["Cloud Functions (Node.js / TypeScript)"]
        FCM["Cloud Messaging (Push Alerts)"]
        ST["Cloud Storage (Compliance Docs, Attachments)"]
    end

    subgraph External["External Services"]
        MAPS["Google Maps Platform (Maps, Routes, Geofencing)"]
        PAY["UPI Payment Gateway (Razorpay / Cashfree)"]
        SMS["SMS / WhatsApp Fallback Gateway"]
    end

    PA --> AUTH
    DA --> AUTH
    AD --> AUTH

    DA -- "High-freq GPS (5-10s)" --> RTDB
    RFID -- "BLE / HTTPS Scan Event" --> DA
    RFID -. "Direct LTE gateway (optional)" .-> CF
    CAM -. "Signed HLS/WebRTC URL" .-> AD

    PA --> FS
    PA --> RTDB
    DA --> FS
    AD --> FS
    AD --> RTDB
    AD --> ST

    RTDB -- "Location triggers" --> CF
    FS -- "Scan / Incident / Status triggers" --> CF
    CF --> FCM
    CF --> SMS
    CF --> MAPS
    CF <--> PAY
    PA -- "Private operator fee checkout" --> PAY
```

## Tech Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Mobile Apps (Parent & Driver)** | Flutter (Dart), Riverpod / Bloc | Single codebase for Android (primary market) and iOS; strong background location and BLE plugin ecosystem |
| **Web Prototype** | React 19 + Vite + **JavaScript** (`jsconfig.json`) + Tailwind CSS + Three.js | Primary web reference for TrackIT modules (`AlertTimeline`, `RouteComparisonCard`, `ScanSimulatorModal`, `Scene3DBackground`, `ForumIntroOverlay`, Web Audio siren, TTS & intro chimes) |
| **3D Landing & UI System** | React 19 + Vite + Three.js + Lenis | Scroll-driven 3D showcase and visual design tokens (`#080A0C` obsidian + `#FFD21F` school-bus yellow) applied to Flutter |
| **Authentication** | Firebase Auth | Phone OTP for parents/drivers; email/password (or SSO) with custom role claims for school/platform admins |
| **Structured Database** | Cloud Firestore | Document model fits schools, vendors, routes, students, attendance, compliance records, and fee ledgers with real-time listeners |
| **Live Telemetry Store** | Firebase Realtime Database | Lower per-write cost and lower latency than Firestore for frequent GPS coordinate updates (`lat`, `lng`, `speed`, `bearing`, `ts`) |
| **Serverless Compute** | Cloud Functions (TypeScript) | Geofence evaluation, boarding scan processing, scheduled compliance expiry checks, notification fan-out, UPI webhook verification |
| **Push Notifications** | Firebase Cloud Messaging (FCM) | Boarding alerts, approaching-stop notices, substitute-driver alerts, delay broadcasts, SOS routing |
| **File Storage** | Firebase Cloud Storage | Driver licenses, RC, fitness/insurance PDFs, incident photos, and generated compliance exports |
| **Maps & Routing** | Google Maps SDK, Routes API | Live map rendering, ETA calculation, traffic-aware stop ordering |
| **Payments (Private Operators)** | Razorpay / Cashfree UPI (with webhook sync) | Handles UPI intents/QR, idempotent payment confirmation, and reconciliation records |
| **Hardware / Sensors** | Passive RFID / BLE tags + reader (BLE to Driver App or ESP32 LTE gateway) | Independent boarding/alighting verification without relying on driver taps |
| **Monitoring & Analytics** | Firebase Crashlytics, Cloud Logging | Field debugging on budget Android devices and function execution tracing |

### Additional Engineering Requirements Identified

Beyond the core feature list, a production deployment for Indian school transport requires:

- **Offline-first Driver App:** Local SQLite/Hive queue for boarding scans and trip log entries so poor cellular coverage on semi-urban/rural routes does not drop attendance records. Syncs automatically when connectivity returns.
- **Background location reliability:** Android foreground service notification and battery-optimization guidance to prevent OEMs (Xiaomi, Realme, Vivo, Oppo) from killing GPS tracking mid-trip.
- **Security & RBAC:** Strict Firestore and RTDB Security Rules scoped by `schoolId`, `vendorId`, and `parentId` via Auth custom claims so parents can only read their own child's active route and assigned vehicle.
- **Privacy & Child Data Protection (DPDP Act 2023):** Data minimization, explicit parental consent for location/optional face-match, encrypted document storage, and configurable retention policies (e.g., auto-purging raw GPS history after 30–90 days).
- **Notification fallback:** SMS or WhatsApp fallback for critical alerts (SOS, missed stop, substitute driver) when a parent's device has no data connectivity or muted notifications.
- **Webhook idempotency:** Payment webhooks must verify HMAC signatures and deduplicate transaction IDs before updating fee ledgers.
- **Cost control on GPS writes:** Throttle updates based on speed/distance (e.g., every 5–10s while moving, paused when stationary at school) and archive completed trip breadcrumbs rather than storing unbounded arrays in Firestore documents.

## Core Data Model (Firestore + RTDB)

Firestore holds relational/operational entities; Realtime Database holds ephemeral live vehicle telemetry under `/liveLocations/{vehicleId}`.

```mermaid
erDiagram
    SCHOOL ||--o{ VENDOR : contracts
    SCHOOL ||--o{ STUDENT : enrolls
    SCHOOL ||--o{ ROUTE : operates
    VENDOR ||--o{ VEHICLE : owns
    VENDOR ||--o{ DRIVER : employs
    ROUTE ||--o{ STOP : contains
    ROUTE ||--o{ TRIP : runs
    VEHICLE ||--o{ COMPLIANCE_DOC : has
    DRIVER ||--o{ COMPLIANCE_DOC : has
    DRIVER ||--o{ TRIP : assigned_to
    VEHICLE ||--o{ TRIP : assigned_to
    TRIP ||--o{ BOARDING_EVENT : records
    STUDENT ||--o{ BOARDING_EVENT : scanned_in
    STUDENT }o--|| PARENT : linked_to
    TRIP ||--o{ INCIDENT_LOG : logs
    PARENT ||--o{ FEE_INVOICE : owes_private_op
    DRIVER ||--o{ FEE_INVOICE : collects_private_op
    DRIVER ||--o{ TRIP_LOG : submits

    SCHOOL {
        string id PK
        string name
        string address
        string planTier
    }
    VENDOR {
        string id PK
        string schoolId FK
        string name
        float performanceScore
    }
    VEHICLE {
        string id PK
        string vendorId FK
        string regNumber
        int capacity
        boolean verified
    }
    DRIVER {
        string id PK
        string vendorId FK
        string name
        string phone
        string operatorType "school_contracted | private"
        boolean verified
    }
    ROUTE {
        string id PK
        string schoolId FK
        string name
        string direction "pickup | drop"
    }
    STOP {
        string id PK
        string routeId FK
        string name
        float lat
        float lng
        int sequence
    }
    TRIP {
        string id PK
        string routeId FK
        string vehicleId FK
        string driverId FK
        string substituteDriverId
        string status "scheduled | active | delayed | completed | sos"
        timestamp startedAt
        timestamp endedAt
    }
    BOARDING_EVENT {
        string id PK
        string tripId FK
        string studentId FK
        string type "boarded | alighted"
        string method "rfid | ble | face_match"
        timestamp scannedAt
    }
    COMPLIANCE_DOC {
        string id PK
        string ownerType "driver | vehicle"
        string ownerId FK
        string docType "dl | rc | fitness | permit | insurance | bg_check"
        string storagePath
        date expiresAt
        string status "valid | expiring | expired"
    }
    INCIDENT_LOG {
        string id PK
        string tripId FK
        string severity "low | medium | high | sos"
        string description
        timestamp createdAt
    }
    FEE_INVOICE {
        string id PK
        string parentId FK
        string driverId FK
        string billingMonth
        int amountInr
        string status "pending | paid | overdue"
        string pgOrderId
    }
    TRIP_LOG {
        string id PK
        string driverId FK
        string vehicleId FK
        int odometerKm
        float fuelLiters
        string maintenanceNote
        timestamp loggedAt
    }
```

## Key Flows

### Live Trip, Boarding Verification & Geofence Alerts

```mermaid
sequenceDiagram
    actor Driver
    participant DA as Driver App
    participant RFID as RFID / BLE Reader
    participant RTDB as Realtime DB
    participant FS as Firestore
    participant CF as Cloud Functions
    participant FCM as FCM / SMS
    actor Parent
    participant AD as Admin Dashboard

    Driver->>DA: Start Trip
    DA->>FS: Create Trip (status: active)
    FS-->>CF: On Trip Created
    CF->>FCM: Notify route parents (trip started / substitute driver if any)
    FCM-->>Parent: Push notification

    loop Every 5-10 seconds while moving
        DA->>RTDB: Update /liveLocations/{vehicleId}
        RTDB-->>Parent: Live map marker & ETA
        RTDB-->>AD: Live fleet view
        RTDB-->>CF: Geofence check vs stops & school boundary
        alt Approaching / Left School / Missed Stop
            CF->>FCM: Send geofence alert
            FCM-->>Parent: Push notification
        end
    end

    RFID->>DA: Student tag scan (boarded / alighted)
    DA->>FS: Write BoardingEvent (queued offline if no signal)
    FS-->>CF: On BoardingEvent created
    CF->>FS: Sync daily student transport attendance
    CF->>FCM: Send verified boarding/alighting alert
    FCM-->>Parent: Push notification
    FS-->>AD: Update live attendance count
```

### Trip Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Scheduled
    Scheduled --> Active: Driver starts trip
    Scheduled --> Cancelled: School cancels / holiday
    Active --> Delayed: One-tap delay or traffic threshold
    Delayed --> Active: Delay resolved
    Active --> SOS: Parent or Driver triggers SOS
    Delayed --> SOS: Parent or Driver triggers SOS
    SOS --> Active: Admin resolves incident
    Active --> Completed: Vehicle arrives & all students accounted
    Delayed --> Completed: Vehicle arrives & all students accounted
    Completed --> [*]
    Cancelled --> [*]
```

## Monetization Model

| Stream | Mechanism | Target |
| :--- | :--- | :--- |
| **SaaS Subscription** | Per-school or per-vehicle monthly/annual fee | Schools and fleet operators |
| **Payment Processing Fee** | Small transaction/convenience fee on UPI collections | Private van/auto operators and parents |
| **Insurance Commission** | Referral/broker commission on bundled policies | Vehicle owners and parents (optional child safety) |
| **Marketplace Fee** | Placement or verification fee for driver hiring/substitutes | Schools and transport vendors |

## Team & Task Ownership

See [docs/TEAM_TASKS.md](docs/TEAM_TASKS.md) for the full role matrix, completed work, and remaining task backlog:

- **Soham:** Application modules, transport/safety logic, and feature specs (`prototype/` — JavaScript)
- **Samarth:** UI design system (colors, contrast, typography, animations) and 3D landing page showcase (`apps/landing/`)
- **Aryan & Dhanraj:** Flutter app integration, Firebase backend, CI/CD, testing, and final release (`apps/mobile/`)

## Repository Structure

```text
TrackIT/
├── .github/
│   ├── workflows/
│   │   ├── flutter-ci.yml      # Flutter analyze, test, coverage, Android APK & Web builds
│   │   ├── prototype-ci.yml    # JavaScript prototype check, unit tests & Vite build
│   │   └── release.yml         # Tag-based CD release (APK + Web bundle)
│   └── dependabot.yml          # Weekly pub/npm & monthly Actions updates
├── apps/
│   ├── mobile/                 # Flutter app (Parent, School & Driver — dark obsidian + #FFD21F theme)
│   │   ├── lib/
│   │   │   ├── theme/          # Samarth-inspired high-contrast safety theme
│   │   │   ├── models/         # Route, student, driver, alert, optimization models
│   │   │   ├── data/           # DPS Pune seed data
│   │   │   ├── utils/          # Haversine, fuel-optimal routing, ETA, INR formatting
│   │   │   ├── state/          # TransportController (live simulation, scans, alerts)
│   │   │   ├── widgets/        # TransitMap, SchoolBusProgressBar, modals, status cards
│   │   │   ├── screens/        # Splash, HomeShell, Parent, School, Driver screens
│   │   │   └── main.dart
│   │   ├── test/               # Unit and widget tests
│   │   └── pubspec.yaml
│   └── landing/                # Three.js + Lenis 3D scroll-driven UI showcase & design reference
│       ├── src/
│       └── package.json
├── docs/
│   └── TEAM_TASKS.md           # Roles, deliverables, task backlog & collaborator sync workflow
├── prototype/                  # JavaScript (React + Vite + jsconfig) web prototype (TrackIT modules)
│   ├── src/
│   │   ├── components/         # ParentView, SchoolView, DriverView, AlertTimeline, RouteComparisonCard, ScanSimulatorModal, Scene3DBackground, ForumIntroOverlay
│   │   ├── utils/              # transportLogic.js, soundEffects.js (siren, TTS & intro chimes), unit tests
│   │   └── data/seedData.js
│   ├── jsconfig.json
│   ├── package.json
│   └── vite.config.js
└── README.md
```

## Implementation Phases

1. **Phase 1 — Core MVP (PBL Demo)**
   - Firebase Auth (Phone OTP + Admin email), Firestore/RTDB schema, Security Rules.
   - Flutter app: Parent live map + trip status, Driver start/end trip + GPS streaming + one-tap delay broadcast + SOS.
   - Admin dashboard: Live multi-vehicle map, routes/stops management, incident log, compliance expiry tracker.
   - Simulated/BLE boarding scan triggering real-time parent notifications and auto-synced attendance.
2. **Phase 2 — Payments & Hardware Pilot**
   - Razorpay/Cashfree UPI integration for private van/auto operators with webhook reconciliation and reminders.
   - Physical RFID/BLE reader integration with offline-first queueing.
   - Vendor performance scoring and bulk parent broadcasts.
3. **Phase 3 — Scale & Ecosystem**
   - Dashcam/CCTV stream integration for supported hardware.
   - Verified-driver marketplace, bundled insurance hooks, and compliance document generator.
   - Multi-vendor aggregator REST API for external ERPs.

## CI/CD & Branching

GitHub Actions workflows enforce quality gates with least-privilege permissions (`contents: read` by default), concurrency cancellation for superseded runs, and artifact retention:

| Workflow | Trigger | Checks & Outputs |
| :--- | :--- | :--- |
| [flutter-ci.yml](.github/workflows/flutter-ci.yml) | Push (`main`, `feat/**`, `fix/**`, `chore/**`) & PRs touching `apps/mobile/**` | `flutter pub get`, `flutter analyze`, `flutter test --coverage`, release Android APK artifact, Flutter Web artifact |
| [prototype-ci.yml](.github/workflows/prototype-ci.yml) | Push & PRs touching `prototype/**` | `bun install --frozen-lockfile`, `tsc --project jsconfig.json --noEmit`, `node --test`, Vite production build (`dist` artifact) |
| [release.yml](.github/workflows/release.yml) | Version tags (`v*.*.*`) or manual dispatch | Runs Flutter quality gates, builds APK + zipped Web bundle, publishes GitHub Release on tag push |

Dependency updates are automated via [dependabot.yml](.github/dependabot.yml) for `pub` (`/apps/mobile`), `npm` (`/prototype`), and `github-actions` (`/`).

**Branch & release workflow:**
- Keep `main` protected and merge changes via pull requests once CI checks pass.
- Work on feature branches such as `feat/flutter-app`, `feat/firebase-backend`, or `fix/<issue>`.
- Push a semver tag (for example `git tag v0.1.0 && git push origin v0.1.0`) to trigger automated release artifacts.

## Getting Started

### Flutter App (`apps/mobile`)
```bash
cd apps/mobile
flutter pub get
flutter run
```

Run checks and tests:
```bash
flutter analyze
flutter test
```

### Web Prototype (`prototype` — JavaScript)
```bash
cd prototype
bun install
bun run dev
```

Run checks and tests:
```bash
bun run lint
bun run test
bun run build
```

### 3D Landing & UI Reference (`apps/landing`)
```bash
cd apps/landing
npm install
npm run dev
```

### Prerequisites
- Flutter SDK (3.x+)
- Node.js (20.x+) & npm/bun
- Optional for live maps/backend integration: Google Maps API key and Firebase project (Auth, Firestore, Realtime Database, Storage, Functions, Cloud Messaging)
