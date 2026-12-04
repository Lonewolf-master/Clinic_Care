// WHAT: Checks least-privilege patient projections and bilingual message parity.
// COVERS: presenter privacy and i18n requirements
// USES: presenters and translation dictionaries
import { describe, expect, it } from 'vitest';
import { presentPatient, presentPortalPatient } from '../../src/presenters/patient.presenter.js';
import { messages, chooseLanguage, translate } from '../../src/i18n/translate.js';
import { makeStoredPatient } from '../helpers/factories.js';

describe('projections and translations', () => {
  it('does not disclose private columns to limited roles', () => {
    const view = presentPatient(makeStoredPatient({ address: 'Secret street' }), 'CASHIER');
    expect(view).not.toHaveProperty('address');
    expect(view).not.toHaveProperty('phoneNumber');
    expect(view).toHaveProperty('isActive', true);
  });
  it('does not expose internal identity columns to portal users', () => {
    const view = presentPortalPatient(makeStoredPatient());
    expect(view).not.toHaveProperty('patientId');
    expect(view).not.toHaveProperty('registeredBy');
  });
  it('uses the same keys for English and French and chooses locale', () => {
    expect(Object.keys(messages.en).sort()).toEqual(Object.keys(messages.fr).sort());
    expect(chooseLanguage({ acceptLanguage: 'fr-CM,fr;q=0.9,en;q=0.8' })).toBe('fr');
    expect(translate('fr', 'field.firstName')).toBe('Prénom');
  });
});
