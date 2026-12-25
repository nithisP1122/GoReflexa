import assert from 'node:assert/strict';
import {
  AUTO_SEND_SILENCE_MS,
  UNDO_WINDOW_MS,
  isStandaloneOopsCommand,
  mergeTranscriptChunks,
  canAutoSendTranscript,
  isUndoWindowActive,
  ActiveUndoEntry,
} from './voiceOnlyMode';

function runVoiceOnlyTests() {
  // 1. Standalone "Oops" detection rules
  assert.equal(isStandaloneOopsCommand('Oops'), true);
  assert.equal(isStandaloneOopsCommand('  oops. '), true);
  assert.equal(isStandaloneOopsCommand('Oops!'), true);
  assert.equal(isStandaloneOopsCommand('Oops,'), true);
  assert.equal(
    isStandaloneOopsCommand('Oops I forgot my keys at home'),
    false,
    'Sentence containing oops must NOT cancel sent message'
  );
  assert.equal(
    isStandaloneOopsCommand('Sorry, oops that was my mistake'),
    false,
    'Multi-word sentence with oops must NOT cancel sent message'
  );

  // 2. Transcript merging preserves multi-clause sentences cleanly
  assert.equal(
    mergeTranscriptChunks('I am heading to the office now', 'and will be home by evening.'),
    'I am heading to the office now and will be home by evening.'
  );
  assert.equal(mergeTranscriptChunks('', 'Hello there'), 'Hello there');
  assert.equal(mergeTranscriptChunks('Hello there', ''), 'Hello there');

  // 3. Auto-send silence duration & duplicate send prevention
  assert.equal(AUTO_SEND_SILENCE_MS, 3000);
  assert.equal(
    canAutoSendTranscript({
      isVoiceModeActive: true,
      isSending: false,
      transcript: 'I am on my way',
      lastSentSignature: null,
      nowMs: 1000,
    }),
    true
  );
  assert.equal(
    canAutoSendTranscript({
      isVoiceModeActive: true,
      isSending: true,
      transcript: 'I am on my way',
      nowMs: 1000,
    }),
    false,
    'Concurrent send must be blocked'
  );
  assert.equal(
    canAutoSendTranscript({
      isVoiceModeActive: true,
      isSending: false,
      transcript: 'I am on my way',
      lastSentSignature: { text: 'I am on my way', timestampMs: 1000 },
      nowMs: 1500,
    }),
    false,
    'Duplicate trigger within debounce window must be blocked'
  );
  assert.equal(
    canAutoSendTranscript({
      isVoiceModeActive: true,
      isSending: false,
      transcript: 'Oops',
      nowMs: 2000,
    }),
    false,
    'Standalone Oops must never be auto-sent as a normal text message'
  );

  // 4. Undo expiration window & single-most-recent recall
  const entry: ActiveUndoEntry = {
    clientMessageId: 'cli_123',
    serverMessageId: 'srv_456',
    text: 'Heading home now',
    sentAtMs: 10_000,
    expiresAtMs: 10_000 + UNDO_WINDOW_MS,
  };
  assert.equal(isUndoWindowActive(entry, 15_000), true);
  assert.equal(isUndoWindowActive(entry, 10_000 + UNDO_WINDOW_MS + 1), false);
  assert.equal(isUndoWindowActive(null, 15_000), false);

  console.log('ALL VOICE ONLY MODE UNIT TESTS PASSED');
}

runVoiceOnlyTests();
