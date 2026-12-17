// Receives position data on stdin. Only the public key belongs in the repo.
const fs = require('node:fs');
const crypto = require('node:crypto');
const key = crypto.randomBytes(32);
const nonce = crypto.randomBytes(12);
const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
const ciphertext = Buffer.concat([cipher.update(fs.readFileSync(0)), cipher.final(), cipher.getAuthTag()]);
const wrapped = crypto.publicEncrypt({
  key: fs.readFileSync(__dirname + '/positions.pub'),
  oaepHash: 'sha256', padding: crypto.constants.RSA_PKCS1_OAEP_PADDING
}, key);
process.stdout.write(JSON.stringify([wrapped,nonce,ciphertext].map(b=>b.toString('base64'))));
