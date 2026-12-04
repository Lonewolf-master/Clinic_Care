// WHAT: Hashes and compares patient passwords with bcryptjs.
// COVERS: patient portal credential storage
// USES: bcryptjs
import bcrypt from 'bcryptjs';

export const hashPassword = (password, cost) => bcrypt.hash(password, cost);
export const comparePassword = (password, hash) => bcrypt.compare(password, hash);
