import assert from 'node:assert/strict';
import {
  AUTO_SEND_SILENCE_MS,
  OOPS_INTERIM_GRACE_MS,
  isStandaloneOopsCommand,
  mergeTranscriptChunks,
  extractNewlyAppendedSpeech,
  canAutoSendTranscript,
  createInitialVoiceSession,
  cancelPendingVoiceSend,
  completeVoiceMessageSend,
} from './voiceOnlyMode';

function runVoiceOnlyTests() {
  // 1. Exact 3-second silence timeout (no 13s/15s delay)
  assert.equal(AUTO_SEND_SILENCE_MS, 3000, 'Silence auto-send deadline must be exact 3 seconds');
  assert.equal(OOPS_INTERIM_GRACE_MS, 450);

  // 2. Standalone "Oops" detection vs longer sentences
  assert.equal(isStandaloneOopsCommand('Oops'), true);
  assert.equal(isStandaloneOopsCommand('  oops. '), true);
  assert.equal(isStandaloneOopsCommand('Oops!'), true);
  assert.equal(isStandaloneOopsCommand('Oops,'), true);
  assert.equal(
    isStandaloneOopsCommand('Oops I forgot my keys at home'),
    false,
    'Longer intended sentence starting with Oops must NOT cancel'
  );
  assert.equal(
    isStandaloneOopsCommand('Sorry, oops that was my mistake'),
    false,
    'Longer intended sentence containing oops must NOT cancel'
  );

  // 3. Delta extraction when continuous speech recognizer appends after pause
  assert.equal(
    extractNewlyAppendedSpeech('Hi how are you', 'Hi how are you oops'),
    'oops'
  );
  assert.equal(extractNewlyAppendedSpeech('Hi how are you', 'oops'), 'oops');

  // 4. Acceptance Test 1, 5 & 6: Swipe once -> send 5 consecutive messages -> stays persistent
  let session = createInitialVoiceSession(true);
  assert.equal(session.voiceModeEnabled, true);
  assert.equal(session.isListening, true);

  for (let i = 1; i <= 5; i += 1) {
    const text = `Consecutive voice message ${i}`;
    session = {
      ...session,
      transcript: text,
      pendingSend: true,
      undoAvailable: true,
    };
    assert.equal(
      canAutoSendTranscript({
        isVoiceModeActive: session.voiceModeEnabled,
        isSending: session.isSending,
        transcript: session.transcript,
        generationMatches: true,
        lastSentSignature: session.lastSentSignature,
        nowMs: 1000 * i * 5,
      }),
      true
    );
    session = completeVoiceMessageSend(session, text, 1000 * i * 5);
    assert.equal(session.voiceModeEnabled, true, `Message ${i}: Voice Mode must stay ON`);
    assert.equal(session.isListening, true, `Message ${i}: Mic must auto-restart listening`);
    assert.equal(session.transcript, '', 'Sent transcript must clear');
    assert.equal(session.pendingSend, false, 'pendingSend must reset after send');
    assert.equal(session.undoAvailable, false, 'Undo control must be removed after send');
  }

  // 5. Acceptance Test 2 & 3: Oops / Undo cancels during 3-second pre-send countdown cleanly
  let pendingState = createInitialVoiceSession(true);
  pendingState = {
    ...pendingState,
    transcript: 'Hi, how are you?',
    pendingSend: true,
    undoAvailable: true,
  };
  const prevGen = pendingState.generation;
  const cancelRes = cancelPendingVoiceSend(pendingState);
  assert.equal(cancelRes.cancelledPending, true);
  assert.equal(cancelRes.next.transcript, '', 'Cancelled transcript must be cleared');
  assert.equal(cancelRes.next.pendingSend, false);
  assert.equal(cancelRes.next.undoAvailable, false);
  assert.equal(cancelRes.next.voiceModeEnabled, true, 'Voice Mode stays active after Oops/Undo');
  assert.equal(cancelRes.next.isListening, true, 'Microphone restarts listening after Oops/Undo');
  assert.ok(cancelRes.next.generation > prevGen, 'Generation bump invalidates stale timer');

  // Stale timer callback carrying old generation must NEVER send cancelled transcript
  assert.equal(
    canAutoSendTranscript({
      isVoiceModeActive: cancelRes.next.voiceModeEnabled,
      isSending: cancelRes.next.isSending,
      transcript: 'Hi, how are you?',
      generationMatches: prevGen === cancelRes.next.generation,
    }),
    false,
    'Stale cancelled timer must never send cancelled transcript'
  );

  // 6. Acceptance Test 7: Say Oops AFTER message already sent -> do not cancel sent message
  const afterSendState = completeVoiceMessageSend(createInitialVoiceSession(true), 'Already sent');
  const postSendOopsRes = cancelPendingVoiceSend(afterSendState);
  assert.equal(
    postSendOopsRes.cancelledPending,
    false,
    'Oops after submission must NOT cancel or recall already-sent message'
  );
  assert.equal(postSendOopsRes.next.voiceModeEnabled, true);
  assert.equal(postSendOopsRes.next.isListening, true);

  // 7. Acceptance Test 8: Duplicate send & standalone Oops prevention
  assert.equal(
    canAutoSendTranscript({
      isVoiceModeActive: true,
      isSending: true,
      transcript: 'I am on my way',
      nowMs: 1000,
    }),
    false
  );
  assert.equal(
    canAutoSendTranscript({
      isVoiceModeActive: true,
      isSending: false,
      transcript: 'I am on my way',
      lastSentSignature: { text: 'I am on my way', timestampMs: 1000 },
      nowMs: 1500,
    }),
    false
  );
  assert.equal(
    canAutoSendTranscript({
      isVoiceModeActive: true,
      isSending: false,
      transcript: 'Oops',
      nowMs: 2000,
    }),
    false
  );

  // 8. Transcript merging preserves multi-clause sentences cleanly
  assert.equal(
    mergeTranscriptChunks('I am heading to the office now', 'and will be home by evening.'),
    'I am heading to the office now and will be home by evening.'
  );

  console.log('ALL PERSISTENT VOICE MODE & 3S AUTO-SEND + OOPS/UNDO TESTS PASSED');
}

runVoiceOnlyTests();
