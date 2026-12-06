# WhatsSMS.io API Reference & Integration Guide

> Source: `API · WhatsSMS.io.html` (Extracted API specification)  
> System Target: ClinicCare Enterprise Platform (`notification-service` / `identity-service`)

## Overview

WhatsSMS.io provides a comprehensive HTTP API for messaging and communication services, covering **Account**, **Partners**, **Contacts**, **OTP**, **SMS**, **Gateways**, **WhatsApp**, **Android (USSD/Devices)**, and **Miscellaneous** utilities.

---

## 1. Account Management

### Get Remaining Credits
- **Endpoint:** `GET https://app.whatssms.io/api/get/credits`
- **Purpose:** Retrieve current SMS/WhatsApp messaging credit balances and subscription status.
- **Headers:** `Authorization: Bearer <API_KEY>` or `api-key: <KEY>`

### Get Subscription Package
- **Endpoint:** `GET https://app.whatssms.io/api/get/subscription`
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
- **Endpoint:** `POST https://app.whatssms.io/api/send/otp`
- **Content-Type:** `multipart/form-data`
- **cURL Example:**
  ```bash
  curl -X POST "https://app.whatssms.io/api/send/otp" \
       -H "Content-Type: multipart/form-data" \
       -F "secret=YOUR_API_SECRET" \
       -F "type=sms" \
       -F "message=Your ClinicCare verification code is {{otp}}" \
       -F "phone=+23765242209" \
       -F "expire=300"
  ```
- **Parameters:**
  - `secret`: API secret from WhatsSMS dashboard (Tools -> API Keys).
  - `type`: `sms` or `whatsapp`.
  - `message`: Message text containing the `{{otp}}` placeholder.
  - `phone`: Recipient mobile number in E.164 format (e.g., `+23765242209`).
  - `expire`: Expiration time in seconds (default `300`).

---

## 4. SMS Services

### Send Single SMS
- **Endpoint:** `POST https://app.whatssms.io/api/send/sms`
- **Content-Type:** `multipart/form-data`
- **cURL Example:**
  ```bash
  curl -X POST "https://app.whatssms.io/api/send/sms" \
       -H "Content-Type: multipart/form-data" \
       -F "secret=YOUR_API_SECRET" \
       -F "mode=devices" \
       -F "phone=+23765242209" \
       -F "message=ClinicCare: Your appointment is confirmed for tomorrow at 10:00 AM." \
       -F "sim=1"
  ```
- **Parameters:**
  - `secret`: API secret.
  - `mode`: `devices` (linked Android devices) or `credits` (gateway/partner routes).
  - `phone`: Recipient mobile number in E.164 format.
  - `message`: Content of the SMS.
  - `sim`: SIM card index (when using `devices` mode).

### Send Bulk SMS
- **Endpoint:** `POST https://app.whatssms.io/api/send/sms.bulk`
- **Purpose:** Broadcast notification messages to multiple patient or staff contact groups.

---

## 5. WhatsApp Integration

### Send Single Chat
- **Endpoint:** `POST https://app.whatssms.io/api/send/whatsapp`
- **Content-Type:** `multipart/form-data`
- **cURL Example:**
  ```bash
  curl -X POST "https://app.whatssms.io/api/send/whatsapp" \
       -H "Content-Type: multipart/form-data" \
       -F "secret=YOUR_API_SECRET" \
       -F "account=WHATSAPP_ACCOUNT_UNIQUE_ID" \
       -F "recipient=+23765242209" \
       -F "type=text" \
       -F "message=Hello from ClinicCare: Your lab results are now available."
  ```
- **Parameters:**
  - `secret`: API secret.
  - `account`: WhatsApp account unique ID (retrieved from `/get/wa.accounts` or dashboard).
  - `recipient`: Recipient mobile number, group address (`@g.us`), or LID/username.
  - `type`: `text`.
  - `message`: Text content of the chat.

### WhatsApp Account & Session Management
- **Link WhatsApp Account:** `GET https://app.whatssms.io/api/create/wa.link`
- **Get WhatsApp QR Image:** `GET https://app.whatssms.io/api/get/wa.qr` (Scan QR code to connect session)
- **Get WhatsApp Info after Linking:** `GET https://app.whatssms.io/api/get/wa.info`
- **Relink / Delete WhatsApp Account:** `GET https://app.whatssms.io/api/create/wa.relink`, `GET https://app.whatssms.io/api/delete/wa.account`

---

## 6. Android & USSD Gateway

- **Get Devices:** `GET https://app.whatssms.io/api/get/devices`
- **Send USSD Request:** `POST https://app.whatssms.io/api/send/ussd`

---

## 7. Miscellaneous

- **Get Shorteners:** `GET https://app.whatssms.io/api/get/shorteners` (URL shortening service for SMS/WhatsApp character optimization).

---

## Integration Recommendation for ClinicCare

1. **SMS Notifications & OTP:** Use WhatsSMS.io SMS and OTP endpoints as an alternative or primary provider for patient appointment reminders and password reset codes, addressing module requirements where Brevo SMS addons are restricted.
2. **WhatsApp Patient Engagement:** Utilize the WhatsApp linking and single/bulk chat endpoints for non-PHI logistical notifications (e.g., appointment confirmations, queue status updates) in compliance with SRS communication policies.
