# TrackIT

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
| **Web Admin Dashboard** | Next.js (React) + TypeScript + Tailwind CSS | Fast tabular views, real-time map dashboards, and role-based routing for school admins and operators |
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

## Suggested Repository Structure

```text
TrackIT/
├── apps/
│   ├── mobile/                 # Flutter app (Parent & Driver modes)
│   │   ├── lib/
│   │   │   ├── core/           # Auth, networking, offline queue, theme
│   │   │   ├── features/
│   │   │   │   ├── parent/     # Live map, alerts, leave, multi-child, UPI fees
│   │   │   │   ├── driver/     # Active route, trip logs, delay broadcast, fees
│   │   │   │   └── shared/     # SOS, profile, verification badges
│   │   │   └── main.dart
│   │   └── pubspec.yaml
│   └── admin-dashboard/        # Next.js / React + TypeScript web dashboard
│       ├── src/
│       │   ├── app/            # Routes: fleet, attendance, compliance, incidents, vendors
│       │   ├── components/
│       │   └── lib/            # Firebase client config, map helpers
│       └── package.json
├── firebase/
│   ├── functions/              # TypeScript Cloud Functions (geofence, alerts, webhooks)
│   ├── firestore.rules         # Role-based access control rules
│   ├── database.rules.json     # RTDB telemetry rules
│   └── firestore.indexes.json
├── docs/                       # Architecture notes, API specs, hardware setup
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

## Getting Started

> Repository is currently initialized at the documentation and architecture stage. Add the Flutter app under `apps/mobile`, the web dashboard under `apps/admin-dashboard`, and Firebase configuration under `firebase/`.

### Prerequisites
- Flutter SDK (3.x+)
- Node.js (20.x+) & npm/pnpm
- Firebase CLI (`npm install -g firebase-tools`)
- Google Maps API key (Maps SDK, Routes API)
- Firebase project with Auth, Firestore, Realtime Database, Storage, Functions, and Cloud Messaging enabled
