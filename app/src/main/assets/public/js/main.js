/* ============================================================================
 * TITIK MASUK UTAMA — ABRIZAM RACING
 * ============================================================================
 * Menginisialisasi kontrol sentuh, UI popup, mesin 3D Three.js, serta jembatan
 * tombol Back Android ke wrapper WebView/Capacitor.
 * ========================================================================== */

(function () {
  function boot() {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) return;

    window.AbrizamUI.init();

    window.AbrizamControls.init({
      onCameraCycle: () => {
        const m = window.AbrizamEngine.getMode();
        if (m === 'racing' || m === 'countdown') {
          const next = window.AbrizamCamera.cycleMode();
          window.AbrizamUI.refreshCameraChip();
          window.AbrizamUI.showToast(`Kamera: ${window.AbrizamCamera.MODE_LABELS[next]}`);
        }
      },
      onPauseToggle: () => {
        window.AbrizamUI.togglePause();
      },
    });

    window.AbrizamEngine.init(canvas, {
      onRaceUpdate: window.AbrizamUI.onRaceUpdate,
      onRaceFinish: window.AbrizamUI.onRaceFinish,
      onReplayUpdate: window.AbrizamUI.onReplayUpdate,
      onToast: window.AbrizamUI.showToast,
      onCountdown: window.AbrizamUI.onCountdown,
      onPauseChange: () => {},
    });

    // Jembatan untuk tombol Back & sensor Giroskop perangkat Android (dari MainActivity.kt)
    window.AbrizamApp = {
      onBackPressed: () => window.AbrizamUI.handleBackPressed(),
      onNativeTilt: (val) => window.AbrizamControls.setNativeTilt(val),
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
