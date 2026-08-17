# Cuure App Public Release Plan

## Goal
Host the backend in production, connect the mobile app to production API, and release the Android app publicly on Google Play.

## Timeline
1. Week 1: Backend production setup
2. Week 2: App hardening and compliance
3. Week 3: Play Console testing tracks and submission
4. Week 4: Staged rollout and monitoring

## Phase 1: Backend Production Hosting

### 1. Choose hosting
- Recommended for speed: Render (API) + managed Postgres
- Alternatives: Railway, Fly.io, AWS ECS, GCP Cloud Run

### 2. Move database to Postgres
- Replace SQLite in production with managed Postgres
- Set production DATABASE_URL via host secrets
- Run schema migration and seed required data

### 3. Move uploads to cloud object storage
- Replace local uploads directory for production
- Use S3-compatible storage (AWS S3, Cloudflare R2, or Supabase Storage)
- Store file URLs in DB

### 4. Production config and secrets
- Store env vars in hosting secret manager
- Configure:
  - DATABASE_URL
  - SMTP credentials
  - Auth/JWT secrets
  - CORS allowed origins
  - Any third-party API keys

### 5. API production baseline
- Enable HTTPS only
- Add custom domain (example: api.yourdomain.com)
- Add health check monitoring
- Add rate limiting
- Enable DB backups

## Phase 2: App Productionization

### 1. Environment separation
- Keep development and production API URLs separate
- Use production API URL for release builds
- Never point production build to localhost or LAN IP

### 2. EAS build profiles
- Keep preview profile for internal APK testing
- Use production profile for Play Store AAB

### 3. App identity and metadata
- Confirm final Android package name
- Confirm app name, icon, splash, versioning
- Review requested permissions

### 4. Observability
- Add crash reporting (Sentry or Firebase Crashlytics)
- Add key app analytics events

## Phase 3: Security and Compliance

### 1. Security checklist
- Validate all API input server-side
- Enforce auth and authorization on protected routes
- Restrict upload file type and size
- Remove sensitive debug logs
- Add abuse protection/rate limits

### 2. Legal and policy
- Publish Privacy Policy URL
- Complete Play Data Safety form accurately
- Add Terms of Service (recommended)

### 3. Operations readiness
- Monitor uptime, error rate, latency, DB metrics
- Add alerting for downtime and elevated 5xx

## Phase 4: QA and Release Testing

### 1. Device and network testing
- Test Android 10 to 15
- Test low-memory devices
- Test on slow network and offline scenarios

### 2. Feature smoke tests
- Login and identity flow
- Doctor listing and availability
- Booking creation and update
- Nurse booking flow
- Prescription and document upload flow
- Notification/email flow

### 3. Track progression
1. Internal testing
2. Closed testing
3. Open testing (optional)
4. Production

## Phase 5: Play Store Launch

### 1. Play Console setup
- Create app listing
- Fill content rating
- Fill data safety details
- Set ads declaration
- Add privacy policy URL
- Provide app access instructions if login is required

### 2. Build and upload
- Build Android AAB using EAS production profile
- Upload to internal track first
- Validate crashes and policy checks
- Promote to closed track, then production

### 3. Staged rollout strategy
1. Day 1: 5%
2. Day 3: 20%
3. Day 5: 50%
4. Day 7: 100% (if stable)

## Suggested CI/CD
- PR checks: lint, typecheck, tests
- Main branch: deploy backend to staging
- Tagged release: trigger EAS production build
- Enforce release notes and version bump each release

## Cost Estimate (Early Stage)
- Backend hosting: $10 to $30/month
- Managed Postgres: $15 to $50/month
- Object storage: $0 to $20/month initially
- Monitoring/logging: $0 to $30/month
- Typical total: $25 to $130/month

## Top Risks and Mitigation

### 1. API unreachable from app
- Mitigation: strict environment separation and pre-release endpoint checks

### 2. File loss from local container storage
- Mitigation: object storage migration before public launch

### 3. Play rejection
- Mitigation: align app behavior with policy forms and privacy disclosures

### 4. Performance bottlenecks
- Mitigation: indexes, connection pooling, and performance monitoring

## Immediate Next Actions
1. Deploy backend to production with Postgres and HTTPS
2. Move upload handling to object storage
3. Wire production API URL for release builds
4. Run closed testing in Play Console
5. Start staged production rollout
