/**
 * speech.js – Speech service module for DealScribe
 *
 * Uses Web Speech API (hi-IN) by default.
 * Designed to be swapped for BHASHINI or another Indian-language speech API
 * by replacing the SpeechService adapter below.
 */
const Speech = (() => {
  // ---- Internal state ----
  let recognition = null;
  let isRecording = false;
  let fullTranscript = '';
  let onTranscriptUpdate = null; // callback(text)
  let onRecordingEnd = null;     // callback(finalText)

  const SAMPLE_TEXTS = [
    'Sharma ji ke ghar painting karni hai. Total 8000 tay hua hai. 2000 advance mila hai. Kaam Monday se shuru hoga.',
    'Verma sahab ka bijli ka kaam, dhai hazaar mein tay hua, 500 advance mila, kal se shuru.',
    'Gupta ji ki almari banani hai, 12000 total, nahi 15000 total, 5000 advance, agle Somvar se.'
  ];

  // ---- SpeechService Adapter (swap this for BHASHINI) ----
  const SpeechService = {
    isSupported() {
      return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    },

    create({ onResult, onEnd, onError }) {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) return null;
      const rec = new SR();
      rec.lang = 'hi-IN';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      let interim = '';

      rec.onresult = (event) => {
        interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) {
            fullTranscript += result[0].transcript + ' ';
          } else {
            interim += result[0].transcript;
          }
        }
        onResult(fullTranscript + interim);
      };

      rec.onend = () => onEnd(fullTranscript);
      rec.onerror = (e) => onError(e.error);
      return rec;
    }
  };

  // ---- Public API ----
  function start(callbacks) {
    onTranscriptUpdate = callbacks.onUpdate;
    onRecordingEnd = callbacks.onEnd;
    fullTranscript = '';

    if (!SpeechService.isSupported()) {
      callbacks.onError('not-supported');
      return false;
    }

    recognition = SpeechService.create({
      onResult: (text) => {
        if (onTranscriptUpdate) onTranscriptUpdate(text);
      },
      onEnd: (text) => {
        isRecording = false;
        if (onRecordingEnd) onRecordingEnd(text);
      },
      onError: (err) => {
        isRecording = false;
        callbacks.onError(err);
      }
    });

    if (!recognition) return false;

    try {
      recognition.start();
      isRecording = true;
      return true;
    } catch (e) {
      console.error('Speech start error:', e);
      return false;
    }
  }

  function stop() {
    if (recognition && isRecording) {
      recognition.stop();
      isRecording = false;
    }
  }

  function toggle() {
    if (isRecording) {
      stop();
      updateUI(false);
    } else {
      const micIcon = document.getElementById('mic-icon');
      const micLabel = document.getElementById('mic-label');
      const statusText = document.getElementById('status-text');
      const liveBox = document.getElementById('live-transcript-box');
      const liveTrans = document.getElementById('live-transcript');
      const micBtn = document.getElementById('btn-mic');

      const ok = start({
        onUpdate: (text) => {
          liveBox.style.display = 'block';
          liveTrans.textContent = text;
          document.getElementById('fallback-text').value = text;
        },
        onEnd: (text) => {
          updateUI(false);
          document.getElementById('fallback-text').value = text || document.getElementById('fallback-text').value;
          if (statusText) statusText.textContent = 'Recording band hua. Review karo.';
        },
        onError: (err) => {
          updateUI(false);
          let msg = 'Mic kaam nahi kiya. Text box mein type karo.';
          if (err === 'not-supported') msg = 'Browser mic support nahi karta. Text box use karo.';
          if (err === 'not-allowed') msg = 'Mic permission chahiye. Settings mein allow karo.';
          if (statusText) statusText.textContent = msg;
          App.showToast('⚠️ ' + msg);
        }
      });

      if (ok) {
        updateUI(true);
        if (statusText) statusText.textContent = '🔴 Recording ho rahi hai... bolo!';
      }
    }
  }

  function updateUI(recording) {
    const micIcon = document.getElementById('mic-icon');
    const micLabel = document.getElementById('mic-label');
    const micBtn = document.getElementById('btn-mic');
    if (!micBtn) return;
    if (recording) {
      micIcon.textContent = '⏹️';
      micLabel.textContent = 'Ruko, band karo';
      micBtn.classList.add('recording');
      isRecording = true;
    } else {
      micIcon.textContent = '🎙️';
      micLabel.textContent = 'Mic shuru karo';
      micBtn.classList.remove('recording');
      isRecording = false;
    }
  }

  function loadSample(idx) {
    const text = SAMPLE_TEXTS[idx] || '';
    document.getElementById('fallback-text').value = text;
    document.getElementById('live-transcript-box').style.display = 'block';
    document.getElementById('live-transcript').textContent = text;
    if (document.getElementById('status-text')) {
      document.getElementById('status-text').textContent = '✅ Sample text load hua – "Aage badhein" dabao';
    }
  }

  // ---- TTS (Text-to-Speech) ----
  function speak(text, lang = 'hi-IN') {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    utter.rate = 0.9;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
  }

  function stopSpeaking() {
    if (window.speechSynthesis) window.speechSynthesis.cancel();
  }

  return { toggle, start, stop, loadSample, speak, stopSpeaking, isSupported: () => SpeechService.isSupported() };
})();
