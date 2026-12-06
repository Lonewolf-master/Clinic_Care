// WHAT: Contains parameterized SQL for patient identity and search.
// COVERS: patient persistence and search
// USES: database query port
import { normalizeNameText } from '../domain/normalize.js';
const columns = `patient_id AS "patientId", clinic_id AS "clinicId", first_name AS "firstName",
 last_name AS "lastName", date_of_birth::text AS "dateOfBirth", sex, phone_number AS "phoneNumber",
 alternate_phone AS "alternatePhone", address, village_neighbourhood AS "villageNeighbourhood",
 next_of_kin_name AS "nextOfKinName", next_of_kin_phone AS "nextOfKinPhone",
 emergency_contact_name AS "emergencyContactName", emergency_contact_phone AS "emergencyContactPhone",
 email, national_id_number AS "nationalIdNumber", insurance_number AS "insuranceNumber",
 blood_group AS "bloodGroup", photo_url AS "photoUrl", preferred_language AS "preferredLanguage",
 registration_channel AS "registrationChannel", status, deactivation_reason AS "deactivationReason",
 registered_by AS "registeredBy", registered_at AS "registeredAt", updated_at AS "updatedAt",
 clinic_id_assigned_at AS "clinicIdAssignedAt"`;
const fields = {
  patientId: 'patient_id', clinicId: 'clinic_id', firstName: 'first_name', lastName: 'last_name',
  dateOfBirth: 'date_of_birth', sex: 'sex', phoneNumber: 'phone_number', alternatePhone: 'alternate_phone',
  address: 'address', villageNeighbourhood: 'village_neighbourhood', nextOfKinName: 'next_of_kin_name',
  nextOfKinPhone: 'next_of_kin_phone', emergencyContactName: 'emergency_contact_name',
  emergencyContactPhone: 'emergency_contact_phone', email: 'email', nationalIdNumber: 'national_id_number',
  insuranceNumber: 'insurance_number', bloodGroup: 'blood_group', photoUrl: 'photo_url',
  preferredLanguage: 'preferred_language', registrationChannel: 'registration_channel', status: 'status',
  deactivationReason: 'deactivation_reason', registeredBy: 'registered_by', registeredAt: 'registered_at',
  updatedAt: 'updated_at', clinicIdAssignedAt: 'clinic_id_assigned_at',
  provisionalPatientId: 'provisional_patient_id', nameNormalized: 'name_normalized'
};
const toDatabase = (key, value, row) => key === 'nameNormalized' ? normalizeNameText(row.firstName, row.lastName) : value;
export function createPatientModel(db) {
  return {
    async insert(row) {
      const entries = Object.entries({ ...row, nameNormalized: `${row.firstName} ${row.lastName}` }).filter(([key]) => fields[key]);
      const names = entries.map(([key]) => fields[key]);
      const values = entries.map(([, value]) => value);
      const placeholders = values.map((_, index) => `$${index + 1}`);
      const result = await db.query(`INSERT INTO patient_svc.patients (${names.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING ${columns}`, values.map((v, i) => toDatabase(entries[i][0], v, row)));
      return result.rows[0];
    },
    async getById(id) { return (await db.query(`SELECT ${columns} FROM patient_svc.patients WHERE patient_id = $1`, [id])).rows[0] ?? null; },
    async getByClinicId(id) { return (await db.query(`SELECT ${columns} FROM patient_svc.patients WHERE clinic_id = $1`, [id])).rows[0] ?? null; },
    async findAll() { return (await db.query(`SELECT ${columns} FROM patient_svc.patients`)).rows; },
    async findDuplicates(row) {
      return (await db.query(`SELECT ${columns} FROM patient_svc.patients
        WHERE (name_normalized = lower($1) AND date_of_birth = $2) OR phone_number = $3`,
      [normalizeNameText(row.firstName, row.lastName), row.dateOfBirth, row.phoneNumber])).rows;
    },
    async search(criteria) {
      const conditions = [], values = [];
      const add = (column, value, operator = '=') => { values.push(value); conditions.push(`${column} ${operator} $${values.length}`); };
      if (criteria.patientId) add('patient_id', criteria.patientId);
      if (criteria.clinicId) add('clinic_id', criteria.clinicId);
      if (criteria.phone) add('phone_number', criteria.phone);
      if (criteria.dob) add('date_of_birth', criteria.dob);
      if (criteria.name) add('name_normalized', `%${criteria.name.replace(/[\\%_]/g, '\\$&')}%`, 'LIKE');
      values.push(criteria.pageSize); values.push((criteria.page - 1) * criteria.pageSize);
      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = await db.query(`SELECT ${columns} FROM patient_svc.patients ${where}
        ORDER BY last_name, first_name, clinic_id LIMIT $${values.length - 1} OFFSET $${values.length}`, values);
      const count = await db.query(`SELECT count(*)::int AS total FROM patient_svc.patients ${where}`, values.slice(0, -2));
      return { rows: rows.rows, total: count.rows[0].total };
    },
    async update(id, values) {
      const updateValues = values.firstName && values.lastName
        ? { ...values, nameNormalized: normalizeNameText(values.firstName, values.lastName) }
        : values;
      const entries = Object.entries(updateValues).filter(([key]) => fields[key] && key !== 'patientId' && key !== 'clinicId');
      if (!entries.length) return this.getById(id);
      const setters = entries.map(([key], index) => `${fields[key]} = $${index + 1}`);
      const vals = entries.map(([, value]) => value);
      vals.push(id);
      const result = await db.query(`UPDATE patient_svc.patients SET ${setters.join(', ')} WHERE patient_id = $${vals.length} RETURNING ${columns}`, vals);
      return result.rows[0] ?? null;
    },
    async setPhoto(id, photoUrl) { return this.update(id, { photoUrl }); }
  };
}
