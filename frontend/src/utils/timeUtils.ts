/**
 * GoReflexa Time & Timezone Utilities
 * Enforces strict Asia/Kolkata (IST, UTC+05:30) timing for habit proof submissions.
 * Proof submission window is strictly 6:00 PM to 11:59:59 PM IST.
 */

export const PROOF_WINDOW_OPEN_HOUR = 18; // 6:00 PM IST
export const PROOF_WINDOW_CLOSE_HOUR = 24; // 12:00 AM Midnight IST

export const PROOF_SUBMISSION_MESSAGE_CLOSED =
  'Proof submission opens at 6:00 PM. Come back then to complete your habit!';

export interface ISTTimeInfo {
  hour: number;
  minute: number;
  second: number;
  isProofWindowOpen: boolean;
  dateStr: string;
  formattedTime: string;
  message: string;
}

/**
 * Returns the current time and proof window status in Asia/Kolkata timezone.
 * Safe to run on client, SSR, and Android native environments.
 */
export function getISTTimeInfo(customDate?: Date): ISTTimeInfo {
  const now = customDate || new Date();

  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hour12: false,
    });

    const parts = formatter.formatToParts(now);
    const getPart = (type: string) => parts.find((p) => p.type === type)?.value || '00';

    const year = getPart('year');
    const month = getPart('month');
    const day = getPart('day');
    const hour = parseInt(getPart('hour'), 10) % 24;
    const minute = parseInt(getPart('minute'), 10);
    const second = parseInt(getPart('second'), 10);

    // Strictly from 6:00 PM (18:00) until 11:59:59 PM (23:59) IST
    const isProofWindowOpen = hour >= PROOF_WINDOW_OPEN_HOUR && hour < PROOF_WINDOW_CLOSE_HOUR;

    return {
      hour,
      minute,
      second,
      isProofWindowOpen,
      dateStr: `${year}-${month}-${day}`,
      formattedTime: `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')} IST`,
      message: isProofWindowOpen
        ? 'Proof submission window is open.'
        : PROOF_SUBMISSION_MESSAGE_CLOSED,
    };
  } catch (err) {
    // Fallback: calculate IST offset (+5.5 hours from UTC)
    const utc = now.getTime() + now.getTimezoneOffset() * 60000;
    const istDate = new Date(utc + 5.5 * 3600000);
    const hour = istDate.getHours();
    const minute = istDate.getMinutes();
    const isProofWindowOpen = hour >= PROOF_WINDOW_OPEN_HOUR && hour < PROOF_WINDOW_CLOSE_HOUR;

    return {
      hour,
      minute,
      second: istDate.getSeconds(),
      isProofWindowOpen,
      dateStr: istDate.toISOString().split('T')[0],
      formattedTime: `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')} IST`,
      message: isProofWindowOpen
        ? 'Proof submission window is open.'
        : PROOF_SUBMISSION_MESSAGE_CLOSED,
    };
  }
}

/**
 * Helper to check if proof submission is allowed right now in Asia/Kolkata timezone.
 * If blocked and a callback is provided, calls the callback with the friendly message.
 */
export function checkProofSubmissionAllowed(onBlocked?: (msg: string) => void): boolean {
  const ist = getISTTimeInfo();
  if (!ist.isProofWindowOpen) {
    if (onBlocked) {
      onBlocked(PROOF_SUBMISSION_MESSAGE_CLOSED);
    }
    return false;
  }
  return true;
}
