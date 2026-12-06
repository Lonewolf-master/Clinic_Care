# WhatsSMS.io API Reference & Integration Guide

> Source: `API · WhatsSMS.io.html` (Extracted API specification)  
> System Target: ClinicCare Enterprise Platform (`notification-service` / `identity-service`)

## Overview

WhatsSMS.io provides a comprehensive HTTP API for messaging and communication services, covering **Account**, **Partners**, **Contacts**, **OTP**, **SMS**, **Gateways**, **WhatsApp**, **Android (USSD/Devices)**, and **Miscellaneous** utilities.

---

## 1. Account Management

### Get Remaining Credits
- **Endpoint:** `GET /api/v1/account/credits` (or similar account endpoint per WhatsSMS.io specification)
- **Purpose:** Retrieve current SMS/WhatsApp messaging credit balances and subscription status.
- **Headers:** `Authorization: Bearer <API_KEY>` or `api-key: <KEY>`

### Get Subscription Package
- **Endpoint:** `GET /api/v1/account/subscription`
- **Purpose:** Check active plan limits, renewal dates, and available feature quotas.

---

## 2. Contacts Management

- **Create Contact:** `POST /api/v1/contacts` — Add phone number, name, and attributes.
- **Create Group:** `POST /api/v1/contacts/groups` — Organize contacts into distribution lists.
- **Delete Contact / Group:** `DELETE /api/v1/contacts/{id}`, `DELETE /api/v1/contacts/groups/{id}`
- **Get Contacts / Groups / Unsubscribed:** `GET /api/v1/contacts`, `GET /api/v1/contacts/groups`, `GET /api/v1/contacts/unsubscribed`

---

## 3. OTP (One-Time Password)

### Send OTP
- **Endpoint:** `POST /api/v1/otp/send`
- **Request Body Example:**
  ```json
  {
    "phone": "+237600000000",
    "message": "Your ClinicCare verification code is: {{code}}",
    "expiry": 300
  }
  ```

### Verify OTP
- **Endpoint:** `POST /api/v1/otp/verify`
- **Request Body Example:**
  ```json
  {
    "phone": "+237600000000",
    "code": "123456"
  }
  ```

---

## 4. SMS Services

### Send Single SMS
- **Endpoint:** `POST /api/v1/sms/send`
- **Request Parameters:**
  - `recipient`: Phone number in international format (e.g. `+23765242209`)
  - `message`: Text content of the SMS
  - `sender_id`: Approved sender ID (e.g. `SANTEPLUS`)

### Send Bulk SMS
- **Endpoint:** `POST /api/v1/sms/bulk`
- **Purpose:** Broadcast notification messages to multiple patient or staff contact groups.

### Message & Campaign Management
- `GET /api/v1/sms/messages` (Single / Sent / Received / Pending)
- `DELETE /api/v1/sms/messages/{id}`
- `POST /api/v1/sms/campaigns` (Start / Stop / Delete campaigns)
- `GET /api/v1/gateway/rates` (Check gateway pricing and delivery rates)

---

## 5. WhatsApp Integration

WhatsSMS.io provides native WhatsApp account linking, session management, and messaging:

- **Link WhatsApp Account:** `POST /api/v1/whatsapp/link`
- **Get WhatsApp QR Image:** `GET /api/v1/whatsapp/qr` (Scan QR code to connect session)
- **Get WhatsApp Info after Linking:** `GET /api/v1/whatsapp/info`
- **Relink / Delete WhatsApp Account:** `POST /api/v1/whatsapp/relink`, `DELETE /api/v1/whatsapp/account`
- **Send Single Chat:** `POST /api/v1/whatsapp/chat/send`
  ```json
  {
    "phone": "+23765242209",
    "message": "Hello from ClinicCare: Your appointment is scheduled for tomorrow at 10:00 AM."
  }
  ```
- **Send Bulk Chats:** `POST /api/v1/whatsapp/chat/bulk`
- **Validate WhatsApp Phone Number:** `POST /api/v1/whatsapp/validate`
- **Campaigns & Chats Management:** Get/Delete sent/received chats, pending chats, groups, and campaigns (`/api/v1/whatsapp/...`)

---

## 6. Android & USSD Gateway

- **Get Devices:** `GET /api/v1/android/devices`
- **Send USSD Request:** `POST /api/v1/android/ussd`
- **Get / Delete USSD Requests:** `GET /api/v1/android/ussd`, `DELETE /api/v1/android/ussd/{id}`

---

## 7. Miscellaneous

- **Get Shorteners:** `GET /api/v1/misc/shorteners` (URL shortening service for SMS/WhatsApp character optimization).

---

## Integration Recommendation for ClinicCare

1. **SMS Notifications & OTP:** Use WhatsSMS.io SMS and OTP endpoints as an alternative or primary provider for patient appointment reminders and password reset codes, addressing module requirements where Brevo SMS addons are restricted.
2. **WhatsApp Patient Engagement:** Utilize the WhatsApp linking and single/bulk chat endpoints for non-PHI logistical notifications (e.g., appointment confirmations, queue status updates) in compliance with SRS communication policies.
