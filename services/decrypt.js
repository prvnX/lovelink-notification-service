import crypto from 'crypto';

function decryptMessage(encryptedBase64) {
  const decryptKey= process.env.DECRYPT_KEY;
  const initialVector = process.env.INITIAL_VECTOR;
  try {
    const key = Buffer.from(decryptKey, 'utf8'); // 32-byte key
    const iv = Buffer.from(initialVector, 'utf8'); // 16-byte IV
    const decipher = crypto.createDecipheriv('aes-256-ctr', key, iv);
    
    let decrypted = decipher.update(encryptedBase64, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (error) {
    console.error('Decryption error:', error);
    throw error;
  }
}
export { decryptMessage };