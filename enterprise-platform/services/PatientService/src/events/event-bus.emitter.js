// WHAT: Publishes outbox messages through a replaceable in-process event bus.
// COVERS: outbox EventPublisher adapter, OPEN(OD-08)
// USES: Node EventEmitter
import { EventEmitter } from 'node:events';

export function createEventBus() {
  const emitter = new EventEmitter();
  return {
    emitter,
    async publish(event) { emitter.emit(event.eventName, event); }
  };
}
