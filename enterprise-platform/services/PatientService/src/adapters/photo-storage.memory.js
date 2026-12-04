// WHAT: Stores photos in memory for tests and local use.
// COVERS: photo storage port
// USES: Node Buffer
export function createMemoryPhotoStorage() {
  const photos = new Map();
  return {
    async save(patientId, bytes) { photos.set(patientId, Buffer.from(bytes)); },
    async get(patientId) { return photos.has(patientId) ? Buffer.from(photos.get(patientId)) : null; },
    photos
  };
}
