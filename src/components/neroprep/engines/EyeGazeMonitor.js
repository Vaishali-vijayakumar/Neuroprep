/**
 * EyeGazeMonitor.js — Real-Time 2D Iris & Head-Pose Off-Screen Gaze Proctoring
 *
 * Uses MediaPipe FaceMesh refined iris landmarks (468 left, 473 right) +
 * eye corner/lid anchors + head pose to detect when a candidate looks away
 * from the screen (LEFT, RIGHT, UP, or DOWN), even when keeping their head still.
 *
 * Features:
 *  1. Personal Center Auto-Calibration (adapts to webcam angle in first ~15 frames)
 *  2. 2D Normalized Iris Vector (gazeX, gazeY) averaged across both eyes
 *  3. Blink-Safe Filtering (ignores iris jitter when eye aspect ratio is closed)
 *  4. Temporal Hysteresis (ignores brief <1.5s glances; flags >=1.5s off-screen;
 *     logs formal violation at >=4.0s with 8s cooldown)
 *  5. Rapid Horizontal Scan Detection (catches reading hidden notes/second monitor)
 */

export class EyeGazeMonitor {
  constructor({
    warnAfterSeconds = 2.5,
    violationAfterSeconds = 5.0,
    violationCooldownMs = 8000,
  } = {}) {
    this.warnAfterSeconds = warnAfterSeconds;
    this.violationAfterSeconds = violationAfterSeconds;
    this.violationCooldownMs = violationCooldownMs;

    // Auto-calibration for camera angle (laptop webcam above/below eye level)
    this._calSamplesX = [];
    this._calSamplesY = [];
    this.baseX = 0.50;
    this.baseY = 0.48;
    this.isCalibrated = false;

    // Smoothed 2D iris position
    this._smoothX = 0.50;
    this._smoothY = 0.48;

    // Off-screen timer & violation tracking
    this._awayStartMs = 0;
    this._lastViolationMs = 0;
    this.gazeViolations = 0;
    this.incidentLogs = [];

    // Horizontal saccade / reading scan window
    this._xHistory = [];
    // Rolling 30s repeated off-screen glance tracker (catches quick phone checks)
    this._glanceEvents = [];
    this._wasOffCenter = false;
    this._lastGlanceStartMs = 0;
  }

  /**
   * Process one MediaPipe FaceMesh landmark frame (478 landmarks).
   * @param {Array} lm - MediaPipe multiFaceLandmarks[0]
   * @param {string} headPose - 'forward' | 'left' | 'right' | 'up' | 'down'
   * @param {boolean} eyeOpen - true if eyes are open (not mid-blink)
   */
  process(lm, headPose = 'forward', eyeOpen = true) {
    const now = Date.now();

    if (!lm || lm.length < 474) {
      return this._currentState(headPose !== 'forward' ? headPose : 'center', headPose !== 'forward', now);
    }

    // Only measure iris when eyes are open (blinking pulls upper lid over iris)
    let irisX = this._smoothX;
    let irisY = this._smoothY;
    let hasIris = false;

    if (eyeOpen && lm[468] && lm[473] && lm[33] && lm[133] && lm[362] && lm[263]) {
      // Horizontal iris ratio within each eye [0 = outer/left, 1 = inner/right]
      const lMinX = Math.min(lm[33].x, lm[133].x);
      const lMaxX = Math.max(lm[33].x, lm[133].x);
      const lRatioX = (lm[468].x - lMinX) / (lMaxX - lMinX + 1e-6);

      const rMinX = Math.min(lm[362].x, lm[263].x);
      const rMaxX = Math.max(lm[362].x, lm[263].x);
      const rRatioX = (lm[473].x - rMinX) / (rMaxX - rMinX + 1e-6);

      // Vertical iris ratio [0 = top lid, 1 = bottom lid]
      const lRatioY = (lm[468].y - lm[159].y) / (lm[145].y - lm[159].y + 1e-6);
      const rRatioY = (lm[473].y - lm[386].y) / (lm[374].y - lm[386].y + 1e-6);

      irisX = (lRatioX + rRatioX) / 2;
      irisY = (lRatioY + rRatioY) / 2;
      hasIris = true;

      // EMA smoothing to remove single-frame landmark jitter
      this._smoothX = this._smoothX * 0.65 + irisX * 0.35;
      this._smoothY = this._smoothY * 0.65 + irisY * 0.35;

      // Auto-calibrate center gaze during initial forward-facing frames
      if (!this.isCalibrated && headPose === 'forward') {
        if (irisX > 0.28 && irisX < 0.72 && irisY > 0.25 && irisY < 0.75) {
          this._calSamplesX.push(irisX);
          this._calSamplesY.push(irisY);
          if (this._calSamplesX.length >= 10) {
            this.baseX = this._calSamplesX.reduce((a, b) => a + b, 0) / this._calSamplesX.length;
            this.baseY = this._calSamplesY.reduce((a, b) => a + b, 0) / this._calSamplesY.length;
            this.isCalibrated = true;
          }
        }
      }
    }

    // Track horizontal saccade variance for screen-reading / second-monitor scan detection
    if (hasIris) {
      this._xHistory.push({ t: now, x: this._smoothX });
      this._xHistory = this._xHistory.filter((p) => now - p.t < 4000);
    }

    const dx = this._smoothX - this.baseX;
    const dy = this._smoothY - this.baseY;

    // Determine gaze direction fusing head pose + 2D iris offset
    // Sensitive calibrated thresholds catch phone glances held below/beside laptop
    let gazeDirection = 'center';
    if (headPose !== 'forward') {
      gazeDirection = headPose;
    } else if (hasIris && this.isCalibrated) {
      if (dx > 0.14)        gazeDirection = 'left';
      else if (dx < -0.14)  gazeDirection = 'right';
      else if (dy > 0.14)   gazeDirection = 'down';
      else if (dy < -0.16)  gazeDirection = 'up';
    }

    const isOffCenterNow = gazeDirection !== 'center';
    return this._currentState(gazeDirection, isOffCenterNow, now);
  }

  _currentState(gazeDirection, isOffCenterNow, now) {
    if (isOffCenterNow) {
      if (this._awayStartMs === 0) {
        this._awayStartMs = now;
        this._lastGlanceStartMs = now;
      }
      this._wasOffCenter = true;
    } else {
      // Count completed micro-glances (>= 1.0s off-screen) within rolling 30s window
      if (this._wasOffCenter && this._lastGlanceStartMs > 0) {
        const glanceDur = (now - this._lastGlanceStartMs) / 1000;
        if (glanceDur >= 1.0) {
          this._glanceEvents.push({ t: now, duration: glanceDur });
        }
      }
      this._awayStartMs = 0;
      this._lastGlanceStartMs = 0;
      this._wasOffCenter = false;
    }

    // Prune glances older than 30 seconds
    this._glanceEvents = this._glanceEvents.filter((g) => now - g.t <= 30000);
    const activeGlanceBonus = (isOffCenterNow && this._awayStartMs > 0 && (now - this._awayStartMs) >= 1000) ? 1 : 0;
    const repeatedGlanceCount = this._glanceEvents.length + activeGlanceBonus;

    const awaySeconds = this._awayStartMs > 0
      ? Number(((now - this._awayStartMs) / 1000).toFixed(1))
      : 0;

    const isLookingAwayFromScreen = awaySeconds >= this.warnAfterSeconds || repeatedGlanceCount >= 3;

    if (
      (awaySeconds >= this.violationAfterSeconds || repeatedGlanceCount >= 4) &&
      now - this._lastViolationMs >= this.violationCooldownMs
    ) {
      this._lastViolationMs = now;
      this.gazeViolations += 1;
      this.incidentLogs.push({
        timestamp: new Date(now).toISOString(),
        direction: gazeDirection,
        durationSeconds: awaySeconds,
        repeatedGlanceCount,
        reason: repeatedGlanceCount >= 4
          ? `Repeated off-screen glances (${repeatedGlanceCount} glances in 30s)`
          : `Sustained off-screen gaze (${gazeDirection.toUpperCase()} for ${awaySeconds}s)`,
      });
    }

    // Detect rapid horizontal eye scanning (reading phone / second monitor)
    let isScreenReadingScan = false;
    let scanReversals = 0;
    if (this._xHistory.length >= 10) {
      const xs = this._xHistory.map((p) => p.x);
      const span = Math.max(...xs) - Math.min(...xs);
      let prevDir = 0;
      for (let i = 1; i < xs.length; i++) {
        const diff = xs[i] - xs[i - 1];
        if (Math.abs(diff) > 0.015) {
          const dir = diff > 0 ? 1 : -1;
          if (prevDir !== 0 && dir !== prevDir) scanReversals++;
          prevDir = dir;
        }
      }
      if (span > 0.14 && scanReversals >= 2) isScreenReadingScan = true;
    }

    return {
      gazeDirection,
      gazeX: Number(this._smoothX.toFixed(3)),
      gazeY: Number(this._smoothY.toFixed(3)),
      isOffCenterNow,
      isLookingAwayFromScreen,
      gazeAwaySeconds: awaySeconds,
      repeatedGlanceCount,
      scanReversals,
      gazeViolations: this.gazeViolations,
      gazeIncidentLogs: this.incidentLogs,
      isScreenReadingScan,
      isGazeCalibrated: this.isCalibrated,
    };
  }
}
