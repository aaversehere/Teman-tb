import { randomBytes } from 'node:crypto';
import { hashPassword } from './security.js';
const [name, email, clinic] = process.argv.slice(2);
const clinicId = Number(clinic);
if (!name || !/^\S+@\S+\.\S+$/.test(email) || !Number.isSafeInteger(clinicId) || clinicId < 1) {
  console.error('Gunakan npm run staff -- "Nama Petugas" email ID_PUSKESMAS');
  process.exitCode = 1;
} else {
  const password = randomBytes(15).toString('base64url');
  console.log('Kata sandi (sampaikan secara pribadi):', password);
  console.log('Konfigurasi STAFF_ACCOUNTS (gabungkan dengan daftar petugas yang ada):');
  console.log(JSON.stringify([{ name, email, clinicId, hash: hashPassword(password) }]));
}
