import { gzipSync, gunzipSync } from 'node:zlib';

// The Session ID carries the login itself, so nothing is stored on this server or in a cloud drive.
export const PREFIX = 'ONYX~';

export function encodeSession(credsJson) {
  const creds = JSON.parse(credsJson);
  return PREFIX + gzipSync(JSON.stringify(creds), { level: 9 }).toString('base64url');
}

export function decodeSession(id) {
  const text = String(id).trim();
  if (!text.startsWith(PREFIX)) throw new Error(`Session ID must start with ${PREFIX}`);
  const json = gunzipSync(Buffer.from(text.slice(PREFIX.length), 'base64url'), { maxOutputLength: 1e6 }).toString();
  JSON.parse(json);
  return json;
}
