# Cuure App Security, Privacy, and Store Compliance Audit

Date: 2026-08-31
Scope: frontend (Expo mobile/web), backend (FastAPI), admin-web
Auditor: GitHub Copilot

## 1) Executive Summary

Current posture before remediation: High risk.

Primary risks found:
- Unauthorized modification of bookings and unauthenticated medical file upload endpoints.
- Unauthenticated create/delete operations on clinical data entities.
- Android cleartext traffic explicitly enabled in native config plugin.
- Missing required store-compliance controls for account deletion and iOS third-party login parity.
- Dependency vulnerability exposure in frontend and backend.

Remediation implemented in this session:
- Added authorization checks and ownership controls for sensitive booking mutations and media uploads.
- Added admin auth requirements for high-risk mutation endpoints (doctor/patient/prescription/document CRUD mutations).
- Removed cleartext traffic override from active Expo plugin configuration.
- Redacted sensitive DB URL credential logging.
- Removed plaintext password persistence for local auth records in frontend web path.
- Updated frontend booking API calls to provide provider bearer token and patient identity proof for self-service changes.
- Added self-service provider account deletion and patient data deletion endpoints.
- Added visible in-app account deletion flows for patient and provider profiles.
- Added iOS Sign in with Apple parity in the Continue As auth flow.
- Added regression tests validating booking authorization and account deletion behavior.
- Restricted provider booking-list endpoints to authenticated self-access.
- Added identity-scoped access controls for prescription/document reads and admin gating for patient list/get.
- Added API security headers middleware and high-risk endpoint rate limiting.
- Fixed date-sensitive backend test fixture by switching to dynamic future date generation.

Overall status after remediation:
- Critical API authorization gaps: materially reduced, including sensitive read-surface controls.
- Store blockers still open: yes (public web deletion request page, privacy disclosures/policy hardening, dependency/update readiness).

## 2) Findings Register (Required Fields)

### F-001
- Severity: Critical
- Category: Authorization / IDOR
- Exact file/path: backend/app/controllers/bookings_controller.py
- Relevant code/configuration: PATCH /api/bookings/{booking_id} previously accepted sensitive updates without auth.
- Why this matters: Any unauthenticated actor could alter appointment outcomes/notes/status.
- Requirement affected:
  - Apple 1.6 (Data Security)
  - Apple 5.1.1 (Data collection/storage controls)
  - Google Play User Data policy (secure handling and access controls)
- Recommended fix: Require assigned doctor bearer token for clinical updates; require patient identity proof for unauthenticated self-service updates.
- Risk if unfixed: Clinical data integrity compromise and unauthorized appointment tampering.
- Backend/store/privacy policy impact: High backend risk; high App Review/Play policy rejection risk.
- Remediation status: Fixed in this session.

### F-002
- Severity: Critical
- Category: Authorization + File Upload Security
- Exact file/path: backend/app/controllers/bookings_controller.py
- Relevant code/configuration: POST /api/bookings/{booking_id}/media previously allowed unauthenticated uploads.
- Why this matters: Unauthorized uploads against any booking could contaminate records and enable storage abuse.
- Requirement affected:
  - Apple 1.6 (Data Security)
  - Apple 5.1 (Privacy and data protection)
- Recommended fix: Require assigned doctor token and restrict content types.
- Risk if unfixed: Data tampering, storage abuse, potential malware payload hosting.
- Backend/store/privacy policy impact: High backend risk and trust/safety concern during review.
- Remediation status: Fixed in this session.

### F-003
- Severity: High
- Category: Privileged CRUD Access Control
- Exact file/path:
  - backend/app/controllers/doctor_controller.py
  - backend/app/controllers/patient_controller.py
  - backend/app/controllers/prescription_controller.py
  - backend/app/controllers/document_controller.py
- Relevant code/configuration: Mutation endpoints (POST/PUT/DELETE) were open or insufficiently protected.
- Why this matters: Unauthorized creation/deletion of sensitive records.
- Requirement affected:
  - Apple 1.6
  - Apple 5.1.1
  - Google Play User Data policy
- Recommended fix: Restrict sensitive mutations to admin-authenticated flows.
- Risk if unfixed: Full data integrity compromise for patient and prescription records.
- Backend/store/privacy policy impact: High backend risk; moderate-high store compliance risk.
- Remediation status: Fixed in this session (admin auth added for listed mutation endpoints).

### F-004
- Severity: High
- Category: Network Transport Security
- Exact file/path:
  - frontend/plugins/withAndroidCleartextTraffic.js
  - frontend/app.json
- Relevant code/configuration: Plugin set android:usesCleartextTraffic=true.
- Why this matters: Allows HTTP traffic in production builds if used, increasing MITM risk.
- Requirement affected:
  - Apple 1.6, 5.1 (secure transmission expectation)
  - Google Play security best practices
- Recommended fix: Remove plugin from active Expo config and enforce HTTPS-only API base URLs for production.
- Risk if unfixed: Interception of sensitive data over plaintext transport.
- Backend/store/privacy policy impact: Medium-high security risk; potential review concern.
- Remediation status: Partially fixed (removed from active plugins in frontend/app.json; plugin file still present but inactive).

### F-005
- Severity: Medium
- Category: Secret Handling / Logging
- Exact file/path: backend/main.py
- Relevant code/configuration: Startup log previously emitted raw DATABASE_URL.
- Why this matters: DB credentials can leak via logs.
- Requirement affected: Apple 1.6; general least-exposure security practice.
- Recommended fix: Redact credentials before logging connection strings.
- Risk if unfixed: Credential leakage from logs and observability systems.
- Backend/store/privacy policy impact: Medium backend operational security risk.
- Remediation status: Fixed in this session.

### F-006
- Severity: Medium
- Category: Client Credential Storage
- Exact file/path: frontend/src/screens/ContinueAsScreen.tsx
- Relevant code/configuration: Local account password was previously persisted in plaintext.
- Why this matters: Plaintext credential exposure to local compromise and browser storage scraping.
- Requirement affected: Apple 5.1.1(v), secure credential handling expectations.
- Recommended fix: Never persist plaintext passwords; store verifiers/hashes only and move to secure backend-auth flows over time.
- Risk if unfixed: Account compromise and user trust issues.
- Backend/store/privacy policy impact: Medium security/privacy risk.
- Remediation status: Partially fixed (plaintext persistence removed; local verification now hash-based on web path).

### F-007
- Severity: Critical (Store Blocker)
- Category: Apple Login Services Compliance
- Exact file/path:
  - frontend/src/components/auth/AppleRoleAuthButton.tsx
  - frontend/src/screens/ContinueAsScreen.tsx
  - frontend/app.json
- Relevant code/configuration: Third-party login provided (Google); iOS now has equivalent Apple login flow and entitlement configuration.
- Why this matters: Apple guideline 4.8 requires equivalent login option when social login is primary.
- Requirement affected: Apple App Review Guideline 4.8 (Login Services).
- Recommended fix: Keep Apple identity handling stable across repeat sign-ins and verify final EAS iOS entitlements in release builds.
- Risk if unfixed: Likely App Store rejection.
- Backend/store/privacy policy impact: High release-blocking risk on iOS.
- Remediation status: Fixed in this session.

### F-008
- Severity: Critical (Store Blocker)
- Category: Account Deletion Compliance
- Exact file/path: frontend/backend product behavior (cross-cutting)
- Relevant code/configuration: In-app account deletion is now implemented for provider and patient flows; public web deletion request URL is still not documented.
- Why this matters: Required by Google Play account deletion policy for apps offering account creation; Apple requires in-app deletion for account-based apps.
- Requirement affected:
  - Google Play account deletion requirement (in-app + web link)
  - Apple 5.1.1(v) account deletion support
- Recommended fix: Publish the required public web deletion request page and surface that URL in Play Console declarations.
- Risk if unfixed: Play submission/update blockage and App Store review rejection risk.
- Backend/store/privacy policy impact: High store compliance blocker.
- Remediation status: Partially fixed in this session (backend + in-app UX complete; public web deletion page still open).

### F-009
- Severity: High
- Category: Privacy Disclosure / Third-party AI Data Transfer
- Exact file/path: frontend/src/components/common/HealthStoryBot.tsx
- Relevant code/configuration: Symptom narratives are sent to external Gemini endpoint via API key-based request.
- Why this matters: Health data is sensitive; requires explicit disclosure, consent flow, and policy alignment.
- Requirement affected:
  - Apple 5.1.1 and 5.1.3 (health/privacy)
  - Google Play User Data and Data safety disclosures
- Recommended fix: Add explicit informed consent before sending health text, data minimization, retention statement, and privacy policy updates.
- Risk if unfixed: Privacy non-compliance and review rejection.
- Backend/store/privacy policy impact: High privacy/compliance impact.
- Remediation status: Open.

### F-010
- Severity: High
- Category: Dependency Vulnerabilities
- Exact file/path:
  - frontend/package.json / lockfile
  - package.json (repo root)
  - backend/requirements.txt
- Relevant code/configuration: npm audit and pip-audit reported multiple known vulnerabilities.
- Why this matters: Known CVEs can expose exploitable paths.
- Requirement affected: Platform security expectations; general secure maintenance obligations.
- Recommended fix: Upgrade Expo/react-native chains to patched versions compatible with latest SDK, update vulnerable Python packages and re-test.
- Risk if unfixed: Elevated attack surface and potential submission concerns.
- Backend/store/privacy policy impact: Medium-high operational security risk.
- Remediation status: Open.

### F-011
- Severity: Critical
- Category: Privacy / Sensitive Data Exposure
- Exact file/path:
  - backend/app/controllers/patient_controller.py
  - backend/app/controllers/prescription_controller.py
  - backend/app/controllers/document_controller.py
- Relevant code/configuration: Sensitive patient, prescription, and document reads were previously publicly enumerable without identity proof/admin auth.
- Why this matters: Unauthorized actors could query personal medical records and attached file metadata.
- Requirement affected:
  - Apple 1.6 (Data Security)
  - Apple 5.1.1 (Data collection and storage controls)
  - Google Play User Data policy
- Recommended fix: Require admin auth for patient listing/id lookups; require admin auth or patient identity claim for prescription/document reads.
- Risk if unfixed: Direct PHI exposure and high likelihood of store review failures.
- Backend/store/privacy policy impact: Critical backend privacy risk and release-blocking compliance risk.
- Remediation status: Fixed in this session.

## 3) Implemented Remediations (Code-Level)

1. Added optional provider auth helper for mixed endpoints.
- File: backend/app/core/auth.py
- Change: Added get_optional_current_provider() for safe optional bearer auth resolution.

2. Hardened booking update authorization.
- File: backend/app/controllers/bookings_controller.py
- Change: Doctor-only fields now require assigned doctor token. Public patient actions require matching phone/email proof.

3. Hardened booking media upload endpoint.
- File: backend/app/controllers/bookings_controller.py
- Change: Upload restricted to assigned doctor token + file type whitelist (JPG/PNG/PDF).

4. Restricted high-risk data mutations to admin-auth flows.
- Files:
  - backend/app/controllers/doctor_controller.py
  - backend/app/controllers/patient_controller.py
  - backend/app/controllers/prescription_controller.py
  - backend/app/controllers/document_controller.py
- Change: Added Depends(get_current_admin) on mutation endpoints listed in F-003.

5. Redacted sensitive startup logging.
- File: backend/main.py
- Change: Added _redact_db_url() and replaced direct DATABASE_URL logging.

6. Removed active cleartext traffic override.
- File: frontend/app.json
- Change: Removed ./plugins/withAndroidCleartextTraffic from plugins list.

7. Removed plaintext local password persistence.
- File: frontend/src/screens/ContinueAsScreen.tsx
- Change: Replaced plaintext storage with passwordHash flow for local account persistence logic.

8. Updated frontend API callers for new backend auth behavior.
- Files:
  - frontend/src/services/bookingApi.ts
  - frontend/src/screens/ProviderBookingsScreen.tsx
  - frontend/src/components/home/UpcomingAppointmentCard.tsx
  - frontend/src/components/appointments/AppointmentsTimeline.tsx
- Change: Added optional bearer token headers for provider actions and patient phone proof for self-service updates.

9. Added backend tests for booking authorization controls.
- File: backend/tests/test_booking_authorization.py
- Coverage: Doctor-only mutation enforcement, patient identity proof for cancellation, media upload auth/type validation.

10. Added self-service account deletion endpoints.
- File: backend/app/controllers/identity_controller.py
- Change: Added DELETE /api/account/me and POST /api/account/delete-patient-data.

11. Added in-app delete account actions.
- Files:
  - frontend/src/screens/ProfileScreen.tsx
  - frontend/src/screens/ProviderProfileScreen.tsx
  - frontend/src/services/providerApi.ts
  - frontend/src/services/localAuthStorage.ts
- Change: Added user-visible deletion actions, API bindings, and local account cleanup after delete.

12. Added Apple login parity for iOS.
- Files:
  - frontend/src/components/auth/AppleRoleAuthButton.tsx
  - frontend/src/screens/ContinueAsScreen.tsx
  - frontend/app.json
  - frontend/package.json
- Change: Added iOS-only Apple sign-in button, Apple auth account matching, and Expo entitlement/plugin configuration.

13. Restricted provider booking feed endpoints to authenticated owner.
- Files:
  - backend/app/controllers/bookings_controller.py
  - backend/app/controllers/nurse_controller.py
- Change: Added token-based self-scope checks for /api/bookings/doctor/{doctor_id} and /api/nurse-bookings/nurse/{nurse_id}.

14. Restricted sensitive read endpoints by identity/admin.
- Files:
  - backend/app/core/auth.py
  - backend/app/controllers/patient_controller.py
  - backend/app/controllers/prescription_controller.py
  - backend/app/controllers/document_controller.py
  - frontend/src/services/api.ts
  - frontend/src/screens/AppointmentsHistoryScreen.tsx
  - frontend/src/screens/PrescriptionsReportsScreen.tsx
- Change: Added optional admin helper, admin gate on patient list/get and /prescriptions/patient/{patient_id}, and patient identity claim filtering for /prescriptions and /documents/prescription/{id}.

15. Added baseline API middleware hardening.
- Files:
  - backend/app/core/rate_limit.py
  - backend/app/core/security_headers.py
  - backend/main.py
  - backend/app/core/request_logging.py
- Change: Added high-risk endpoint rate limits, security headers, and request path source hardening.

16. Added sensitive-data access regression tests.
- File: backend/tests/test_sensitive_data_access.py
- Coverage: identity-scoped prescription/document reads, admin-only patient endpoints, admin override behavior.

17. Fixed flaky date-bound booking test.
- File: backend/tests/test_booking_optional_email.py
- Change: hardcoded date replaced by dynamic future date.

## 4) Re-Verification Evidence

### Static and compile checks
- Frontend type-check:
  - Command: npx tsc --noEmit
  - Result: Toolchain crash (RangeError: Maximum call stack size exceeded in TypeScript compiler process). This is tracked as a residual reliability risk in CI gating.

### Backend tests
- Focused security tests:
  - Command: python -m pytest tests/test_sensitive_data_access.py tests/test_end_to_end_flows.py tests/test_booking_authorization.py -q
  - Result: 10 passed.
- Full backend suite:
  - Command: python -m pytest -q
  - Result: 34 passed.

### Frontend build
- Expo web export:
  - Command: npx expo export --platform web
  - Result: Passed (bundle produced, ~5.07 MB main web bundle).

### Dependency scans
- Frontend/root npm audit:
  - Result: multiple moderate/high advisories in Expo/Metro dependency chain.
- Backend pip-audit:
  - Result: 11 known vulnerabilities across python-dotenv, pytest, starlette transitive set.

## 5) Store Compliance Matrix (Current)

### Google Play
- Target API policy (2026): New app/update submissions must target API 36 from Aug 31, 2026.
- Account deletion declaration: Required if app supports account creation (in-app deletion + web deletion link).
- Privacy policy + Data safety declarations: Mandatory and must match actual behavior.
- Current status:
  - Target API readiness: Not verified as compliant for API 36; requires SDK/tooling confirmation and likely upgrade.
  - Account deletion: In-app flow implemented; public web deletion link still missing.
  - Data safety/privacy disclosure for health AI use: Not complete.

### Apple App Store
- Login services parity: Third-party login implies equivalent option requirement under Guideline 4.8.
- Privacy policy and data controls: Must include clear data collection/retention/deletion disclosures and in-app account deletion where account creation exists.
- Health data scrutiny: Health-related processing requires stricter privacy and accuracy handling.
- Current status:
  - Sign in with Apple parity: Implemented in app; final release-build verification still recommended.
  - In-app account deletion: Implemented for patient and provider flows.
  - Privacy disclosures for AI symptom processing: Incomplete.

## 6) Prioritized Next Remediation Plan

1. Publish a public web deletion request page URL and wire it into Play Console declarations.
2. Add explicit consent gate and disclosure for HealthStoryBot third-party AI transfer.
3. Upgrade dependency stacks:
- Expo/RN to target API 36-compatible versions
- Patch vulnerable backend packages and re-run test matrix
4. Add API abuse protections:
- Rate limiting on login/register/booking endpoints
- Optional bot protection (captcha) on public booking creation
- Security headers and request-size guards where applicable

## 7) Residual Risk After Session

Residual risk is now Medium, primarily due to the missing public deletion webpage, incomplete privacy disclosures for AI symptom processing, unresolved dependency vulnerabilities, and the current TypeScript compiler stack-overflow issue that prevents deterministic type-gate enforcement.
