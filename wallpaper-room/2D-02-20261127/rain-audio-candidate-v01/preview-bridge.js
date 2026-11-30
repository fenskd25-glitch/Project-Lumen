// Read-only mirror: keep the formal wallpaper as the automatic TTS audio owner.
// Its existing Audio element is still available for a labelled cached-TTS check.
window.heheSpeech.enqueue=()=>Promise.resolve({skipped:'independent-audio-preview-mirror'});
