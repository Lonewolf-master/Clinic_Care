// WHAT: Implements portal registration, login, OTP verification, and self-service.
// COVERS: Phase 7 patient authentication, anti-IDOR, OPEN(PORTAL-PHONE-CHANGE), OPEN(PORTAL-SHARED-PHONE)
// USES: patient/account models, tokens, bcrypt, OTP, and notification ports
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { validatePortalRegistration, validateLogin, validateOtp, validatePortalProfile } from '../domain/portal-schema.js';
import { validatePassword } from '../domain/password-policy.js';
import { AppError } from '../domain/errors.js';
import { hashPassword, comparePassword } from '../lib/password.js';
import { generateOtp, hashOtp, verifyOtp } from '../lib/otp.js';
import { presentPortalPatient } from '../presenters/patient.presenter.js';
import { normalizePhone } from '../domain/normalize.js';
import { isValidClinicId } from '../domain/clinic-id.js';
import { systemClock } from '../lib/clock.js';

const genericInvalid = () => new AppError('ERR_INVALID_CREDENTIALS', 'The identifier or password is incorrect.');
const sha = (value) => createHash('sha256').update(value).digest('hex');
export function createPatientPortalService({ models, patientService, tokens, config, notifications, clock = systemClock, dummyPasswordHash }) {
  function requireOtpDelivery() {
    if (config.nodeEnv === 'production' && notifications.isConfigured !== true) {
      throw new AppError('ERR_SERVICE_UNAVAILABLE', 'Patient verification and recovery are temporarily unavailable.');
    }
  }
  async function audit(action, actor, resourceId, outcome = 'SUCCESS', details = {}) {
    await models.accessAudit.insert({
      userId: actor?.sub ?? '00000000-0000-4000-8000-000000000000', role: actor?.role ?? 'PUBLIC',
      action, resourceType: 'PATIENT', resourceId: resourceId ?? null, sourceIp: actor?.ip ?? '127.0.0.1',
      outcome, details, correlationId: actor?.requestId ?? null
    });
  }
  const lookup = async (identifier) => {
    const phone = normalizePhone(identifier);
    return models.patientPortalAccount.findByIdentifier(isValidClinicId(identifier) ? identifier.toUpperCase() : phone ?? identifier);
  };
  async function sendOtp(account, purpose) {
    const previous = await models.otpCode.latest(account.accountId, purpose);
    if (previous && clock.now().getTime() - new Date(previous.createdAt).getTime() < config.otpResendCooldownSeconds * 1000) return;
    const code = generateOtp();
    await models.otpCode.insert({
      accountId: account.accountId, purpose, codeHmac: hashOtp(code, config.otpHmacSecret),
      expiresAt: new Date(clock.now().getTime() + config.otpTtlSeconds * 1000).toISOString(),
      createdAt: clock.now().toISOString()
    });
    await notifications.send(account.phoneNumber, purpose, code);
  }
  async function issueTokens(account) {
    const refresh = randomBytes(48).toString('base64url');
    const now = clock.now();
    await models.refreshToken.insert({
      accountId: account.accountId, tokenHash: sha(refresh),
      expiresAt: new Date(now.getTime() + config.patientRefreshTokenTtlDays * 86400000).toISOString(),
      createdAt: now.toISOString()
    });
    return {
      accessToken: tokens.signPatient(account.patientId),
      refreshToken: refresh,
      expiresIn: config.patientAccessTokenTtlSeconds,
      clinicId: account.clinicId
    };
  }
  return {
    async register(input, actor = {}) {
      requireOtpDelivery();
      const { patient: patientInput, password } = validatePortalRegistration(input, {
        now: clock.now(), maxAge: config.dobMaxAgeYears, timeZone: config.clinicTimezone
      });
      validatePassword(password);
      const phoneAccount = await models.patientPortalAccount.findByIdentifier(patientInput.phoneNumber);
      if (phoneAccount || (await models.patient.findDuplicates(patientInput)).length) {
        await audit('PATIENT_SELF_REGISTER', actor, null, 'DENIED');
        throw new AppError('ERR_REGISTRATION_NOT_POSSIBLE', 'Please visit the clinic desk to register.');
      }
      const passwordHash = await hashPassword(password, config.bcryptCost);
      let account;
      try {
        const createdPatient = await models.withTransaction(async (tx) => {
          const created = await patientService.register(patientInput, { role: 'PATIENT', sub: null, ip: actor.ip, requestId: actor.requestId }, {
            channel: 'PATIENT_PORTAL', tx, audit: false
          });
          if (created.existing) throw new AppError('ERR_REGISTRATION_NOT_POSSIBLE', 'Please visit the clinic desk to register.');
          account = await tx.patientPortalAccount.insert({
            patientId: created.patient.patientId, clinicId: created.patient.clinicId,
            phoneNumber: created.patient.phoneNumber, passwordHash, isVerified: false
          });
          await tx.accessAudit.insert({ userId: created.patient.patientId, role: 'PATIENT', action: 'PATIENT_SELF_REGISTER',
            resourceType: 'PATIENT', resourceId: created.patient.patientId, sourceIp: actor.ip ?? '127.0.0.1',
            outcome: 'SUCCESS', details: {}, correlationId: actor.requestId ?? null });
          return created.patient;
        });
        await sendOtp(account, 'PHONE_VERIFICATION');
        return { clinicId: createdPatient.clinicId, requiresPhoneVerification: true };
      } catch (error) {
        if (error.code === 'ERR_DUPLICATE_CANDIDATES' || error.code === 'ERR_REGISTRATION_NOT_POSSIBLE') {
          await audit('PATIENT_SELF_REGISTER', actor, null, 'DENIED');
          throw new AppError('ERR_REGISTRATION_NOT_POSSIBLE', 'Please visit the clinic desk to register.');
        }
        throw error;
      }
    },
    async login(input, actor = {}) {
      const { clinicIdOrPhone: identifier, password } = validateLogin(input);
      const account = await lookup(identifier);
      if (!account) {
        await comparePassword(password, dummyPasswordHash ?? '$2a$04$abcdefghijklmnopqrstuuJjs3ZlR2F2OCY30k6v3pZFL4q5J7JX6');
        await audit('PATIENT_LOGIN', actor, null, 'FAILURE');
        throw genericInvalid();
      }
      if (account.isLocked) { await audit('PATIENT_LOGIN', actor, account.patientId, 'DENIED'); throw new AppError('ERR_ACCOUNT_LOCKED', 'This account is locked.'); }
      if (!await comparePassword(password, account.passwordHash)) {
        const failedAttempts = (account.failedAttempts ?? 0) + 1;
        await models.patientPortalAccount.update(account.accountId, { failedAttempts, isLocked: failedAttempts >= 5 });
        await audit('PATIENT_LOGIN', actor, account.patientId, 'FAILURE');
        if (failedAttempts >= 5) throw new AppError('ERR_ACCOUNT_LOCKED', 'This account is locked.');
        throw genericInvalid();
      }
      if (!account.isVerified) throw new AppError('ERR_PHONE_NOT_VERIFIED', 'Verify your phone number before signing in.');
      await models.patientPortalAccount.update(account.accountId, { failedAttempts: 0, lastLoginAt: clock.now().toISOString() });
      await audit('PATIENT_LOGIN', actor, account.patientId);
      return issueTokens(account);
    },
    async requestOtp(input, actor = {}) {
      requireOtpDelivery();
      const { clinicIdOrPhone, purpose } = validateOtp(input);
      const account = await lookup(clinicIdOrPhone);
      if (account) await sendOtp(account, purpose);
      await audit('PATIENT_OTP_REQUEST', actor, account?.patientId ?? null, 'SUCCESS', { purpose });
      return { accepted: true };
    },
    async verifyOtp(input, actor = {}) {
      requireOtpDelivery();
      const { clinicIdOrPhone, purpose, code } = validateOtp(input);
      const account = await lookup(clinicIdOrPhone);
      const otp = account ? await models.otpCode.latest(account.accountId, purpose) : null;
      if (!otp || otp.consumedAt || new Date(otp.expiresAt) <= clock.now()) throw new AppError('ERR_OTP_INVALID', 'The code is invalid or expired.');
      if ((otp.attempts ?? 0) >= config.otpMaxAttempts) throw new AppError('ERR_OTP_TOO_MANY_ATTEMPTS', 'Too many code attempts.');
      if (!verifyOtp(code ?? '', otp.codeHmac, config.otpHmacSecret)) {
        await models.otpCode.update(otp.otpId, { attempts: otp.attempts + 1 });
        throw new AppError(otp.attempts + 1 >= config.otpMaxAttempts ? 'ERR_OTP_TOO_MANY_ATTEMPTS' : 'ERR_OTP_INVALID', 'The code is invalid or expired.');
      }
      await models.otpCode.update(otp.otpId, { consumedAt: clock.now().toISOString() });
      if (purpose === 'PHONE_VERIFICATION') {
        await models.patientPortalAccount.update(account.accountId, { isVerified: true });
        await audit('PATIENT_OTP_VERIFY', actor, account.patientId);
        return { verified: true };
      }
      await audit('PATIENT_OTP_VERIFY', actor, account.patientId);
      return { resetToken: tokens.signPatient(account.patientId, 'password-reset', 600) };
    },
    async resetPassword(input, actor = {}) {
      requireOtpDelivery();
      validatePassword(input.newPassword);
      const claims = tokens.verifyReset(input.resetToken);
      const account = await models.patientPortalAccount.findByPatientId(claims.sub);
      if (!account) throw genericInvalid();
      const passwordHash = await hashPassword(input.newPassword, config.bcryptCost);
      await models.withTransaction(async (tx) => {
        await tx.patientPortalAccount.update(account.accountId, { passwordHash, isLocked: false, failedAttempts: 0 });
        await tx.refreshToken.revokeAll(account.accountId, clock.now().toISOString());
      });
      await audit('PATIENT_PASSWORD_RESET', actor, claims.sub);
      return { changed: true };
    },
    async refresh(refreshToken) {
      const row = await models.refreshToken.find(sha(refreshToken ?? ''));
      if (!row) throw genericInvalid();
      if (row.revokedAt) { await models.refreshToken.revokeAll(row.accountId, clock.now().toISOString()); throw genericInvalid(); }
      if (new Date(row.expiresAt) <= clock.now()) throw genericInvalid();
      const account = await models.patientPortalAccount.findById(row.accountId);
      if (!account) throw genericInvalid();
      await models.refreshToken.revoke(row.tokenId, clock.now().toISOString());
      return issueTokens(account);
    },
    async logout(patientId, refreshToken, actor = {}) {
      const row = await models.refreshToken.find(sha(refreshToken ?? ''));
      if (row) {
        const account = await models.patientPortalAccount.findByPatientId(patientId);
        if (account?.accountId === row.accountId) await models.refreshToken.revoke(row.tokenId, clock.now().toISOString());
      }
      await audit('PATIENT_LOGOUT', actor, patientId);
      return { loggedOut: true };
    },
    async getMe(patientId, actor = {}) {
      const row = await models.patient.getById(patientId);
      if (!row) throw new AppError('ERR_NOT_FOUND', 'Patient not found.');
      await audit('PATIENT_VIEW', { ...actor, sub: patientId, role: 'PATIENT' }, patientId);
      const card = { clinicId: row.clinicId, fullName: `${row.firstName} ${row.lastName}`, dateOfBirth: row.dateOfBirth, barcode: { format: 'CODE_128', value: row.clinicId } };
      return presentPortalPatient(row, card);
    },
    async updateMe(patientId, input, actor = {}) {
      const fields = validatePortalProfile(input);
      const patient = await models.patient.getById(patientId);
      const account = await models.patientPortalAccount.findByPatientId(patientId);
      if (!patient || !account) throw new AppError('ERR_NOT_FOUND', 'Patient not found.');
      const previousValues = {}, newValues = {};
      for (const [key, value] of Object.entries(fields)) {
        if (key === 'currentPassword') continue;
        if (key === 'phoneNumber' && value !== patient.phoneNumber) {
          if (!fields.currentPassword || !await comparePassword(fields.currentPassword, account.passwordHash)) throw genericInvalid();
          requireOtpDelivery();
        }
        if (patient[key] !== value) { previousValues[key] = patient[key] ?? null; newValues[key] = value; }
      }
      if (!Object.keys(newValues).length) return { patient: presentPortalPatient(patient), requiresPhoneVerification: false };
      await models.withTransaction(async (tx) => {
        await tx.patient.update(patientId, { ...newValues, updatedAt: clock.now().toISOString() });
        if (newValues.phoneNumber) await tx.patientPortalAccount.update(account.accountId, { phoneNumber: newValues.phoneNumber, isVerified: false });
        await tx.patientAuditHistory.insert({ patientId, changedBy: patientId, changeType: 'PATIENT_SELF_UPDATE', previousValues, newValues, changedAt: clock.now().toISOString() });
        const eventId = randomUUID();
        await tx.outboxEvent.insert({ eventId, eventName: 'patient.updated', payload: {
          eventId, eventName: 'patient.updated', version: 1, occurredAt: clock.now().toISOString(),
          patientId, clinicId: patient.clinicId, changedFields: Object.keys(newValues)
        } });
      });
      await audit('PATIENT_SELF_UPDATE', actor, patientId);
      return { patient: presentPortalPatient({ ...patient, ...newValues }), requiresPhoneVerification: Boolean(newValues.phoneNumber) };
    }
  };
}
