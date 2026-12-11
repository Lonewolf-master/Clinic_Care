# ClinicCare — Unified Dynamic Portal Frontend
## Frontend implementation README for AI coding agents

**Document type:** Frontend product and implementation brief  
**Project:** ClinicCare — Hospital Management System  
**Facility context:** Santé Plus Polyclinic, Cameroon  
**Status:** Proposed product direction; open decisions are listed at the end  
**Primary objective:** Build one unified, permission-driven portal for all authenticated hospital personnel.

---

## 1. Product vision

ClinicCare must provide **one universal portal** for all hospital personnel. Do not build separate frontend portals or separate login experiences for Doctors, Nurses, Pharmacists, Laboratory Technicians, Cashiers, Administrators, or other staff groups.

Every staff member uses:

- One ClinicCare account.
- One login flow.
- One unified frontend application.
- One consistent navigation and visual system.

The portal adapts to the authenticated user's **effective permissions**. The modules, tabs, pages, menu items, and actions available to a user must be based on the roles and individual permissions assigned to that user's existing account.

A user's responsibilities can change over time. An administrator should be able to grant an additional role or permission, or revoke access, without creating another account. Once the updated authorization is retrieved, the same user should see the newly authorized service areas and actions.

**Core principle: one person, one account, multiple authorized responsibilities.**

## 2. Non-negotiable product rules

1. **One portal, not role-specific portals.** Do not create separate Doctor, Nurse, Pharmacy, Laboratory, Cashier, or Admin frontend applications.
2. **One account can have multiple roles.** A user may be a Doctor and also have approved Pharmacy access, for example.
3. **Roles and permissions are separate concepts.** A role groups permissions; a permission authorizes a particular resource or action.
4. **The interface is permission-driven.** Display only the service areas, pages, tabs, and actions the user is authorized to access.
5. **Permission changes do not require a new account.** Existing users must receive updated access after an administrator changes their assignments.
6. **Universal features are available to all authenticated users.** At minimum, Notifications and My Profile must always be available.
7. **Frontend visibility is not security.** The backend must enforce authorization independently on every protected API operation.
8. **Do not infer access from job title or seniority.** A user's title, department, or rank must not automatically grant permissions unless an approved policy explicitly defines that mapping.
9. **Do not hardcode role-to-screen assumptions.** Build the frontend from the authorization data and configuration supplied by the backend.
10. **Preserve one consistent user experience.** Users with different permissions use the same application shell and design language.

## 3. Terminology and authorization model

Use the following concepts consistently in the frontend and API contracts.

| Concept | Meaning |
|---|---|
| User | An individual staff account with a stable identity. |
| Role | A named collection of permissions representing an approved hospital responsibility, such as Doctor, Nurse, Pharmacist, Cashier, Laboratory Technician, or Administrator. |
| Permission | A specific authorization to view or perform an operation on a resource. |
| Role assignment | The relationship that grants a role to a user. A user may have multiple active role assignments. |
| Individual permission | An explicitly granted exception or additional permission assigned directly to a user, where the backend policy permits it. |
| Effective permissions | The complete set of permissions the backend determines the user currently has after evaluating all role assignments and approved individual grants/restrictions. |
| Service/module | A ClinicCare functional area, such as Patient Management, Clinical Management, Laboratory, or Pharmacy. |
| Navigation item | A module, page, tab, or action entry displayed to the user when authorized. |

### 3.1 Multiple roles

The default model is **additive role assignment**: a user may hold several roles at the same time, and the portal exposes the union of their authorized capabilities, subject to backend policy.

Example:

- Initial assignment: Doctor.
- Administrator adds: Pharmacy.
- The same account now has the effective permissions of Doctor plus the approved Pharmacy permissions.
- The Pharmacy service entry becomes visible without creating another user account.
- Clinical Management remains available.
- If the Pharmacy role is later revoked, Pharmacy access disappears while the user's Doctor access remains.

Use one shared staff portal with a tab for each supported active role/work area assigned to the user. Tabs change the active workspace context only; they do not grant, remove, or narrow effective permissions. The backend switch-role operation may update the active-role claim, but every tab and action must continue to be authorized against the user's complete effective permission set. The Administration workspace remains a distinct Admin-only area within the same application shell. Users with both Admin and staff roles may enter either area without changing accounts.

### 3.2 Fine-grained permissions

Do not treat access to a whole module as permission to perform every action in that module. Support separate capabilities such as:

- View a module.
- View a record.
- Create a record.
- Edit a record.
- Finalize or sign a record.
- Approve or validate a record.
- Cancel or reverse an operation.
- Dispense medication.
- Issue a refund.
- Export or print sensitive information.
- Manage users, roles, or permissions.

Use the permission identifiers and resource/action model returned by the backend. Do not invent production permission codes in the frontend.

## 4. Unified portal structure

The same portal shell is used by every authenticated user. Its content changes according to permissions.

### 4.1 Global application shell

The shared shell should include:

- ClinicCare branding.
- Global search or module search, if supported by the backend/product scope.
- Notifications access.
- Help/support access, if available.
- The signed-in user's profile/avatar and account menu.
- A main content area for the dashboard or selected service.
- A consistent way to return to the home dashboard.

The user identity and account controls must remain consistent as users move between services.

### 4.2 Universal features

The following features must be available to every authenticated staff user:

**Notifications**
- Display notifications relevant to the signed-in user.
- Show unread status/count when available.
- Open the notification centre or notifications page.
- Do not expose another user's notifications.
- Notification content and actions must still respect authorization and privacy rules.

**My Profile**
- Display the current user's own account/profile information.
- Allow only the profile actions supported by the backend and product requirements.
- Do not expose another user's profile through the personal profile area.
- Profile access must not imply permission to change roles or access rights.

Notifications and My Profile are universal navigation destinations. They must not depend on a Doctor, Nurse, Pharmacy, or other service role.

### 4.3 Permission-controlled service areas

Examples of service areas that may appear when authorized:

- Patient Management
- Appointments & Queue
- Clinical Management
- Laboratory
- Pharmacy
- Billing & Payments
- Maternity & ANC
- Inventory & Supplies
- Reports & Analytics
- Administration / Access & Role Management
- Security
- Backup & Recovery
- System Settings

The list above is a product-level illustration. The frontend must use the actual modules and navigation configuration available in the ClinicCare project and backend. Do not display unavailable or unapproved modules just because they are listed in this README.

### 4.4 Home dashboard

The home dashboard should act as the user's personalized launchpad.

- Display only service cards or entries the user is authorized to open.
- Keep universal features such as Notifications and My Profile available to all authenticated users.
- Do not render disabled-looking cards for modules the user cannot access, unless a future product decision explicitly requests an access-request experience.
- Avoid leaking restricted service names, patient data, metrics, or counts to unauthorized users.
- Recompute the visible dashboard when the effective permission set changes.
- If a user has access to many modules, keep the dashboard usable with responsive layout, sensible grouping, and search/filtering where supported.

### 4.5 Navigation inside a module

Opening a module must not launch a separate role-specific portal or a second application shell.

Use the same global shell and render the selected module within the main content area. Its internal pages, tabs, and actions should also be permission-driven.

Do not add a persistent left or right sidebar to the universal home dashboard. The approved visual direction is a full-width layout with top-level controls and a central service-card grid. Inside a module, prefer clear page headings, breadcrumbs, tabs, or compact in-page navigation rather than a separate role-specific portal. Any module navigation must still obey permissions.

## 5. Administrator: Access & Role Management

Provide an **Access & Role Management** area for administrators who possess the relevant administrative permissions. This is part of the same ClinicCare portal, not a separate application.

Authorized administrators should be able to:

1. View and search staff accounts.
2. View a user's current role assignments.
3. View the user's effective permissions.
4. Create and maintain roles, subject to the approved administration policy.
5. View the permissions grouped under each role.
6. Assign more than one role to the same user.
7. Add or revoke a role assignment for an existing user.
8. Grant or revoke individual permissions only where policy permits.
9. See the effect of an assignment change before confirming it, where practical.
10. Record a reason for sensitive access changes if required by policy.
11. Review the audit history of grants, changes, and revocations.

### 5.1 Access-change flow

Expected user flow:

1. Administrator opens Access & Role Management.
2. Administrator finds an existing staff account.
3. Administrator reviews the current roles and effective permissions.
4. Administrator selects an additional role or permitted individual grant.
5. The system displays the access being added or removed.
6. Administrator confirms the change.
7. Backend validates that the administrator is allowed to make the change.
8. Backend persists the assignment and records an audit event.
9. The affected user's authorization is refreshed or invalidated.
10. The user's portal retrieves the new effective permissions and updates the visible navigation and available actions.

The frontend must not show a success state until the backend confirms that the assignment change succeeded.

### 5.2 Separation of duties

Do not allow a user to grant themselves access unless a specifically approved administrative process explicitly allows it. Do not assume every administrator can assign every permission. High-risk permissions may require a higher administrative authority or additional approval. The backend is the source of truth for these rules.

## 6. Permission-driven frontend behaviour

Build a centralized authorization layer rather than scattering role-name checks throughout components.

### 6.1 Expected authorization flow

1. User signs in through the existing ClinicCare authentication flow.
2. Frontend obtains the authenticated user's identity and authorization context from the backend.
3. Authorization context includes effective permissions and, where appropriate, role assignments and permitted navigation metadata.
4. Frontend builds the dashboard and navigation from that context.
5. Before rendering a protected page or action, frontend checks the corresponding permission.
6. Backend independently checks the same authorization on every protected request.
7. When access changes, frontend refreshes the authorization context and updates the UI.

### 6.2 Suggested frontend authorization services

Adapt names to the existing codebase; these are conceptual responsibilities, not a mandate to create a particular framework or file structure.

- **Auth provider/service:** current authenticated identity and session lifecycle.
- **Permission provider/service:** loads, caches, refreshes, and exposes effective permissions.
- **Authorization utility:** checks whether a user may perform a named action on a resource.
- **Navigation configuration:** maps service/page entries to required permissions.
- **Protected route/page guard:** prevents unauthorized page rendering and redirects to an appropriate permitted destination.
- **Protected action control:** hides or disables actions according to the agreed UX policy and permission result.
- **Access-change refresh handler:** refreshes authorization after a user or administrator changes access.

Use a consistent permission-checking API, for example a conceptual `hasPermission("resource.action")`. Replace this example with the real permission identifiers from the backend. Do not create a second source of truth in the frontend.

### 6.3 Avoid role-name checks for authorization

Avoid code such as:

```js
if (user.role === "DOCTOR") {
  // show clinical tools
}
```

Prefer permission-based checks:

```js
if (hasPermission("clinical.encounter.view")) {
  // show the authorized clinical entry
}
```

The permission string above is illustrative only. Use the actual backend permission key.

Role names may be displayed as informational labels in the user's account or access-management screens, but they should not be the primary mechanism for authorizing an operation.

### 6.4 Authorization must be enforced twice

**Frontend responsibilities**
- Build navigation from effective permissions.
- Hide unavailable modules and actions.
- Guard protected routes and deep links.
- Handle expired or refreshed authorization context.
- Show understandable access-denied states.
- Avoid exposing sensitive data before permission checks complete.

**Backend responsibilities**
- Validate permission on every protected API request.
- Validate record-level and context-specific access where required.
- Reject unauthorized operations even if a user manually enters a URL, changes browser state, or calls an endpoint directly.
- Enforce separation-of-duty and high-risk action policies.
- Audit relevant access and authorization changes.

A hidden button is not an authorization control.

## 7. Live permission changes and session behaviour

A role grant or revocation must affect the same user account.

- The frontend should refresh authorization after a confirmed access change.
- If the affected user is currently signed in elsewhere, the system should provide a way to make the new authorization effective promptly, using the session-refresh or revocation mechanism supported by the backend.
- Revoked permissions must not remain usable simply because an old frontend page is open.
- The backend must reject requests made with stale or revoked authorization.
- The frontend should handle an authorization failure by refreshing permissions once where appropriate, then removing inaccessible controls and routing the user to a permitted page.
- Do not rely only on long-lived role or permission claims embedded in a token if the backend cannot revoke or refresh them promptly.

The exact refresh mechanism (push event, short-lived access token, session version, polling, or another approved approach) must follow the existing ClinicCare backend architecture. Do not invent a new authentication protocol without reviewing the existing implementation.

## 8. Universal visual and interaction design

Use the approved visual direction from the ClinicCare design discussions:

**A full-width, no-sidebar portal inspired by Apple's design principles.**

Apply these principles:

- **Clarity:** clear labels, familiar icons, readable typography, obvious hierarchy.
- **Deference:** focus on hospital work and information rather than decoration.
- **Depth:** use restrained layering, subtle borders and soft shadows where they improve hierarchy.
- **Consistency:** consistent card dimensions, spacing, icon style, buttons, form controls, and page headings.
- **Simplicity:** avoid visual clutter, unnecessary controls, redundant navigation, and crowded screens.
- **Responsive behaviour:** support common desktop and tablet sizes and adapt gracefully to smaller screens.

### 8.1 Home-screen layout

- No persistent left sidebar.
- No persistent right sidebar.
- Use a compact top header for ClinicCare branding, search (if in scope), Notifications, Help (if in scope), and the current user's profile/account menu.
- Use a spacious central content area.
- Show a personalized welcome or page heading.
- Present authorized services as a responsive grid of service cards or a similarly clear full-width layout.
- Use restrained blue as the primary brand accent, with subtle supporting colours for icons or categories.
- Use consistent card spacing, padding, typography, icon sizing, and interaction affordances.
- Keep Notifications and My Profile accessible as universal features. They may appear in the global header/account controls and/or as dashboard cards, but do not create duplicate or confusing navigation.
- Display loading, empty, error, and access-denied states clearly.
- Do not use colour alone to communicate permission, status, or urgency.

### 8.2 Service cards

Each service card should have:

- A recognizable icon.
- A clear service name.
- A short description.
- A consistent clickable area.
- A visible hover/focus state.
- Keyboard accessibility and an accessible name.
- A link or navigation affordance that makes it clear the card opens a service.

Only render a card when the user is authorized to open that service, unless an approved access-request feature is added later.

### 8.3 Accessibility and usability

- Ensure readable contrast and scalable text.
- Support keyboard navigation and visible focus.
- Provide accessible labels for icons and controls.
- Do not rely on hover as the only way to reveal an action.
- Confirm destructive or high-impact operations.
- Show clear validation and error messages.
- Preserve unsaved work when safe and supported.
- Avoid unnecessary motion and respect reduced-motion preferences.

## 9. Example user scenarios

These scenarios define expected behaviour. The role-to-permission mappings are illustrative and must be approved by the clinic.

### Scenario A — Doctor receives Pharmacy access

**Given** a staff member has an existing ClinicCare account with Doctor access.  
**When** an authorized administrator assigns the Pharmacy role to that account.  
**Then**
- No second account is created.
- The account identity remains unchanged.
- The backend updates the role assignment and audit history.
- The user's effective permissions include the approved Doctor and Pharmacy permissions.
- Pharmacy appears in the user's portal after authorization refresh.
- The user only receives the Pharmacy actions explicitly granted by those permissions.

### Scenario B — Temporary additional responsibility is revoked

**Given** a user has Doctor and Pharmacy roles.  
**When** an authorized administrator revokes the Pharmacy role.  
**Then**
- Doctor permissions remain.
- Pharmacy navigation and actions are removed after the updated authorization is applied.
- The backend rejects further Pharmacy API operations.
- The revocation is recorded in the audit history.

### Scenario C — Staff member has multiple responsibilities

**Given** a user has two or more active roles.  
**When** the user signs in.  
**Then** the same unified portal displays all service areas permitted by the user's effective permissions. The user does not need to create or switch accounts.

### Scenario D — Universal features

**Given** any authenticated staff user, regardless of their service roles.  
**When** the user opens the portal.  
**Then** Notifications and My Profile are available, subject to their own data-level access rules.

### Scenario E — Unauthorized deep link

**Given** a user does not have permission to access a protected module or page.  
**When** the user manually enters its URL or attempts a protected API operation.  
**Then** the frontend does not expose the protected page or data, and the backend rejects the unauthorized API request.

### Scenario F — Administrator lacks a high-risk grant

**Given** an administrator does not have authority to grant a high-risk permission.  
**When** that administrator attempts the assignment.  
**Then** the backend rejects the change and the frontend displays a clear message. The frontend must not bypass the policy.

## 10. Requirements and acceptance criteria

| ID | Requirement | Acceptance criteria |
|---|---|---|
| DYN-PORTAL-01 | Unified portal | All staff use one frontend application and one sign-in experience. No separate role-specific portal is created. |
| DYN-PORTAL-02 | Multi-role account | One user account can hold multiple active role assignments. |
| DYN-PORTAL-03 | Permission-driven dashboard | Only service areas the user is authorized to access are displayed. |
| DYN-PORTAL-04 | Permission-driven pages/actions | Tabs, pages, and individual actions are displayed or enabled only when their required permissions are present. |
| DYN-PORTAL-05 | Universal features | Notifications and My Profile are available to every authenticated user. |
| DYN-PORTAL-06 | Administrator role management | Authorized administrators can assign and revoke roles for existing users. |
| DYN-PORTAL-07 | Same-account access change | Granting another role does not require creating another user account. |
| DYN-PORTAL-08 | Timely authorization refresh | Updated permissions are retrieved and reflected promptly after access changes. |
| DYN-PORTAL-09 | Backend authorization | Protected API operations are independently authorized by the backend. |
| DYN-PORTAL-10 | Revocation enforcement | Revoked access is rejected by the backend, including from stale sessions or open pages. |
| DYN-PORTAL-11 | Auditability | Role and individual permission grants, changes, and revocations are auditable. |
| DYN-PORTAL-12 | No title-based implicit access | Job title or rank does not grant access unless an approved backend policy explicitly maps it. |
| DYN-PORTAL-13 | Shared visual shell | All modules open within the same application shell and visual system. |
| DYN-PORTAL-14 | No sidebar home dashboard | The universal home screen uses a full-width layout without persistent left or right side navigation. |
| DYN-PORTAL-15 | Accessible responsive UI | Dashboard and module navigation remain usable across supported screen sizes and with keyboard/accessibility tools. |

## 11. Suggested implementation sequence

1. **Inspect the existing project first.** Read the frontend README, project instructions, routing, authentication, API client, design system, and current permission implementation. Reuse the existing stack and conventions.
2. **Confirm backend authorization contract.** Identify how the backend returns roles, effective permissions, navigation metadata (if provided), and permission-change results. Do not guess the contract.
3. **Create the shared application shell.** Implement the header, global account controls, universal Notifications/Profile entry points, responsive content area, and full-width dashboard.
4. **Implement centralized permission state.** Load and expose effective permissions in one authorization provider/service.
5. **Build permission-driven dashboard/navigation.** Use configuration and permission checks rather than hardcoded role-specific dashboards.
6. **Build protected routes and actions.** Apply frontend route/page/action guards while relying on the backend for final authorization.
7. **Build Access & Role Management screens.** Use the actual authorized administrative APIs.
8. **Implement authorization refresh and revocation handling.** Ensure grants and revocations become effective promptly.
9. **Add audit visibility where authorized.** Show access-change history only to users with the relevant audit permission.
10. **Test combined roles and permission edge cases.** Include direct URL access, stale sessions, revocation, API denial, and universal features.
11. **Verify the visual system and accessibility.** Check responsive layout, keyboard interaction, contrast, loading states, and consistency across modules.

## 12. Guidance for the AI coding agent

Before changing code:

- Inspect the existing repository and identify its framework, routing, state-management, styling, component, and API conventions.
- Read all existing frontend project instructions and relevant module documentation.
- Inspect the existing authentication and backend permission contracts.
- Identify which parts of the current implementation assume one role per user or separate role-specific portals.
- Do not replace an existing architecture or dependency without a clear reason.
- Do not invent API endpoints, database fields, role names, permission identifiers, or response shapes. Confirm them from the codebase or backend contract.
- If a required backend capability does not exist, document it as a backend dependency instead of simulating a secure implementation in the frontend.
- Keep this README's product rules intact unless the Product Owner explicitly changes them.
- After implementation, report the files changed, the permission model used, the API contract relied on, tests run, and unresolved dependencies.

## 13. Security and clinical safety considerations

ClinicCare handles sensitive health and operational information. The portal must not expose data merely because a user can see a module entry.

- Apply permissions at both module and action level.
- Where necessary, apply record-level rules such as assignment, department, care relationship, or other approved context.
- Do not assume a Doctor can access every patient's record or that all Pharmacy users can dispense every prescription.
- Protect clinical finalization, prescription issuance, laboratory validation, medicine dispensing, refunds, exports, user administration, and security settings with explicit permissions.
- Follow the established ClinicCare audit, privacy, and access-control requirements.
- Never store privileged permissions only in browser storage as the authority.
- Do not put sensitive patient information into menu labels, notifications previews, URLs, or client-side logs unless explicitly approved.
- The backend remains the authorization source of truth.

## 14. Out of scope unless separately approved

Do not implement these as assumptions:

- Separate portals or separate accounts for each profession.
- Automatic permission inheritance from job title, seniority, or department.
- Self-service role elevation.
- User-to-user permission delegation.
- Temporary role expiry or scheduled access windows.
- A role-switching selector that hides other assigned roles.
- Access-request workflows for modules the user cannot see.
- A configurable visual dashboard that lets users pin/reorder cards, beyond any existing approved feature.
- New authentication, token, push-notification, or real-time infrastructure not present in the approved backend design.

These may be added after product and security approval.

## 15. Open decisions to confirm

The frontend can be started using the defaults below, but the Product Owner should confirm them before treating them as final policy.

| Question | Recommended starting assumption | Why it matters |
|---|---|---|
| How should users navigate multiple assigned responsibilities? | Use one staff portal with tabs for assigned work areas; the active tab changes workspace context but all permissions remain additive. Keep Administration as a separate Admin-only workspace. | Matches the requirement for one account and one staff portal while preserving a distinct access-management area. |
| Can administrators grant individual permissions outside predefined roles? | Support only if the backend and access policy explicitly allow it; otherwise role assignments only. | Individual grants can create exceptions that are harder to review. |
| Who can assign high-risk permissions? | Only specifically authorized administrators; some grants may require a higher authority or approval. | Prevents uncontrolled privilege escalation. |
| How quickly must role changes take effect? | On the next authorization refresh, with backend revocation effective immediately for protected requests. | Defines session and token behaviour. |
| Should users see inaccessible modules? | No. Hide unauthorized modules by default. | Avoids clutter and revealing service areas unnecessarily. |
| Should users be able to request access to hidden modules? | Not in the first implementation unless approved. | Keeps the first release focused on administrator-managed access. |
| Should Notifications and My Profile appear as dashboard cards, header items, or both? | Keep them universally accessible in the global header/account area; dashboard cards are optional. | Avoids duplicated navigation. |
| What is the exact approved visual implementation? | Full-width, no-sidebar dashboard; Apple-inspired clarity, restraint, whitespace, consistency, subtle depth, and responsive service cards. | Aligns the portal with the agreed UI direction. |

---

## 16. Core instruction to the implementation agent

**Build one ClinicCare portal, not one portal per hospital profession.** Every staff member signs in with one account. A user may have multiple roles. The portal displays service areas, pages, tabs, and actions according to the user's effective permissions. An authorized administrator can grant or revoke access on the existing account, and the portal updates without creating another account. Notifications and My Profile remain universal features for all authenticated users. Use a full-width, no-sidebar interface and enforce every permission on the backend as well as reflecting it in the frontend.

**Do not treat this README's illustrative role matrix or examples as the final clinical permission policy.** Use the approved backend permission catalogue and clinic-approved role assignments as the source of truth.
