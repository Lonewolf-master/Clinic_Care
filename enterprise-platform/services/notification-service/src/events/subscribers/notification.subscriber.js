import { createHash } from 'node:crypto';
import { encryptPhone } from '../../utils/crypto.js';
import { validateDomainEvent } from '../../domain/notification.rules.js';

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export async function consumeDomainEvent(repository, input, config) {
  const event = validateDomainEvent(input, config);
  const payloadHash = createHash('sha256').update(stableStringify(input)).digest('hex');
  const messages = event.messages.map((message) => {
    if (!message.recipientPhone) return message;
    const encryptedPhone = encryptPhone(message.recipientPhone, config.encryptionKey);
    const safeMessage = { ...message };
    delete safeMessage.recipientPhone;
    return { ...safeMessage, encryptedPhone };
  });
  return repository.persistEvent({ ...event, payloadHash, messages });
}
