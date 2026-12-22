// Scope the Bridge's multi-institution response to this app's Fidelity feed.
import { isFidelityOrg } from './simplefin-map.js';

export function filterSimplefinErrors(errors) {
  const messages = Array.isArray(errors) ? errors : typeof errors === 'string' ? [errors] : [];
  return messages.flatMap((message) => String(message).split(/;\s*/)).map((message) => message.trim()).filter((message) => {
    if (!message) return false;
    // Only discard a recognized institution-specific warning. Unknown messages
    // and global failures must remain visible even without "Fidelity" in them.
    const connection = /^Connection to (.+?) may need attention\.\s*Auth required\.?$/i.exec(message);
    return !connection || isFidelityOrg({ name: connection[1] });
  });
}

export function simplefinLastError(errors) {
  // Never expose a provider response verbatim. Keep only known, fixed text.
  const messages = filterSimplefinErrors(errors).map(message => {
    if (/^SimpleFin returned HTTP [1-5]\d{2}$/.test(message) ||
        ['SimpleFin request timed out', 'SimpleFin fetch failed',
          'Requested date range exceeds limit of 90 days and was capped'].includes(message)) return message;
    if (/^Connection to .*Fidelity.* may need attention\.\s*Auth required\.?$/i.test(message))
      return 'Connection to Fidelity Investments may need attention. Auth required';
    return 'SimpleFin reported a warning. Check the connection before importing.';
  });
  return [...new Set(messages)].join('; ') || null;
}

export function fidelityOnlyPayload(payload) {
  return {
    accounts: (Array.isArray(payload?.accounts) ? payload.accounts : []).filter((account) => isFidelityOrg(account?.org)),
    errors: filterSimplefinErrors(payload?.errors),
  };
}
