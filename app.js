'use strict';
var App = {};

/* STATE CONSTANTS */
var STATES = {
  IDLE:'IDLE', GET_READY:'GET_READY',
  BREATHING_IN:'BREATHING_IN', BREATHING_OUT:'BREATHING_OUT',
  PAUSE_AFTER_INHALE:'PAUSE_AFTER_INHALE', PAUSE_AFTER_EXHALE:'PAUSE_AFTER_EXHALE',
  HOLD:'HOLD', RECOVERY_IN:'RECOVERY_IN', RECOVERY_HOLD:'RECOVERY_HOLD',
  RECOVERY_OUT:'RECOVERY_OUT', ROUND_COMPLETE:'ROUND_COMPLETE',
  STAGE_TRANSITION:'STAGE_TRANSITION',
  SESSION_COMPLETE:'SESSION_COMPLETE', PAUSED:'PAUSED', SLEEPING:'SLEEPING',
  FOCUSING:'FOCUSING',
  BOLT_PREP:'BOLT_PREP', BOLT_HOLD:'BOLT_HOLD'
};
var COLORS = {
  IDLE:'#64748B', GET_READY:'#64748B',
  BREATHING_IN:'#22D3EE', BREATHING_OUT:'#0E7490',
  PAUSE_AFTER_INHALE:'#F472B6', PAUSE_AFTER_EXHALE:'#F472B6',
  HOLD:'#F59E0B', RECOVERY_IN:'#A78BFA', RECOVERY_HOLD:'#A78BFA',
  RECOVERY_OUT:'#A78BFA', ROUND_COMPLETE:'#34D399', STAGE_TRANSITION:'#A78BFA',
  SESSION_COMPLETE:'#34D399', PAUSED:'#F472B6', SLEEPING:'#475569',
  FOCUSING:'#22D3EE',
  BOLT_PREP:'#22D3EE', BOLT_HOLD:'#F59E0B'
};
var GET_READY_DUR = 3;
var RECOVERY_BREATH_DUR = 3;
var ROUND_SUMMARY_DUR   = 3;

/* ======== App.ModalFocus & App.ConfirmDialog ======== */
App.ModalFocus = (function() {
  var stack = [];
  function getFocusable(root) {
    if(!root || !root.querySelectorAll) return [];
    var els = root.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])');
    return Array.prototype.slice.call(els || []).filter(function(el) {
      return !(el.classList && el.classList.contains('hidden')) && !el.hidden;
    });
  }
  function trap(overlayEl) {
    if(!overlayEl) return;
    var prev = document.activeElement || null;
    function onKey(ev) {
      if(ev.key !== 'Tab') return;
      var list = getFocusable(overlayEl);
      if(!list.length) return;
      var first = list[0], last = list[list.length - 1];
      if(ev.shiftKey && document.activeElement === first) {
        ev.preventDefault();
        if(last && last.focus) last.focus();
      } else if(!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        if(first && first.focus) first.focus();
      }
    }
    overlayEl.addEventListener('keydown', onKey);
    stack.push({ overlay: overlayEl, prev: prev, onKey: onKey });
    var list = getFocusable(overlayEl);
    if(list.length && list[0].focus) {
      try { list[0].focus({ preventScroll: true }); } catch(e) { try { list[0].focus(); } catch(e2) {} }
    }
  }
  function release(overlayEl) {
    for(var i = stack.length - 1; i >= 0; i--) {
      if(!overlayEl || stack[i].overlay === overlayEl) {
        var item = stack.splice(i, 1)[0];
        if(item.overlay && item.overlay.removeEventListener) {
          item.overlay.removeEventListener('keydown', item.onKey);
        }
        if(item.prev && item.prev.focus) {
          try { item.prev.focus({ preventScroll: true }); } catch(e) { try { item.prev.focus(); } catch(e2) {} }
        }
        if(overlayEl) break;
      }
    }
  }
  return { trap: trap, release: release };
})();

App.ConfirmDialog = (function() {
  function open(opts) {
    opts = opts || {};
    var dlg = document.getElementById('app-confirm-dialog');
    if(!dlg || typeof dlg.showModal !== 'function') {
      if(opts.fallbackConfirm && typeof confirm === 'function') {
        var ok = confirm(opts.message || opts.title || 'Confirm?');
        if(opts.onResult) opts.onResult(ok ? 'confirm' : 'cancel');
      } else if(opts.onResult) {
        opts.onResult(opts.defaultTestResult || 'confirm');
      }
      return;
    }
    var titleEl = document.getElementById('confirm-dialog-title');
    var msgEl   = document.getElementById('confirm-dialog-msg');
    var formEl  = document.getElementById('confirm-dialog-actions');
    if(titleEl) titleEl.textContent = opts.title || 'Confirm Action';
    if(msgEl)   msgEl.textContent = opts.message || '';
    if(formEl) {
      formEl.innerHTML = '';
      var buttons = opts.buttons || [
        { label: 'Cancel', value: 'cancel', cls: 'btn btn-secondary', autofocus: true },
        { label: opts.okLabel || 'Confirm', value: 'confirm', cls: 'btn btn-primary' }
      ];
      buttons.forEach(function(b) {
        var btn = document.createElement('button');
        btn.type = 'submit';
        btn.value = b.value;
        btn.className = b.cls || 'btn btn-secondary';
        btn.textContent = b.label;
        if(b.autofocus) btn.setAttribute('autofocus', '');
        formEl.appendChild(btn);
      });
    }
    dlg.returnValue = '';
    function onClose() {
      dlg.removeEventListener('close', onClose);
      var val = dlg.returnValue || 'cancel';
      dlg.returnValue = '';
      if(opts.onResult) opts.onResult(val);
    }
    dlg.addEventListener('close', onClose);
    dlg.showModal();
  }
  return { open: open };
})();

/* ======== App.Config ======== */
App.Config = (function() {
  var SK = 'whm_config';
  var defaults = {
    breathsPerRound:30, breathStep:0, holdStartTime:60, holdIncrement:15,
    rounds:5, inhaleDuration:1.5, exhaleDuration:1.5,
    pauseAfterInhale:0, pauseAfterExhale:0,
    recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard',
    voiceMode:'smart', vibration:'on', ambience:'off', ambience2:'off',
    volVoice:90, volCues:70, volAmbience:50, volAmbience2:50,
    pacer:'on', fullscreen:'off', material:'chrome', palette:'ocean', autoDim:'on',
    sleepMode:'off', nightOled:'off', flowMode:'off', masterMute:'off',
    guideStyle:'orb', lowStim:'off', groundingCues:'off', timeTimer:'on',
    bilateralAudio:'off', focusPulse:'off', momentumMode:'grace', weeklyGoal:4,
    focusLens:'all'
  };
  var ranges = {
    breathsPerRound:{min:1,max:5000}, breathStep:{min:-15,max:20},
    holdStartTime:{min:0,max:600},
    holdIncrement:{min:0,max:120},   rounds:{min:1,max:10},
    inhaleDuration:{min:0.3,max:15}, exhaleDuration:{min:0.3,max:15},
    pauseAfterInhale:{min:0,max:30}, pauseAfterExhale:{min:0,max:30},
    recoveryHold:{min:5,max:60},
    volVoice:{min:0,max:100}, volCues:{min:0,max:100}, volAmbience:{min:0,max:100},
    volAmbience2:{min:0,max:100}, weeklyGoal:{min:1,max:7}
  };
  var LEGACY_AMBIENCE_MAP = {
    wimhof: 'pranayama',
    active: 'pranayama',
    ethereal: 'harmonic',
    retention: 'theta',
    noise: 'delta'
  };
  var allowed = {
    voiceMode:['smart','every','phases','off'],
    vibration:['on','pocket','off'],
    ramp:['off','speedup','slowdown'],
    holdMode:['fixed','adaptive'],
    breathStyle:['standard','doubleInhale','alternateNostril','kapalabhati','bhramari'],
    ambience:['off','brown','pink','green','pranayama','bowls','theta','harmonic','delta','ocean','rain','stream','forest','fire','wind'],
    ambience2:['off','brown','pink','green','ocean','rain','stream','forest','fire','wind','bowls','theta','harmonic','delta'],
    pacer:['on','off'],
    fullscreen:['on','off'],
    material:['chrome','gold','lava','aurora'],
    palette:['ocean','ember','forest','amethyst','monochrome'],
    autoDim:['on','off'],
    sleepMode:['off','on'],
    nightOled:['off','on'],
    flowMode:['on','off'],
    masterMute:['off','on'],
    guideStyle:['orb','box','triangle','infinity','minimal'],
    lowStim:['off','on'],
    groundingCues:['off','somatic','sensory54321'],
    timeTimer:['on','off'],
    bilateralAudio:['off','gentle','focus'],
    focusPulse:['off','alpha','beta'],
    momentumMode:['grace','weekly','classic','hidden'],
    focusLens:['all','calm','athletic','adhd']
  };
  var v = {};
  Object.keys(defaults).forEach(function(k) { v[k] = defaults[k]; });

  function clamp(k, val) {
    if((k === 'ambience' || k === 'ambience2') && LEGACY_AMBIENCE_MAP[val]) {
      val = LEGACY_AMBIENCE_MAP[val];
      if(k === 'ambience2' && val === 'pranayama') val = 'theta';
    }
    if(allowed[k]) return allowed[k].indexOf(val) >= 0 ? val : defaults[k];
    var n = Number(val);
    if(isNaN(n)) return defaults[k];
    var r = ranges[k]; if(!r) return n;
    return Math.min(r.max, Math.max(r.min, n));
  }
  function load() {
    try {
      var raw = localStorage.getItem(SK);
      if(raw) {
        var p = JSON.parse(raw);
        Object.keys(defaults).forEach(function(k) { if(p[k]!==undefined) v[k]=clamp(k,p[k]); });
      }
    } catch(e) {}
  }
  function save() {
    try { localStorage.setItem(SK, JSON.stringify(v)); } catch(e) {}
  }
  var inputMap = {
    breathsPerRound:'cfg-breaths', breathStep:'cfg-breath-step',
    holdStartTime:'cfg-hold-start',
    holdIncrement:'cfg-hold-incr', rounds:'cfg-rounds',
    inhaleDuration:'cfg-inhale',   exhaleDuration:'cfg-exhale',
    pauseAfterInhale:'cfg-pause-inhale', pauseAfterExhale:'cfg-pause-exhale',
    recoveryHold:'cfg-recovery-hold', ramp:'cfg-ramp', holdMode:'cfg-hold-mode',
    breathStyle:'cfg-breath-style',
    voiceMode:'cfg-voice', vibration:'cfg-vibration', ambience:'cfg-ambience',
    ambience2:'cfg-ambience2',
    volVoice:'cfg-vol-voice', volCues:'cfg-vol-cues', volAmbience:'cfg-vol-amb',
    volAmbience2:'cfg-vol-amb2',
    pacer:'cfg-pacer', fullscreen:'cfg-fullscreen', material:'cfg-material', palette:'cfg-palette',
    autoDim:'cfg-autodim', sleepMode:'cfg-sleep', nightOled:'cfg-night-oled', flowMode:'cfg-flow',
    guideStyle:'cfg-guide-style', lowStim:'cfg-low-stim', groundingCues:'cfg-grounding',
    timeTimer:'cfg-time-timer', bilateralAudio:'cfg-bilateral', focusPulse:'cfg-focus-pulse',
    momentumMode:'cfg-momentum-mode', weeklyGoal:'cfg-weekly-goal',
    focusLens:'cfg-focus-lens'
  };
  /* settings the user may adjust while a session is running */
  var LIVE_KEYS = ['voiceMode','vibration','ambience','ambience2','volVoice','volCues',
                   'volAmbience','volAmbience2','pacer','material','palette','autoDim','sleepMode','nightOled','flowMode','masterMute',
                   'guideStyle','lowStim','groundingCues','timeTimer','bilateralAudio','focusPulse','momentumMode','weeklyGoal','focusLens'];
  function updateAdaptiveUI() {
    var isAd = v.holdMode === 'adaptive';
    var cStart = document.getElementById('card-hold-start');
    var cIncr  = document.getElementById('card-hold-incr');
    if(cStart) cStart.classList.toggle('dimmed-card', isAd);
    if(cIncr)  cIncr.classList.toggle('dimmed-card', isAd);
    var hint = document.getElementById('adaptive-preview-hint');
    if(hint) {
      if(isAd) {
        var targets = [];
        for(var r = 1; r <= v.rounds; r++) targets.push(getHoldTarget(r) + 's');
        hint.textContent = 'Active targets: ' + targets.join(' → ');
      } else {
        hint.textContent = 'Scale target to your actual breath capacity';
      }
    }
  }
  function readFromInputs() {
    Object.keys(inputMap).forEach(function(k) {
      var el = document.getElementById(inputMap[k]);
      if(el) v[k] = clamp(k, el.value);
    });
    updateAdaptiveUI();
  }
  function populateInputs() {
    Object.keys(inputMap).forEach(function(k) {
      var el = document.getElementById(inputMap[k]);
      if(el) el.value = v[k];
    });
    updateAdaptiveUI();
  }
  function setInputsDisabled(dis) {
    Object.keys(inputMap).forEach(function(k) {
      if(LIVE_KEYS.indexOf(k) >= 0) return;
      var el = document.getElementById(inputMap[k]);
      if(el) el.disabled = dis;
    });
    ['cfg-preset','btn-save-preset','btn-delete-preset','btn-pin-preset'].forEach(function(id) {
      var el = document.getElementById(id);
      if(el) el.disabled = dis;
    });
    document.querySelectorAll('.stepper-btn, .chip-btn').forEach(function(btn) {
      var targetId = btn.getAttribute('data-target');
      var input = document.getElementById(targetId);
      if(input) btn.disabled = input.disabled;
    });
    document.querySelectorAll('.duration-chip-btn').forEach(function(btn) {
      btn.disabled = dis;
    });
    var durMore = document.getElementById('cfg-duration-more');
    if(durMore) durMore.disabled = dis;
  }

  function getBreathsForRound(round) {
    var r = Math.max(1, round || 1);
    var minFloor = (v.breathStep || 0) < 0 ? Math.min(v.breathsPerRound, 3) : 1;
    return Math.max(minFloor, v.breathsPerRound + (r - 1) * (v.breathStep || 0));
  }

  function getHoldTarget(round) {
    if(v.holdMode === 'adaptive') {
      var base = App.History ? App.History.recentBest(5) : 0;
      var boltLatest = (App.Bolt && App.Bolt.getLatest) ? App.Bolt.getLatest() : 0;
      if(boltLatest > 0) {
        var boltEst = Math.min(240, Math.max(30, Math.round(boltLatest * 2.2)));
        base = Math.max(base, boltEst);
      }
      if(base > 0) {
        /* aim: final round tries to beat your recent best / BOLT baseline by 5s,
           first round starts at 70% of that */
        var finalT = Math.round(base + 5);
        var t = v.rounds > 1 ? (round-1)/(v.rounds-1) : 1;
        return Math.max(10, Math.round(finalT * (0.7 + 0.3*t)));
      }
      return Math.max(30, v.holdStartTime) + (round-1)*(v.holdIncrement || 10);
    }
    if(v.holdStartTime === 0 && v.holdIncrement === 0) return 0;
    return v.holdStartTime + (round-1)*v.holdIncrement;
  }

  /* Tempo ramp: multiply inhale/exhale durations per round (±30% across the session) */
  function getRampFactor(round) {
    if(v.ramp !== 'speedup' && v.ramp !== 'slowdown') return 1;
    var t = v.rounds > 1 ? (round-1)/(v.rounds-1) : 0;
    return v.ramp === 'speedup' ? 1 - 0.3*t : 1 + 0.3*t;
  }

  function estimateSeconds() {
    var total = GET_READY_DUR;
    for(var r = 1; r <= v.rounds; r++) {
      var f = getRampFactor(r);
      var bCount = getBreathsForRound(r);
      total += bCount *
        ((v.inhaleDuration + v.exhaleDuration)*f + v.pauseAfterInhale + v.pauseAfterExhale);
      var target = getHoldTarget(r);
      if(target > 0) total += target + 2*RECOVERY_BREATH_DUR + v.recoveryHold;
      if(r < v.rounds) total += ROUND_SUMMARY_DUR;
    }
    return total;
  }

  function applyTimeBudget(targetSec, opts) {
    var sec = Math.max(30, Number(targetSec) || 120);
    var rCount = Math.max(1, v.rounds || 1);
    var avgRamp = (getRampFactor(1) + getRampFactor(rCount)) / 2;
    var cycle = Math.max(0.6, ((v.inhaleDuration || 1.5) + (v.exhaleDuration || 1.5)) * avgRamp + (v.pauseAfterInhale || 0) + (v.pauseAfterExhale || 0));
    var hasHolds = (v.holdMode === 'adaptive') || (v.holdStartTime > 0) || (v.holdIncrement > 0);
    var computed;
    if(!hasHolds) {
      var avail = Math.max(cycle * 3, sec - GET_READY_DUR - (rCount - 1) * ROUND_SUMMARY_DUR);
      computed = Math.max(3, Math.min(5000, Math.round((avail / rCount) / cycle)));
    } else {
      var perRoundBudget = Math.max(10, (sec - GET_READY_DUR - (rCount - 1) * ROUND_SUMMARY_DUR) / rCount);
      var avgHold = 0;
      for(var r = 1; r <= rCount; r++) avgHold += getHoldTarget(r);
      avgHold /= rCount;
      var holdOverhead = avgHold + 2 * RECOVERY_BREATH_DUR + (v.recoveryHold || 15);
      var breathSec = Math.max(cycle * 5, perRoundBudget - holdOverhead);
      computed = Math.max(5, Math.min(5000, Math.round(breathSec / cycle)));
    }
    v.breathsPerRound = computed;
    populateInputs();
    if(!opts || !opts.skipSave) save();
    return computed;
  }

  return { load:load, save:save, readFromInputs:readFromInputs, populateInputs:populateInputs,
           setInputsDisabled:setInputsDisabled, getHoldTarget:getHoldTarget,
           getBreathsForRound:getBreathsForRound, updateAdaptiveUI:updateAdaptiveUI,
           getRampFactor:getRampFactor, estimateSeconds:estimateSeconds,
           applyTimeBudget:applyTimeBudget,
           get:function(k){ return v[k]; },
           set:function(k, val){ v[k]=clamp(k,val); } };
})();

/* ======== App.Presets ======== */
App.Presets = (function() {
  var presets = {
    pranayama: {
      breathsPerRound:30, breathStep:0, holdStartTime:60, holdIncrement:15,
      rounds:5, inhaleDuration:1.5, exhaleDuration:1.5,
      pauseAfterInhale:0, pauseAfterExhale:0,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard'
    },
    energize: {
      breathsPerRound:25, breathStep:0, holdStartTime:45, holdIncrement:15,
      rounds:3, inhaleDuration:1.2, exhaleDuration:1.2,
      pauseAfterInhale:0, pauseAfterExhale:0,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard'
    },
    box: {
      breathsPerRound:50, breathStep:0, holdStartTime:0, holdIncrement:0,
      rounds:1, inhaleDuration:4, exhaleDuration:4,
      pauseAfterInhale:4, pauseAfterExhale:4,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard'
    },
    a52: {
      breathsPerRound:50, breathStep:0, holdStartTime:0, holdIncrement:0,
      rounds:1, inhaleDuration:5, exhaleDuration:5,
      pauseAfterInhale:0, pauseAfterExhale:2,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard'
    },
    fourSevenEight: {
      breathsPerRound:50, breathStep:0, holdStartTime:0, holdIncrement:0,
      rounds:1, inhaleDuration:4, exhaleDuration:8,
      pauseAfterInhale:7, pauseAfterExhale:0,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard'
    },
    coherent: {
      breathsPerRound:50, breathStep:0, holdStartTime:0, holdIncrement:0,
      rounds:1, inhaleDuration:5.5, exhaleDuration:5.5,
      pauseAfterInhale:0, pauseAfterExhale:0,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard'
    },
    physio_sigh: {
      breathsPerRound:25, breathStep:0, holdStartTime:0, holdIncrement:0,
      rounds:1, inhaleDuration:3.5, exhaleDuration:6.5,
      pauseAfterInhale:0, pauseAfterExhale:1,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'doubleInhale'
    },
    nadi_shodhana: {
      breathsPerRound:24, breathStep:0, holdStartTime:0, holdIncrement:0,
      rounds:1, inhaleDuration:4, exhaleDuration:4,
      pauseAfterInhale:4, pauseAfterExhale:0,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'alternateNostril'
    },
    kapalabhati: {
      breathsPerRound:40, breathStep:0, holdStartTime:45, holdIncrement:15,
      rounds:3, inhaleDuration:0.6, exhaleDuration:0.4,
      pauseAfterInhale:0, pauseAfterExhale:0,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'kapalabhati'
    },
    bhramari: {
      breathsPerRound:12, breathStep:0, holdStartTime:0, holdIncrement:0,
      rounds:1, inhaleDuration:4, exhaleDuration:8,
      pauseAfterInhale:0, pauseAfterExhale:1,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'bhramari'
    },
    sleep_winddown: {
      breathsPerRound:20, breathStep:0, holdStartTime:0, holdIncrement:0,
      rounds:1, inhaleDuration:4, exhaleDuration:8,
      pauseAfterInhale:0, pauseAfterExhale:2,
      recoveryHold:15, ramp:'slowdown', holdMode:'fixed', breathStyle:'standard'
    },
    journey_d1: {
      breathsPerRound:20, breathStep:0, holdStartTime:45, holdIncrement:10,
      rounds:2, inhaleDuration:2, exhaleDuration:2.5,
      pauseAfterInhale:0, pauseAfterExhale:0,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard'
    },
    journey_d2: {
      breathsPerRound:20, breathStep:0, holdStartTime:45, holdIncrement:15,
      rounds:3, inhaleDuration:2, exhaleDuration:2.5,
      pauseAfterInhale:0, pauseAfterExhale:0,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard'
    },
    journey_d3: {
      breathsPerRound:25, breathStep:0, holdStartTime:60, holdIncrement:15,
      rounds:3, inhaleDuration:2, exhaleDuration:2.5,
      pauseAfterInhale:0, pauseAfterExhale:0,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard'
    },
    journey_d4: {
      breathsPerRound:30, breathStep:0, holdStartTime:60, holdIncrement:15,
      rounds:3, inhaleDuration:2, exhaleDuration:2,
      pauseAfterInhale:1, pauseAfterExhale:0,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard'
    },
    journey_d5: {
      breathsPerRound:30, breathStep:0, holdStartTime:60, holdIncrement:20,
      rounds:4, inhaleDuration:1.5, exhaleDuration:2,
      pauseAfterInhale:0, pauseAfterExhale:0,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard'
    },
    journey_d6: {
      breathsPerRound:30, breathStep:0, holdStartTime:75, holdIncrement:15,
      rounds:4, inhaleDuration:1.5, exhaleDuration:1.5,
      pauseAfterInhale:0, pauseAfterExhale:0,
      recoveryHold:15, ramp:'speedup', holdMode:'fixed', breathStyle:'standard'
    },
    journey_d7: {
      breathsPerRound:35, breathStep:0, holdStartTime:90, holdIncrement:20,
      rounds:4, inhaleDuration:2, exhaleDuration:3,
      pauseAfterInhale:0, pauseAfterExhale:0,
      recoveryHold:15, ramp:'speedup', holdMode:'adaptive', breathStyle:'standard'
    },
    apnea_co2: {
      breathsPerRound:25, breathStep:-5, holdStartTime:60, holdIncrement:0,
      rounds:4, inhaleDuration:2, exhaleDuration:2,
      pauseAfterInhale:0, pauseAfterExhale:0,
      recoveryHold:10, ramp:'off', holdMode:'fixed', breathStyle:'standard'
    },
    apnea_o2: {
      breathsPerRound:25, breathStep:0, holdStartTime:60, holdIncrement:20,
      rounds:4, inhaleDuration:2, exhaleDuration:2.5,
      pauseAfterInhale:0, pauseAfterExhale:0,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard'
    },
    adhd_sos: {
      breathsPerRound:8, breathStep:0, holdStartTime:0, holdIncrement:0,
      rounds:1, inhaleDuration:3.5, exhaleDuration:6.5,
      pauseAfterInhale:0, pauseAfterExhale:1,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'doubleInhale'
    },
    adhd_micro_box: {
      breathsPerRound:8, breathStep:0, holdStartTime:0, holdIncrement:0,
      rounds:1, inhaleDuration:4, exhaleDuration:4,
      pauseAfterInhale:4, pauseAfterExhale:4,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard'
    },
    adhd_fog_lift: {
      breathsPerRound:24, breathStep:0, holdStartTime:0, holdIncrement:0,
      rounds:1, inhaleDuration:1.5, exhaleDuration:1.5,
      pauseAfterInhale:0, pauseAfterExhale:0,
      recoveryHold:15, ramp:'speedup', holdMode:'fixed', breathStyle:'standard'
    },
    adhd_just_five: {
      breathsPerRound:5, breathStep:0, holdStartTime:0, holdIncrement:0,
      rounds:1, inhaleDuration:4, exhaleDuration:6,
      pauseAfterInhale:0, pauseAfterExhale:0,
      recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard'
    }
  };
  var CUSTOM_SK = 'whm_custom_presets';
  var JOURNEY_SK = 'whm_journey_done';
  var PARAM_KEYS = ['breathsPerRound','breathStep','holdStartTime','holdIncrement','rounds',
                    'inhaleDuration','exhaleDuration','pauseAfterInhale','pauseAfterExhale',
                    'recoveryHold','ramp','holdMode','breathStyle'];
  /* fill for presets saved before these keys existed */
  var PARAM_FILL = { breathStep:0, recoveryHold:15, ramp:'off', holdMode:'fixed', breathStyle:'standard' };
  var inputMap = {
    breathsPerRound:'cfg-breaths', breathStep:'cfg-breath-step',
    holdStartTime:'cfg-hold-start',
    holdIncrement:'cfg-hold-incr', rounds:'cfg-rounds',
    inhaleDuration:'cfg-inhale', exhaleDuration:'cfg-exhale',
    pauseAfterInhale:'cfg-pause-inhale', pauseAfterExhale:'cfg-pause-exhale',
    recoveryHold:'cfg-recovery-hold', ramp:'cfg-ramp', holdMode:'cfg-hold-mode',
    breathStyle:'cfg-breath-style'
  };
  var selectEl, saveBtn, deleteBtn;

  function getJourneyDone() {
    try { return JSON.parse(localStorage.getItem(JOURNEY_SK)) || {}; } catch(e) { return {}; }
  }
  function markJourneyDay(day) {
    var d = getJourneyDone();
    d[day] = Date.now();
    try { localStorage.setItem(JOURNEY_SK, JSON.stringify(d)); } catch(e) {}
    updateJourneyLabels();
  }
  function getActiveJourneyDay() {
    var name = detectPreset();
    var m = name && name.match(/^journey_d([1-7])$/);
    return m ? Number(m[1]) : 0;
  }
  function updateJourneyLabels() {
    if(!selectEl) return;
    var done = getJourneyDone();
    for(var d = 1; d <= 7; d++) {
      var opt = selectEl.querySelector('option[value="journey_d' + d + '"]');
      if(opt) {
        var base = opt.getAttribute('data-base-label') || opt.textContent.replace(/^✓\s*/, '');
        opt.setAttribute('data-base-label', base);
        opt.textContent = (done[d] ? '✓ ' : '') + base;
      }
    }
  }

  function loadCustom() {
    try {
      var c = JSON.parse(localStorage.getItem(CUSTOM_SK)) || {};
      Object.keys(c).forEach(function(n) {
        Object.keys(PARAM_FILL).forEach(function(k) {
          if(c[n][k] === undefined) c[n][k] = PARAM_FILL[k];
        });
      });
      return c;
    } catch(e) { return {}; }
  }
  function saveCustom(c) {
    try { localStorage.setItem(CUSTOM_SK, JSON.stringify(c)); } catch(e) {}
  }
  function getPreset(value) {
    if(presets[value]) return presets[value];
    if(value && value.indexOf('c:') === 0) return loadCustom()[value.slice(2)] || null;
    return null;
  }

  function apply(value, keepRoutine, opts) {
    if(value && value.indexOf('r:') === 0 && App.Routines && App.Routines.activate) {
      App.Routines.activate(value);
      return;
    }
    if(!keepRoutine && App.Routines && App.Routines.clearActive) {
      App.Routines.clearActive(true);
    }
    var p = getPreset(value);
    if(!p) return;
    PARAM_KEYS.forEach(function(k) {
      var el = document.getElementById(inputMap[k]);
      if(el && p[k] !== undefined) el.value = p[k];
    });
    App.Config.readFromInputs();
    if(!opts || !opts.skipSave) App.Config.save();
    if(App.SettingsDrawer) {
      App.SettingsDrawer.updateSummaryPill();
      App.SettingsDrawer.updatePresetBadge();
    }
    if(App.Favorites && App.Favorites.renderBar) App.Favorites.renderBar();
  }

  function matches(p) {
    for(var i = 0; i < PARAM_KEYS.length; i++) {
      var k = PARAM_KEYS[i];
      if(p[k] === undefined || App.Config.get(k) !== p[k]) return false;
    }
    return true;
  }

  function detectPreset() {
    if(App.Routines && App.Routines.getActive) {
      var act = App.Routines.getActive();
      if(act) return act.id;
    }
    for(var name in presets) { if(matches(presets[name])) return name; }
    var custom = loadCustom();
    for(var cname in custom) { if(matches(custom[cname])) return 'c:' + cname; }
    return '';
  }

  function rebuildCustomOptions() {
    if(!selectEl) return;
    var og = selectEl.querySelector('optgroup[data-custom="true"]') || selectEl.querySelector('optgroup[label="My Presets"]');
    if(og) og.remove();
    var custom = loadCustom();
    var names = Object.keys(custom);
    if(!names.length) return;
    og = document.createElement('optgroup');
    og.label = 'My Presets';
    og.setAttribute('data-custom', 'true');
    names.sort().forEach(function(n) {
      var o = document.createElement('option');
      o.value = 'c:' + n;
      o.textContent = n;
      og.appendChild(o);
    });
    selectEl.appendChild(og);
  }

  var LABEL_FALLBACKS = {
    pranayama:'Pranayama', energize:'Quick Energize', box:'Box Breathing', fourSevenEight:'4-7-8 Relaxing',
    a52:'A52 Cadence', coherent:'Coherent Breathing', physio_sigh:'Physiological Sigh',
    nadi_shodhana:'Nadi Shodhana', kapalabhati:'Kapalabhati', bhramari:'Bhramari Humming',
    sleep_winddown:'Sleep Wind-Down', apnea_co2:'CO2 Tolerance Table', apnea_o2:'O2 Endurance Table',
    adhd_sos:'90s SOS Sigh Brake', adhd_micro_box:'2m Micro-Box Focus',
    adhd_fog_lift:'Brain-Fog Ignition', adhd_just_five:'Just 5 Breaths'
  };

  function getLabelFor(id) {
    if(!id) return 'Custom';
    if(id.indexOf('r:') === 0 && App.Routines && App.Routines.get) {
      var r = App.Routines.get(id);
      return r ? r.name : 'Routine';
    }
    if(id.indexOf('c:') === 0) return id.slice(2);
    if(selectEl) {
      var opt = selectEl.querySelector('option[value="' + id + '"]');
      if(opt && opt.textContent) return opt.textContent.replace(/^✓\s*/, '');
    }
    if(LABEL_FALLBACKS[id]) return LABEL_FALLBACKS[id];
    if(id.indexOf('journey_d') === 0) return 'Journey Day ' + id.slice(9);
    return id;
  }

  function getCurrentLabel() {
    var name = detectPreset();
    if(!name) return 'Custom';
    return getLabelFor(name);
  }

  function updateDeleteBtn() {
    if(!deleteBtn || !selectEl) return;
    deleteBtn.classList.toggle('hidden', selectEl.value.indexOf('c:') !== 0);
  }

  function updateSelect() {
    if(selectEl) selectEl.value = detectPreset();
    updateDeleteBtn();
    if(App.UI && App.UI.refreshIdleTitle) App.UI.refreshIdleTitle();
    if(App.SettingsDrawer) {
      App.SettingsDrawer.updatePresetBadge();
      App.SettingsDrawer.updateSummaryPill();
    }
    if(App.Favorites && App.Favorites.renderBar) App.Favorites.renderBar();
  }

  function savePresetFromInputs() {
    if(App.Routines && App.Routines.clearActive) App.Routines.clearActive(true);
    App.Config.readFromInputs();
    App.Config.save();
    var existing = detectPreset();
    if(existing && existing.indexOf('c:') !== 0 && existing.indexOf('r:') !== 0) {
      if(typeof alert === 'function') alert('These settings already match the built-in preset "' + getCurrentLabel() + '".');
      return;
    }
    var name = typeof prompt === 'function' ? prompt('Preset name:', existing.indexOf('c:') === 0 ? existing.slice(2) : '') : '';
    if(!name) return;
    name = name.trim().slice(0, 24);
    if(!name) return;
    var custom = loadCustom();
    var snapshot = {};
    PARAM_KEYS.forEach(function(k) { snapshot[k] = App.Config.get(k); });
    custom[name] = snapshot;
    saveCustom(custom);
    rebuildCustomOptions();
    updateSelect();
  }

  function deleteSelectedPreset() {
    if(!selectEl || selectEl.value.indexOf('c:') !== 0) return;
    var val = selectEl.value;
    var name = val.slice(2);
    function doDelete() {
      var custom = loadCustom();
      delete custom[name];
      saveCustom(custom);
      if(App.Favorites && App.Favorites.unpin) App.Favorites.unpin(val);
      rebuildCustomOptions();
      updateSelect();
    }
    if(App.ConfirmDialog) {
      App.ConfirmDialog.open({
        title: 'Delete Preset',
        message: 'Delete custom preset "' + name + '"?',
        okLabel: 'Delete',
        onResult: function(res) { if(res === 'confirm') doDelete(); }
      });
    } else { doDelete(); }
  }

  function init() {
    selectEl  = document.getElementById('cfg-preset');
    saveBtn   = document.getElementById('btn-save-preset');
    deleteBtn = document.getElementById('btn-delete-preset');
    if(!selectEl) return;
    rebuildCustomOptions();
    updateJourneyLabels();
    selectEl.value = detectPreset();
    updateDeleteBtn();
    selectEl.addEventListener('change', function() {
      if(selectEl.value) apply(selectEl.value);
      else if(App.Routines && App.Routines.clearActive) App.Routines.clearActive();
      updateDeleteBtn();
      if(App.UI && App.UI.refreshIdleTitle) App.UI.refreshIdleTitle();
      if(App.SettingsDrawer) {
        App.SettingsDrawer.updateSummaryPill();
        App.SettingsDrawer.updatePresetBadge();
      }
      if(App.Favorites && App.Favorites.renderBar) App.Favorites.renderBar();
    });
    if(saveBtn)   saveBtn.addEventListener('click', savePresetFromInputs);
    if(deleteBtn) deleteBtn.addEventListener('click', deleteSelectedPreset);
  }

  var PRESET_META = {
    /* Quick Reset & ADHD */
    adhd_sos: {
      title: 'Instant Stress Brake', sub: '90s SOS Physiological Sigh',
      desc: 'Fast double-inhale sighs that quickly drop acute stress and adrenaline.',
      cat: 'quick', badge: 'No Holds', icon: '🫧',
      tags: ['sos','panic','overwhelmed','stress','anxiety','sigh','double','adhd','quick','fast','calm','reset']
    },
    adhd_micro_box: {
      title: '2m Focus Box', sub: 'Micro-Box Breathing (4-4-4-4)',
      desc: 'Short equal-sided box breath to quiet scatter and lock in attention.',
      cat: 'quick', badge: '4-4-4-4', icon: '🎯',
      tags: ['focus','scattered','box','adhd','attention','micro','quick','reset','square','calm']
    },
    adhd_fog_lift: {
      title: 'Brain-Fog Ignition', sub: 'Brisk Wake (No Holds)',
      desc: 'Crisp accelerating nasal breaths to lift drowsiness without breath holds.',
      cat: 'quick', badge: 'No Holds', icon: '☁️',
      tags: ['fog','energy','wake','tired','adhd','no hold','quick','alert','speedup','focus','morning']
    },
    adhd_just_five: {
      title: 'Just 5 Breaths', sub: 'Low-Barrier Micro Reset',
      desc: 'Five slow breaths to break inertia — stop at a win or keep going.',
      cat: 'quick', badge: '5 Breaths', icon: '✨',
      tags: ['five','5','short','easy','start','frozen','adhd','quick','reset','beginner','low barrier']
    },
    'r:adhd_ignition': {
      title: 'Task Ignition', sub: '2-Stage Focus Starter Routine',
      desc: 'Wakes up low energy, then steadies attention into a sharp focus state.',
      cat: 'quick', badge: 'Routine', icon: '🚀',
      tags: ['start','frozen','procrastination','task','adhd','routine','ignition','focus','energy','quick']
    },
    'r:adhd_rumination': {
      title: 'Rumination Breaker', sub: '2-Stage Thought Loop Reset',
      desc: 'Humming exhale interrupts racing thoughts, followed by calm coherence.',
      cat: 'quick', badge: 'Routine', icon: '🌀',
      tags: ['racing','thoughts','loop','rumination','adhd','routine','hum','bhramari','calm','quick']
    },
    'r:adhd_task_switch': {
      title: 'Task-Switch Reset', sub: '2-Stage Context Transition',
      desc: 'Closes out the previous task with sighs, then opens fresh clarity.',
      cat: 'quick', badge: 'Routine', icon: '🔄',
      tags: ['switch','transition','break','adhd','routine','sigh','coherent','reset','quick','focus']
    },
    /* Calm & Sleep */
    fourSevenEight: {
      title: 'Deep Calm (4-7-8)', sub: '4-7-8 Relaxing Breath',
      desc: 'Extended top hold and slow 8s exhale to ease anxiety and unwind.',
      cat: 'calm', badge: '4-7-8', icon: '😌',
      tags: ['sleep','calm','relax','anxiety','stress','478','4-7-8','evening','night','slow']
    },
    coherent: {
      title: 'Coherent HRV Rhythm', sub: '5.5s In / 5.5s Out Resonance',
      desc: 'Balanced ~5.5 breaths/min cadence to maximize heart-rate variability.',
      cat: 'calm', badge: 'No Holds', icon: '🌊',
      tags: ['hrv','coherent','resonance','calm','balance','stress','steady','heart','no hold']
    },
    physio_sigh: {
      title: 'Physiological Sigh', sub: 'Double Inhale + Long Exhale',
      desc: 'Two-stage inhale refills alveoli before a long soothing exhale.',
      cat: 'calm', badge: 'Double Inhale', icon: '🌬️',
      tags: ['sigh','double','calm','stress','anxiety','reset','vagal','no hold','huberman']
    },
    box: {
      title: 'Box Breathing', sub: 'Equal 4-4-4-4 Square Cadence',
      desc: 'Tactical steady rhythm for composure under pressure and clear thinking.',
      cat: 'calm', badge: '4-4-4-4', icon: '🟦',
      tags: ['box','square','calm','focus','composure','navy','steady','stress','4444']
    },
    a52: {
      title: 'A52 Gentle Cadence', sub: '5s In / 5s Out / 2s Rest',
      desc: 'Smooth breathing with a brief resting pause at the bottom of each exhale.',
      cat: 'calm', badge: '5-5-2', icon: '🍃',
      tags: ['a52','gentle','calm','cadence','rest','pause','relax','steady','beginner']
    },
    nadi_shodhana: {
      title: 'Alternate Nostril', sub: 'Nadi Shodhana (Stereo L/R)',
      desc: 'Balances left and right hemispheres with subtle stereo nostril audio cues.',
      cat: 'calm', badge: 'Alternating', icon: '☯️',
      tags: ['nadi','shodhana','nostril','alternate','yoga','balance','calm','eyes closed','stereo']
    },
    bhramari: {
      title: 'Humming Bee', sub: 'Bhramari (136.1 Hz Guide)',
      desc: 'Resonant humming exhale quiets mental chatter and stimulates vagal tone.',
      cat: 'calm', badge: 'Humming', icon: '🐝',
      tags: ['bhramari','hum','humming','bee','vagal','nitric','calm','racing','sound','sleep']
    },
    sleep_winddown: {
      title: 'Sleep Wind-Down', sub: '4-8-2 Slowdown Ramp',
      desc: 'Long exhales that gradually slow down across the session to invite sleep.',
      cat: 'calm', badge: 'Slowdown', icon: '🌙',
      tags: ['sleep','bed','night','wired','insomnia','winddown','slow','relax','downshift','exhale']
    },
    'r:deep_reset': {
      title: 'Stress Reset & Coherence', sub: '3-Stage Vagal Reset Routine',
      desc: 'Chains Physiological Sigh, Alternate Nostril, and Coherent HRV.',
      cat: 'calm', badge: 'Routine', icon: '💆',
      tags: ['stress','reset','calm','routine','coherence','sigh','nadi','deep','relax']
    },
    'r:evening_slumber': {
      title: 'Deep Evening Downshift', sub: '3-Stage Bedtime Routine',
      desc: 'Transitions from alternate nostril balance to humming and sleep wind-down.',
      cat: 'calm', badge: 'Routine', icon: '🌌',
      tags: ['sleep','evening','night','bedtime','routine','downshift','bhramari','winddown','calm']
    },
    /* Energy & Pranayama */
    pranayama: {
      title: 'Wim Hof / Pranayama', sub: 'Rhythmic Power + Retention',
      desc: 'Classic 30-breath charging cycles followed by empty-lung breath holds.',
      cat: 'energy', badge: 'Retention', icon: '🔥',
      tags: ['wim hof','whm','pranayama','retention','hold','energy','power','breathwork','cold']
    },
    energize: {
      title: 'Quick Energize', sub: 'Fast 1.2s Cadence + Holds',
      desc: 'Crisper, shorter charging rounds built for an afternoon energy boost.',
      cat: 'energy', badge: 'Retention', icon: '⚡',
      tags: ['energize','energy','quick','fast','morning','wake','hold','retention','boost']
    },
    kapalabhati: {
      title: 'Breath of Fire', sub: 'Kapalabhati (1 Hz Pump)',
      desc: 'Rapid abdominal pump exhales to ignite core warmth and sharp alertness.',
      cat: 'energy', badge: 'Pump + Hold', icon: '💥',
      tags: ['kapalabhati','fire','pump','energy','morning','yoga','alert','rapid','retention']
    },
    'r:morning_charge': {
      title: 'Morning Awakening', sub: '3-Stage Energy Routine',
      desc: 'Combines Quick Energize, Breath of Fire, and a Coherent landing.',
      cat: 'energy', badge: 'Routine', icon: '🌅',
      tags: ['morning','wake','energy','routine','charge','kapalabhati','energize','awakening']
    },
    journey_d1: { title: 'Day 1: Foundations', sub: '7-Day Journey', desc: 'Gentle 2-round intro to rhythmic breathing and 45s holds.', cat: 'energy', badge: 'Day 1', icon: '🌱', tags: ['journey','day 1','beginner','intro','foundations','pranayama'] },
    journey_d2: { title: 'Day 2: Rhythm & Calm', sub: '7-Day Journey', desc: 'Builds comfort with 3 balanced rounds and growing holds.', cat: 'energy', badge: 'Day 2', icon: '🌱', tags: ['journey','day 2','beginner','rhythm','calm','pranayama'] },
    journey_d3: { title: 'Day 3: Expansion', sub: '7-Day Journey', desc: 'Extends cycles to 25 breaths with 60s starting retention.', cat: 'energy', badge: 'Day 3', icon: '🌿', tags: ['journey','day 3','expansion','pranayama','hold'] },
    journey_d4: { title: 'Day 4: Cadence Control', sub: '7-Day Journey', desc: 'Adds a brief 1s top pause to refine breath control.', cat: 'energy', badge: 'Day 4', icon: '🌿', tags: ['journey','day 4','cadence','control','pause','pranayama'] },
    journey_d5: { title: 'Day 5: Retention Depth', sub: '7-Day Journey', desc: '4 rounds with +20s increments for deeper stillness.', cat: 'energy', badge: 'Day 5', icon: '🌳', tags: ['journey','day 5','retention','depth','pranayama'] },
    journey_d6: { title: 'Day 6: CO₂ Resilience', sub: '7-Day Journey', desc: 'Introduces speedup ramp and 75s starting holds.', cat: 'energy', badge: 'Day 6', icon: '🌳', tags: ['journey','day 6','co2','resilience','speedup','pranayama'] },
    journey_d7: { title: 'Day 7: Deep Dive Mastery', sub: '7-Day Journey', desc: 'Full 4-round adaptive progression calibrated to your capacity.', cat: 'energy', badge: 'Day 7', icon: '🏆', tags: ['journey','day 7','mastery','adaptive','pranayama'] },
    /* Athletic & Apnea */
    apnea_co2: {
      title: 'CO₂ Tolerance Table', sub: 'Decreasing Recovery Breaths',
      desc: 'Steady 60s holds with shrinking rest cycles (−5 breaths/round).',
      cat: 'athletic', badge: 'Apnea', icon: '🫁',
      tags: ['apnea','co2','freediving','tolerance','table','hold','athletic','dive','endurance']
    },
    apnea_o2: {
      title: 'O₂ Endurance Table', sub: 'Increasing Hold Targets',
      desc: 'Consistent recovery breaths while holds climb +20s each round.',
      cat: 'athletic', badge: 'Apnea', icon: '🤿',
      tags: ['apnea','o2','oxygen','freediving','endurance','table','hold','athletic','dive']
    }
  };

  function getMeta(id) {
    if(!id) return { id:'', title:'Custom', sub:'Custom Settings', desc:'Your current tailored configuration.', cat:'saved', badge:'Custom', icon:'⚙️', tags:['custom'] };
    if(PRESET_META[id]) return Object.assign({ id: id }, PRESET_META[id]);
    if(id.indexOf('r:c_') === 0 && App.Routines && App.Routines.get) {
      var cr = App.Routines.get(id);
      return {
        id: id,
        title: cr ? cr.name : 'Custom Routine',
        sub: cr ? (cr.stages.length + '-Stage Custom Routine') : 'Custom Routine',
        desc: 'Saved multi-phase sequence.',
        cat: 'saved', badge: 'Routine', icon: '⛓️',
        tags: ['custom','routine', cr ? cr.name.toLowerCase() : '']
      };
    }
    if(id.indexOf('c:') === 0) {
      var nm = id.slice(2);
      return {
        id: id, title: nm, sub: 'Saved Custom Preset',
        desc: 'Your saved custom breathwork parameters.',
        cat: 'saved', badge: 'Saved', icon: '★',
        tags: ['custom','saved', nm.toLowerCase()]
      };
    }
    return {
      id: id, title: getLabelFor(id), sub: 'Breathwork Protocol',
      desc: 'Guided breathwork configuration.', cat: 'calm', badge: '', icon: '🌬️',
      tags: [getLabelFor(id).toLowerCase()]
    };
  }

  return {
    init: init,
    apply: apply,
    getPreset: getPreset,
    getAllBuiltInIds: function() { return Object.keys(presets); },
    getLabelFor: getLabelFor,
    getMeta: getMeta,
    getAllMeta: function() { return PRESET_META; },
    detectPreset: detectPreset,
    updateSelect: updateSelect,
    getCurrentLabel: getCurrentLabel,
    getJourneyDone: getJourneyDone,
    markJourneyDay: markJourneyDay,
    getActiveJourneyDay: getActiveJourneyDay,
    updateJourneyLabels: updateJourneyLabels,
    rebuildCustomOptions: rebuildCustomOptions
  };
})();

/* ======== App.Favorites (E2) ======== */
App.Favorites = (function() {
  var SK = 'whm_favorites';
  var CUSTOM_FLAG_SK = 'whm_favorites_custom';
  var DEFAULT_FAVS = ['pranayama', 'coherent', 'physio_sigh'];
  var LENS_FAVS = {
    all: ['pranayama', 'coherent', 'physio_sigh'],
    calm: ['fourSevenEight', 'coherent', 'bhramari', 'sleep_winddown'],
    athletic: ['pranayama', 'kapalabhati', 'apnea_co2', 'journey_d1'],
    adhd: ['adhd_sos', 'adhd_micro_box', 'adhd_just_five', 'r:adhd_ignition']
  };
  var MAX = 4;

  function load() {
    try {
      var raw = localStorage.getItem(SK);
      if(!raw) return DEFAULT_FAVS.slice();
      var arr = JSON.parse(raw);
      if(!Array.isArray(arr)) return DEFAULT_FAVS.slice();
      return arr.slice(0, MAX);
    } catch(e) { return DEFAULT_FAVS.slice(); }
  }
  function save(arr) {
    try { localStorage.setItem(SK, JSON.stringify((arr || []).slice(0, MAX))); } catch(e) {}
  }
  function isCustom() {
    try { return localStorage.getItem(CUSTOM_FLAG_SK) === '1'; } catch(e) { return false; }
  }
  function markCustom() {
    try { localStorage.setItem(CUSTOM_FLAG_SK, '1'); } catch(e) {}
  }
  function applyLensDefaults(lens, force) {
    if(!force && isCustom()) return false;
    var list = LENS_FAVS[lens] || DEFAULT_FAVS;
    save(list.slice());
    renderBar();
    return true;
  }
  function isPinned(id) {
    return !!id && load().indexOf(id) !== -1;
  }
  function pin(id) {
    if(!id) return false;
    var arr = load();
    if(arr.indexOf(id) !== -1) return true;
    if(arr.length >= MAX) return false;
    arr.push(id);
    save(arr);
    markCustom();
    renderBar();
    return true;
  }
  function unpin(id) {
    var arr = load().filter(function(x) { return x !== id; });
    save(arr);
    markCustom();
    renderBar();
  }
  function toggle(id) {
    if(!id) return false;
    if(isPinned(id)) { unpin(id); return false; }
    return pin(id);
  }
  function updatePinBtn() {
    var btn = document.getElementById('btn-pin-preset');
    if(!btn) return;
    var cur = App.Presets ? App.Presets.detectPreset() : '';
    var pinned = isPinned(cur);
    btn.textContent = pinned ? '★' : '☆';
    btn.classList.toggle('pinned', pinned);
    btn.disabled = !cur || (App.Session && App.Session.isActive());
    btn.title = cur ? (pinned ? 'Unpin from home chips' : 'Pin to home chips (max 4)') : 'Save preset first to pin';
  }
  function renderBar() {
    var bar = document.getElementById('favorite-chips-bar');
    updatePinBtn();
    if(!bar) return;
    var st = (App.Session && App.Session.getState) ? App.Session.getState() : STATES.IDLE;
    bar.classList.toggle('hidden', st !== STATES.IDLE);
    var favs = load();
    var activeId = App.Presets ? App.Presets.detectPreset() : '';
    bar.innerHTML = '';
    favs.forEach(function(id) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fav-chip';
      var isMatch = (id === activeId);
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
      btn.setAttribute('data-fav-id', id);
      var label = App.Presets ? App.Presets.getLabelFor(id) : id;
      var starSpan = document.createElement('span');
      starSpan.className = 'fav-chip-star';
      starSpan.setAttribute('aria-hidden', 'true');
      starSpan.textContent = id.indexOf('r:') === 0 ? '⛓' : '★';
      var lblSpan = document.createElement('span');
      lblSpan.textContent = label;
      btn.appendChild(starSpan);
      btn.appendChild(lblSpan);
      btn.addEventListener('click', function() {
        if(App.Session && App.Session.isActive()) return;
        if(App.Presets && App.Presets.apply) App.Presets.apply(id);
        if(App.Presets && App.Presets.updateSelect) App.Presets.updateSelect();
        if(App.UI && App.UI.render) App.UI.render(STATES.IDLE);
      });
      bar.appendChild(btn);
    });
  }
  function init() {
    var pinBtn = document.getElementById('btn-pin-preset');
    if(pinBtn) {
      pinBtn.addEventListener('click', function() {
        var cur = App.Presets ? App.Presets.detectPreset() : '';
        if(!cur) return;
        if(!isPinned(cur) && load().length >= MAX) {
          var toast = document.getElementById('copy-toast');
          if(toast) {
            toast.textContent = 'Max 4 favorites pinned — unpin one first';
            toast.classList.remove('hidden');
            setTimeout(function() { toast.classList.add('hidden'); toast.textContent = 'Copied summary to clipboard!'; }, 2200);
          }
          return;
        }
        toggle(cur);
      });
    }
    renderBar();
  }
  return { init: init, load: load, save: save, isPinned: isPinned, pin: pin, unpin: unpin, toggle: toggle, renderBar: renderBar, applyLensDefaults: applyLensDefaults, isCustom: isCustom };
})();

/* ======== App.Lens (Focus Lens Persona Curation) ======== */
App.Lens = (function() {
  var LENS_DEFS = {
    all: { id: 'all', label: 'All-in-One', icon: '✨', defaultLibTab: 'quick', desc: 'Balanced view of every protocol and tool' },
    calm: { id: 'calm', label: 'Calm & Sleep', icon: '🌊', defaultLibTab: 'calm', desc: 'Prioritizes relaxation, HRV, and sleep wind-downs' },
    athletic: { id: 'athletic', label: 'Athletic & Mastery', icon: '🫁', defaultLibTab: 'energy', desc: 'Highlights retention holds, BOLT & apnea tables' },
    adhd: { id: 'adhd', label: 'ADHD & Focus', icon: '⚡', defaultLibTab: 'quick', desc: 'Leads with Quick Resets, Time-Timer & Focus Bridge' }
  };

  function get() {
    var cur = App.Config ? App.Config.get('focusLens') : 'all';
    return LENS_DEFS[cur] ? cur : 'all';
  }
  function getDef(lens) {
    return LENS_DEFS[lens || get()] || LENS_DEFS.all;
  }
  function getDefaultLibTab() {
    return getDef(get()).defaultLibTab;
  }
  function syncUI() {
    var cur = get();
    if(document.documentElement) {
      document.documentElement.setAttribute('data-lens', cur);
    }
    var sel = document.getElementById('cfg-focus-lens');
    if(sel) sel.value = cur;
    ['all', 'calm', 'athletic', 'adhd'].forEach(function(k) {
      var btn = document.getElementById('lens-btn-' + k);
      if(btn) {
        var active = (k === cur);
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    });
    if(document.querySelectorAll) {
      document.querySelectorAll('.lens-pill-btn[data-lens]').forEach(function(btn) {
        var active = (btn.getAttribute('data-lens') === cur);
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
  }
  function set(lens, opts) {
    opts = opts || {};
    var next = LENS_DEFS[lens] ? lens : 'all';
    if(App.Config) {
      App.Config.set('focusLens', next);
      if(!opts.skipSave) App.Config.save();
    }
    syncUI();
    if(opts.applyFavorites !== false && App.Favorites && App.Favorites.applyLensDefaults) {
      App.Favorites.applyLensDefaults(next, !!opts.forceFavorites);
    }
    if(App.SettingsDrawer && App.SettingsDrawer.syncDisclosures) {
      App.SettingsDrawer.syncDisclosures();
    }
    if(App.SettingsDrawer && App.SettingsDrawer.updatePresetBadge) {
      App.SettingsDrawer.updatePresetBadge();
    }
    return next;
  }
  function init() {
    syncUI();
  }
  return { init: init, get: get, getDef: getDef, getAll: function() { return LENS_DEFS; }, getDefaultLibTab: getDefaultLibTab, set: set, syncUI: syncUI };
})();

/* ======== App.Routines (F2) ======== */
App.Routines = (function() {
  var SK = 'whm_routines';
  var ACTIVE_SK = 'whm_active_routine';
  var BUILTIN = {
    'r:morning_charge': {
      id: 'r:morning_charge',
      name: 'Morning Awakening',
      bridgeSec: 5,
      builtin: true,
      stages: [
        { preset: 'energize',    rounds: 2, breathsPerRound: 25, holdStartTime: 45 },
        { preset: 'kapalabhati', rounds: 2, breathsPerRound: 35, holdStartTime: 45 },
        { preset: 'coherent',    rounds: 1, breathsPerRound: 25, holdStartTime: 0  }
      ]
    },
    'r:deep_reset': {
      id: 'r:deep_reset',
      name: 'Stress Reset & Coherence',
      bridgeSec: 5,
      builtin: true,
      stages: [
        { preset: 'physio_sigh',   rounds: 1, breathsPerRound: 10, holdStartTime: 0 },
        { preset: 'nadi_shodhana', rounds: 1, breathsPerRound: 16, holdStartTime: 0 },
        { preset: 'coherent',      rounds: 1, breathsPerRound: 30, holdStartTime: 0 }
      ]
    },
    'r:evening_slumber': {
      id: 'r:evening_slumber',
      name: 'Deep Evening Downshift',
      bridgeSec: 5,
      builtin: true,
      stages: [
        { preset: 'nadi_shodhana',  rounds: 1, breathsPerRound: 12, holdStartTime: 0 },
        { preset: 'bhramari',       rounds: 1, breathsPerRound: 10, holdStartTime: 0 },
        { preset: 'sleep_winddown', rounds: 1, breathsPerRound: 15, holdStartTime: 0 }
      ]
    },
    'r:adhd_ignition': {
      id: 'r:adhd_ignition',
      name: 'Task Ignition (2m)',
      bridgeSec: 3,
      builtin: true,
      stages: [
        { preset: 'adhd_fog_lift',  rounds: 1, breathsPerRound: 18, holdStartTime: 0 },
        { preset: 'adhd_micro_box', rounds: 1, breathsPerRound: 4,  holdStartTime: 0 }
      ]
    },
    'r:adhd_rumination': {
      id: 'r:adhd_rumination',
      name: 'Rumination Breaker (2m)',
      bridgeSec: 3,
      builtin: true,
      stages: [
        { preset: 'bhramari', rounds: 1, breathsPerRound: 6, holdStartTime: 0 },
        { preset: 'coherent', rounds: 1, breathsPerRound: 6, holdStartTime: 0 }
      ]
    },
    'r:adhd_task_switch': {
      id: 'r:adhd_task_switch',
      name: 'Task-Switch Reset (2m)',
      bridgeSec: 3,
      builtin: true,
      stages: [
        { preset: 'adhd_sos', rounds: 1, breathsPerRound: 4, holdStartTime: 0 },
        { preset: 'coherent', rounds: 1, breathsPerRound: 8, holdStartTime: 0 }
      ]
    }
  };
  var activeId = null;
  var draft = { id: '', name: 'Custom Flow', bridgeSec: 5, stages: [
    { preset: 'pranayama', rounds: 2, breathsPerRound: 25, holdStartTime: 45 },
    { preset: 'coherent',  rounds: 1, breathsPerRound: 20, holdStartTime: 0  }
  ]};

  function loadCustom() {
    try { return JSON.parse(localStorage.getItem(SK)) || {}; } catch(e) { return {}; }
  }
  function saveCustomMap(m) {
    try { localStorage.setItem(SK, JSON.stringify(m)); } catch(e) {}
  }
  function get(id) {
    if(!id) return null;
    if(BUILTIN[id]) return BUILTIN[id];
    var custom = loadCustom();
    return custom[id] || null;
  }
  function getAll() {
    var out = [];
    Object.keys(BUILTIN).forEach(function(k) { out.push(BUILTIN[k]); });
    var custom = loadCustom();
    Object.keys(custom).sort().forEach(function(k) { out.push(custom[k]); });
    return out;
  }
  function getActive() {
    return activeId ? get(activeId) : null;
  }
  function activate(id) {
    var r = get(id);
    if(!r || !r.stages || !r.stages.length) return false;
    activeId = r.id;
    try { localStorage.setItem(ACTIVE_SK, activeId); } catch(e) {}
    draft = JSON.parse(JSON.stringify(r));
    renderBuilderUI();
    if(App.Presets && App.Presets.updateSelect) App.Presets.updateSelect();
    if(App.UI && App.UI.refreshIdleTitle) App.UI.refreshIdleTitle();
    return true;
  }
  function clearActive(silent) {
    activeId = null;
    try { localStorage.removeItem(ACTIVE_SK); } catch(e) {}
    updateStatusText();
    if(!silent && App.Presets && App.Presets.updateSelect) App.Presets.updateSelect();
  }
  function saveCustom(obj) {
    if(!obj || !Array.isArray(obj.stages) || obj.stages.length < 2) return null;
    var cleanName = String(obj.name || '').trim().slice(0, 28) || 'Custom Routine';
    var id = (obj.id && obj.id.indexOf('r:c_') === 0)
      ? obj.id
      : ('r:c_' + cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') + '_' + (Date.now() % 10000));
    var entry = {
      id: id,
      name: cleanName,
      bridgeSec: Math.max(3, Math.min(10, Number(obj.bridgeSec) || 5)),
      builtin: false,
      stages: obj.stages.slice(0, 6).map(function(st) {
        return {
          preset: st.preset || 'pranayama',
          rounds: Math.max(1, Math.min(10, Number(st.rounds) || 1)),
          breathsPerRound: Math.max(1, Math.min(5000, Number(st.breathsPerRound) || 20)),
          holdStartTime: Math.max(0, Math.min(600, Number(st.holdStartTime) || 0))
        };
      })
    };
    var m = loadCustom();
    m[id] = entry;
    saveCustomMap(m);
    rebuildSelectOptions();
    activate(id);
    return entry;
  }
  function deleteCustom(id) {
    if(!id || BUILTIN[id]) return;
    var m = loadCustom();
    delete m[id];
    saveCustomMap(m);
    if(activeId === id) clearActive(true);
    if(App.Favorites && App.Favorites.unpin) App.Favorites.unpin(id);
    rebuildSelectOptions();
    draft = JSON.parse(JSON.stringify(BUILTIN['r:deep_reset']));
    renderBuilderUI();
    if(App.Presets && App.Presets.updateSelect) App.Presets.updateSelect();
  }
  function estimateSeconds(routine) {
    var r = routine || getActive();
    if(!r || !r.stages) return 0;
    var total = GET_READY_DUR;
    r.stages.forEach(function(st, idx) {
      var p = (App.Presets && App.Presets.getPreset) ? App.Presets.getPreset(st.preset) : null;
      var inh = p ? p.inhaleDuration : 2;
      var exh = p ? p.exhaleDuration : 2;
      var pi  = p ? p.pauseAfterInhale : 0;
      var pe  = p ? p.pauseAfterExhale : 0;
      var hIncr = p ? p.holdIncrement : 0;
      var rec = p ? p.recoveryHold : 15;
      var rounds = st.rounds || 1;
      var breaths = st.breathsPerRound || 20;
      var holdBase = st.holdStartTime !== undefined ? st.holdStartTime : (p ? p.holdStartTime : 0);
      for(var k = 1; k <= rounds; k++) {
        total += breaths * (inh + exh + pi + pe);
        var ht = holdBase > 0 ? (holdBase + (k - 1) * hIncr) : 0;
        if(ht > 0) total += ht + 2 * RECOVERY_BREATH_DUR + rec;
        if(k < rounds) total += ROUND_SUMMARY_DUR;
      }
      if(idx < r.stages.length - 1) total += (r.bridgeSec || 5);
    });
    return total;
  }
  function updateStatusText() {
    var el = document.getElementById('routine-active-status');
    if(!el) return;
    var act = getActive();
    if(act) {
      var mins = Math.max(1, Math.round(estimateSeconds(act) / 60));
      el.textContent = 'Active: ' + act.name + ' (' + act.stages.length + ' stages · ~' + mins + 'm)';
    } else {
      el.textContent = 'No routine active — select or build 2–6 chained protocols';
    }
  }
  function rebuildSelectOptions() {
    var all = getAll();
    var og = document.getElementById('cfg-preset-routines');
    if(og) {
      og.innerHTML = '';
      all.forEach(function(r) {
        var o = document.createElement('option');
        o.value = r.id;
        o.textContent = 'Routine: ' + r.name;
        og.appendChild(o);
      });
    }
    var rSel = document.getElementById('routine-select');
    if(rSel) {
      rSel.innerHTML = '';
      all.forEach(function(r) {
        var o = document.createElement('option');
        o.value = r.id;
        o.textContent = (r.builtin ? '★ ' : '') + r.name + ' (' + r.stages.length + ' stages)';
        rSel.appendChild(o);
      });
      if(draft && draft.id && get(draft.id)) rSel.value = draft.id;
    }
  }
  function renderBuilderUI() {
    var rSel = document.getElementById('routine-select');
    var nameInp = document.getElementById('routine-name-input');
    var bridgeSel = document.getElementById('routine-bridge-sec');
    var listEl = document.getElementById('routine-stages-list');
    var delBtn = document.getElementById('btn-routine-delete');
    var pinBtn = document.getElementById('btn-routine-pin');
    var chainEl = document.getElementById('routine-chain-preview');
    updateStatusText();
    if(chainEl) {
      if(draft && Array.isArray(draft.stages) && draft.stages.length) {
        var minsEst = Math.max(1, Math.round(estimateSeconds(draft) / 60));
        chainEl.textContent = draft.stages.map(function(st) {
          var lbl = App.Presets ? App.Presets.getLabelFor(st.preset) : st.preset;
          return lbl + ' (' + (st.rounds || 1) + 'r)';
        }).join(' → ') + ' · ~' + minsEst + 'm';
      } else {
        chainEl.textContent = '';
      }
    }
    if(rSel && draft.id && get(draft.id)) rSel.value = draft.id;
    if(nameInp) nameInp.value = draft.name || '';
    if(bridgeSel) bridgeSel.value = String(draft.bridgeSec || 5);
    if(delBtn) delBtn.classList.toggle('hidden', !draft.id || !!BUILTIN[draft.id]);
    if(pinBtn && App.Favorites) {
      var isP = draft.id && App.Favorites.isPinned(draft.id);
      pinBtn.textContent = isP ? '★ Pinned' : '☆ Pin';
    }
    if(!listEl) return;
    listEl.innerHTML = '';
    var presetIds = App.Presets ? App.Presets.getAllBuiltInIds() : ['pranayama','coherent','physio_sigh','nadi_shodhana'];
    draft.stages.forEach(function(st, idx) {
      var row = document.createElement('div');
      row.className = 'routine-stage-row';
      var head = document.createElement('div');
      head.className = 'routine-stage-head';
      var num = document.createElement('span');
      num.className = 'routine-stage-num';
      num.textContent = 'Stage ' + (idx + 1);
      var btns = document.createElement('div');
      btns.className = 'routine-stage-btns';
      function mkBtn(txt, title, fn) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'icon-btn'; b.style.width = '26px'; b.style.height = '26px';
        b.textContent = txt; b.title = title;
        b.addEventListener('click', fn);
        return b;
      }
      if(idx > 0) btns.appendChild(mkBtn('↑', 'Move up', function() {
        var tmp = draft.stages[idx-1]; draft.stages[idx-1] = draft.stages[idx]; draft.stages[idx] = tmp; renderBuilderUI();
      }));
      if(idx < draft.stages.length - 1) btns.appendChild(mkBtn('↓', 'Move down', function() {
        var tmp = draft.stages[idx+1]; draft.stages[idx+1] = draft.stages[idx]; draft.stages[idx] = tmp; renderBuilderUI();
      }));
      if(draft.stages.length > 2) btns.appendChild(mkBtn('×', 'Remove stage', function() {
        draft.stages.splice(idx, 1); renderBuilderUI();
      }));
      head.appendChild(num); head.appendChild(btns);
      row.appendChild(head);

      var sel = document.createElement('select');
      presetIds.forEach(function(pid) {
        var o = document.createElement('option');
        o.value = pid;
        o.textContent = App.Presets ? App.Presets.getLabelFor(pid) : pid;
        sel.appendChild(o);
      });
      sel.value = st.preset;
      sel.addEventListener('change', function() {
        st.preset = sel.value;
        var p = App.Presets && App.Presets.getPreset(st.preset);
        if(p) {
          st.rounds = p.rounds; st.breathsPerRound = p.breathsPerRound; st.holdStartTime = p.holdStartTime;
        }
        renderBuilderUI();
      });
      row.appendChild(sel);

      var grid = document.createElement('div');
      grid.className = 'routine-stage-grid';
      function mkField(lbl, key, min, max) {
        var wrap = document.createElement('label');
        wrap.className = 'routine-mini-field';
        wrap.textContent = lbl;
        var inp = document.createElement('input');
        inp.type = 'number'; inp.min = String(min); inp.max = String(max); inp.value = String(st[key]);
        inp.addEventListener('change', function() {
          st[key] = Math.max(min, Math.min(max, Number(inp.value) || min));
        });
        wrap.appendChild(inp);
        return wrap;
      }
      grid.appendChild(mkField('Rounds', 'rounds', 1, 10));
      grid.appendChild(mkField('Breaths', 'breathsPerRound', 1, 5000));
      grid.appendChild(mkField('Hold (s)', 'holdStartTime', 0, 600));
      row.appendChild(grid);
      listEl.appendChild(row);
    });
  }
  function init() {
    try {
      var savedAct = localStorage.getItem(ACTIVE_SK);
      if(savedAct && get(savedAct)) activeId = savedAct;
    } catch(e) {}
    var seed = getActive() || BUILTIN['r:deep_reset'];
    draft = JSON.parse(JSON.stringify(seed));
    rebuildSelectOptions();
    renderBuilderUI();

    var rSel = document.getElementById('routine-select');
    if(rSel) rSel.addEventListener('change', function() {
      var r = get(rSel.value);
      if(r) { draft = JSON.parse(JSON.stringify(r)); renderBuilderUI(); }
    });
    var nameInp = document.getElementById('routine-name-input');
    if(nameInp) nameInp.addEventListener('input', function() { draft.name = nameInp.value; });
    var bridgeSel = document.getElementById('routine-bridge-sec');
    if(bridgeSel) bridgeSel.addEventListener('change', function() { draft.bridgeSec = Number(bridgeSel.value) || 5; });
    var addBtn = document.getElementById('btn-routine-add-stage');
    if(addBtn) addBtn.addEventListener('click', function() {
      if(draft.stages.length >= 6) return;
      draft.stages.push({ preset: 'coherent', rounds: 1, breathsPerRound: 20, holdStartTime: 0 });
      renderBuilderUI();
    });
    var saveBtn = document.getElementById('btn-routine-save');
    if(saveBtn) saveBtn.addEventListener('click', function() {
      if(BUILTIN[draft.id]) draft.id = '';
      saveCustom(draft);
    });
    var delBtn = document.getElementById('btn-routine-delete');
    if(delBtn) delBtn.addEventListener('click', function() {
      if(draft.id && !BUILTIN[draft.id]) deleteCustom(draft.id);
    });
    function isDraftModifiedFromBuiltin(d) {
      var orig = d && d.id ? BUILTIN[d.id] : null;
      if(!orig) return false;
      if((String(d.name || '').trim() || '') !== orig.name) return true;
      if((Number(d.bridgeSec) || 5) !== (orig.bridgeSec || 5)) return true;
      if(!Array.isArray(d.stages) || d.stages.length !== orig.stages.length) return true;
      for(var i = 0; i < orig.stages.length; i++) {
        var a = d.stages[i], b = orig.stages[i];
        if(a.preset !== b.preset || Number(a.rounds) !== Number(b.rounds) ||
           Number(a.breathsPerRound) !== Number(b.breathsPerRound) ||
           Number(a.holdStartTime) !== Number(b.holdStartTime)) {
          return true;
        }
      }
      return false;
    }
    var useBtn = document.getElementById('btn-routine-use');
    if(useBtn) useBtn.addEventListener('click', function() {
      var targetId = draft.id && get(draft.id) ? draft.id : null;
      if(targetId && BUILTIN[targetId]) {
        if(isDraftModifiedFromBuiltin(draft)) {
          var origName = BUILTIN[targetId].name;
          draft.id = '';
          if(!draft.name || draft.name.trim() === origName) {
            draft.name = (origName.slice(0, 19) + ' (Custom)').slice(0, 28);
          }
          var savedMod = saveCustom(draft);
          targetId = savedMod && savedMod.id;
        }
      } else {
        var saved = saveCustom(draft);
        targetId = saved && saved.id;
      }
      if(targetId) activate(targetId);
    });
    var pinBtn = document.getElementById('btn-routine-pin');
    if(pinBtn) pinBtn.addEventListener('click', function() {
      if(!draft.id || !get(draft.id)) {
        var saved = saveCustom(draft);
        if(saved) draft.id = saved.id;
      }
      if(draft.id && App.Favorites) {
        App.Favorites.toggle(draft.id);
        renderBuilderUI();
      }
    });
  }
  return {
    init: init, get: get, getAll: getAll, getActive: getActive,
    activate: activate, clearActive: clearActive,
    saveCustom: saveCustom, deleteCustom: deleteCustom,
    estimateSeconds: estimateSeconds, rebuildSelectOptions: rebuildSelectOptions,
    renderBuilderUI: renderBuilderUI
  };
})();

/* ======== App.Theme ======== */
App.Theme = (function() {
  var SK = 'pranayama_theme';
  var ORDER = ['dark', 'oled'];
  var LABELS = { dark: 'OLED black', oled: 'dark' };
  var current = 'dark';
  var currentPalette = 'ocean';
  var btn, icons = {};

  var PALETTE_MAP = {
    ocean:      { IN:'#22D3EE', EX:'#0E7490', HOLD:'#F59E0B', REC:'#A78BFA', COMP:'#34D399', PAUSE:'#F472B6' },
    ember:      { IN:'#FB923C', EX:'#C2410C', HOLD:'#FBBF24', REC:'#F472B6', COMP:'#34D399', PAUSE:'#FB7185' },
    forest:     { IN:'#34D399', EX:'#047857', HOLD:'#FBBF24', REC:'#38BDF8', COMP:'#A3E635', PAUSE:'#2DD4BF' },
    amethyst:   { IN:'#C084FC', EX:'#7E22CE', HOLD:'#F472B6', REC:'#60A5FA', COMP:'#34D399', PAUSE:'#E879F9' },
    monochrome: { IN:'#E2E8F0', EX:'#64748B', HOLD:'#CBD5E1', REC:'#94A3B8', COMP:'#F8FAFC', PAUSE:'#94A3B8' }
  };

  function syncColors() {
    var m = PALETTE_MAP[currentPalette] || PALETTE_MAP.ocean;
    COLORS.BREATHING_IN = m.IN;
    COLORS.BOLT_PREP = m.IN;
    COLORS.BREATHING_OUT = m.EX;
    COLORS.HOLD = m.HOLD;
    COLORS.BOLT_HOLD = m.HOLD;
    COLORS.RECOVERY_IN = m.REC;
    COLORS.RECOVERY_HOLD = m.REC;
    COLORS.RECOVERY_OUT = m.REC;
    COLORS.STAGE_TRANSITION = m.REC;
    COLORS.ROUND_COMPLETE = m.COMP;
    COLORS.SESSION_COMPLETE = m.COMP;
    COLORS.PAUSE_AFTER_INHALE = m.PAUSE;
    COLORS.PAUSE_AFTER_EXHALE = m.PAUSE;
    COLORS.PAUSED = m.PAUSE;
  }

  function applyPalette(pal, skipRender) {
    currentPalette = PALETTE_MAP[pal] ? pal : 'ocean';
    if(currentPalette === 'ocean') {
      document.documentElement.removeAttribute('data-palette');
    } else {
      document.documentElement.setAttribute('data-palette', currentPalette);
    }
    if(App.Config && App.Config.get('palette') !== currentPalette) {
      App.Config.set('palette', currentPalette);
      App.Config.save();
    }
    syncColors();
    if(!skipRender && App.UI && App.UI.render && App.Session) {
      App.UI.render(App.Session.getState(), { resuming: true });
    }
  }

  function apply(theme) {
    current = (theme === 'oled') ? 'oled' : 'dark';
    if(current === 'dark') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', current);
    }
    syncColors();
    updateToggle();
  }

  function updateToggle() {
    if(!btn) return;
    icons.dark = icons.dark || document.getElementById('theme-icon-moon');
    icons.oled = icons.oled || document.getElementById('theme-icon-oled');
    ORDER.forEach(function(t) {
      if(icons[t]) icons[t].classList.toggle('hidden', t !== current);
    });
    btn.setAttribute('aria-label', 'Switch to ' + LABELS[current] + ' mode');
  }

  /* Night OLED: from 21:00 to 07:00 switch to OLED black automatically
     (config nightOled). A manual toggle wins until the night window ends. */
  var base = 'dark', override = false, autoActive = false;

  function isNight() {
    var h = new Date().getHours();
    return h >= 21 || h < 7;
  }
  function autoCheck() {
    if(!isNight()) override = false;
    var want = App.Config.get('nightOled') === 'on' && isNight() && !override;
    if(want && current !== 'oled') { apply('oled'); autoActive = true; }
    else if(!want && autoActive) { autoActive = false; apply(base); }
  }

  function toggle() {
    var next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length];
    base = next;
    override = isNight();
    autoActive = false;
    apply(next);
    try { localStorage.setItem(SK, next); } catch(e) {}
  }

  function applyLowStim(val) {
    var on = (val === 'on');
    if(on) {
      document.documentElement.setAttribute('data-low-stim', 'on');
    } else {
      document.documentElement.removeAttribute('data-low-stim');
    }
    if(App.Liquid && App.Liquid.setLowStim) {
      var gStyle = App.Config ? App.Config.get('guideStyle') : 'orb';
      App.Liquid.setLowStim(on || gStyle === 'minimal');
    }
  }

  function init() {
    btn = document.getElementById('theme-toggle');
    var stored = null;
    try { stored = localStorage.getItem(SK); } catch(e) {}
    if(stored === 'oled') {
      current = 'oled';
    } else {
      current = 'dark';
      if(stored === 'light') {
        try { localStorage.setItem(SK, 'dark'); } catch(e) {}
      }
    }
    base = current;
    applyPalette(App.Config ? App.Config.get('palette') : 'ocean', true);
    applyLowStim(App.Config ? App.Config.get('lowStim') : 'off');
    apply(current);
    // Enable transitions after initial render
    setTimeout(function() { document.documentElement.classList.add('theme-ready'); }, 0);
    // Bind toggle
    if(btn) btn.addEventListener('click', toggle);
    autoCheck();
    setInterval(autoCheck, 60000);
  }

  return { init: init, toggle: toggle, apply: apply, applyPalette: applyPalette,
           applyLowStim: applyLowStim,
           get: function() { return current; }, getPalette: function() { return currentPalette; },
           autoCheck: autoCheck };
})();

/* ======== App.Audio ======== */
App.Audio = (function() {
  var ctx = null;
  var masterMuted = false;
  var limiter = null;

  function resume() {
    if(ctx && ctx.state === 'suspended') {
      try { ctx.resume(); } catch(e) {}
    }
  }

  function init() {
    if(ctx) {
      resume();
      return;
    }
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtx({ latencyHint: 'interactive' });
      resume();
    } catch(e) {
      try { ctx = new (window.AudioContext||window.webkitAudioContext)(); } catch(e2) { ctx=null; }
    }
    if(ctx) {
      ensureLimiter();
      resume();
    }
  }

  function getCtx() {
    if(ctx && ctx.state === 'suspended') {
      try { ctx.resume(); } catch(e) {}
    }
    return ctx;
  }

  function ensureLimiter() {
    if(!ctx || limiter) return limiter;
    try {
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -2.5;
      comp.knee.value = 6.0;
      comp.ratio.value = 16.0;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      comp.connect(ctx.destination);
      limiter = comp;
    } catch(e) {
      limiter = ctx ? ctx.destination : null;
    }
    return limiter;
  }

  function getDestination() {
    if(!ctx) return null;
    return limiter || ensureLimiter() || ctx.destination;
  }

  function isMasterMuted() {
    return masterMuted || (App.Config && App.Config.get('masterMute') === 'on');
  }

  function setMasterMute(m) {
    masterMuted = !!m;
    if(App.Config) {
      App.Config.set('masterMute', masterMuted ? 'on' : 'off');
      App.Config.save();
    }
    if(App.Ambience && App.Ambience.applyVolume) App.Ambience.applyVolume();
    if(App.Voice && App.Voice.applyVolume) App.Voice.applyVolume();
  }

  function beep(freq, dur, t, vol, pan) {
    if(!ctx || isMasterMuted()) return;
    vol = (vol||0.3) * (App.Config.get('volCues') / 100);
    if(vol <= 0) return;
    try {
      var o=ctx.createOscillator(), g=ctx.createGain();
      o.connect(g);
      if(pan && typeof ctx.createStereoPanner === 'function') {
        var panner = ctx.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        g.connect(panner);
        panner.connect(getDestination());
      } else {
        g.connect(getDestination());
      }
      o.type='sine'; o.frequency.value=freq;
      t = Math.max(ctx.currentTime, t || ctx.currentTime);
      g.gain.setValueAtTime(0,t);
      g.gain.linearRampToValueAtTime(vol, t+0.01);
      g.gain.setValueAtTime(vol, Math.max(t+0.01, t+dur-0.015));
      g.gain.linearRampToValueAtTime(0, t+dur);
      o.start(t); o.stop(t+dur+0.01);
    } catch(e) {}
  }

  /* Resonant Tibetan singing bowl / meditative chime */
  function playSingingBowl(freq, dur) {
    if(!ctx || isMasterMuted()) return;
    resume();
    freq = freq || 280;
    dur = dur || 2.4;
    var t = Math.max(ctx.currentTime, ctx.currentTime + 0.005);
    var vol = 0.3 * (App.Config.get('volCues') / 100);
    if(vol <= 0) return;
    try {
      var dest = getDestination();
      // Fundamental partials with gentle chorusing/beating
      [freq, freq + 0.85].forEach(function(f) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol * 0.7, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(dest);
        o.start(t); o.stop(t + dur);
      });
      // High harmonic overtone shimmer
      var o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o2.type = 'sine'; o2.frequency.value = freq * 2.76;
      g2.gain.setValueAtTime(0, t);
      g2.gain.linearRampToValueAtTime(vol * 0.22, t + 0.02);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.65);
      o2.connect(g2); g2.connect(dest);
      o2.start(t); o2.stop(t + dur * 0.65);
    } catch(e) {}
  }

  return {
    init: init,
    getCtx: getCtx,
    getDestination: getDestination,
    resume: resume,
    isMasterMuted: isMasterMuted,
    setMasterMute: setMasterMute,
    playSingingBowl: playSingingBowl,
    playHoldStart: function() {
      if(!ctx) return; resume();
      playSingingBowl(320, 2.2);
    },
    playHoldEnd: function() {
      if(!ctx) return; resume();
      playSingingBowl(440, 2.0);
    },
    playRecoveryHoldEnd: function() {
      if(!ctx) return; resume();
      playSingingBowl(260, 2.4);
    },
    playSessionComplete: function() {
      if(!ctx) return; resume();
      var t=ctx.currentTime;
      beep(523,0.2,t,0.3); beep(659,0.2,t+0.28,0.3); beep(784,0.4,t+0.56,0.3);
      setTimeout(function() { playSingingBowl(528, 3.5); }, 650);
    },
    playBreathTick: function() {
      if(!ctx) return; resume(); beep(1000,0.04,ctx.currentTime,0.06);
    },
    playNostrilTick: function(pan) {
      if(!ctx) return; resume();
      var freq = pan < 0 ? 840 : (pan > 0 ? 1160 : 1000);
      beep(freq, 0.045, ctx.currentTime, 0.075, pan || 0);
    },
    playMilestoneChime: function() {
      playSingingBowl(350, 2.6);
    },
    playUrgeChime: function() {
      playSingingBowl(440, 1.8);
    },
    playGhostOvertaken: function() {
      playSingingBowl(520, 3.0);
    },
    playTargetReachedChime: function() {
      playSingingBowl(528, 2.5);
    }
  };
})();

/* ======== App.Voice ========
   Female neural TTS clips embedded as base64 MP3 (see docs/voice/ for
   sources + regeneration script). Priority clips decoded immediately,
   remaining clips decoded in smooth background batches to prevent audio buffer underruns. */
App.Voice = (function() {
  var buffers = {}, decodingStarted = false, current = null;
  var lastName = null, lastTime = 0, gain = null;
  var pendingCallbacks = {};

  function decodeClip(c, name, onDone) {
    if(buffers[name]) {
      if(onDone) onDone(buffers[name]);
      return;
    }
    if(typeof VOICE_CLIPS === 'undefined' || !VOICE_CLIPS[name]) return;
    if(!pendingCallbacks[name]) pendingCallbacks[name] = [];
    if(onDone) pendingCallbacks[name].push(onDone);
    if(pendingCallbacks[name].length > 1) return;

    try {
      var bin = atob(VOICE_CLIPS[name]);
      var arr = new Uint8Array(bin.length);
      for(var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      c.decodeAudioData(arr.buffer, function(buf) {
        buffers[name] = buf;
        var cbs = pendingCallbacks[name] || [];
        delete pendingCallbacks[name];
        cbs.forEach(function(fn) { try { fn(buf); } catch(e) {} });
      }, function() {
        delete pendingCallbacks[name];
      });
    } catch(e) {
      delete pendingCallbacks[name];
    }
  }

  function init() {
    var c = App.Audio.getCtx();
    if(!c || decodingStarted) return;
    decodingStarted = true;
    gain = c.createGain();
    gain.gain.value = 0.9;
    var dest = (App.Audio.getDestination && App.Audio.getDestination()) || c.destination;
    gain.connect(dest);

    // 1. Decode immediate cues first (countdown + first breath)
    var immediate = ['getReady', 'breatheIn', 'breatheOut', 'pause'];
    immediate.forEach(function(name) {
      decodeClip(c, name);
    });

    // 2. Decode remaining clips in small background batches to avoid audio thread stalls
    setTimeout(function() {
      var remaining = Object.keys(VOICE_CLIPS).filter(function(k) { return immediate.indexOf(k) === -1; });
      var idx = 0;
      function decodeNextBatch() {
        if(!c || idx >= remaining.length) return;
        var batch = remaining.slice(idx, idx + 2);
        idx += 2;
        batch.forEach(function(name) { decodeClip(c, name); });
        if(idx < remaining.length) {
          setTimeout(decodeNextBatch, 80);
        }
      }
      decodeNextBatch();
    }, 350);
  }

  function applyVolume() {
    if(!gain) return;
    gain.gain.value = (App.Audio && App.Audio.isMasterMuted()) ? 0 : (App.Config.get('volVoice') / 100);
  }

  function playBuffer(c, buf, name) {
    if(App.Audio && App.Audio.isMasterMuted()) return;
    gain.gain.value = App.Config.get('volVoice') / 100;
    var now = c.currentTime;
    if(name === lastName && (now - lastTime) < 0.3) return;
    if(current) { try { current.stop(); } catch(e) {} }
    try {
      var src = c.createBufferSource();
      src.buffer = buf;
      src.connect(gain);
      var startT = Math.max(c.currentTime, now + 0.005);
      src.start(startT);
      src.onended = function() { if(current === src) current = null; };
      current = src;
      lastName = name; lastTime = now;
    } catch(e) {}
  }

  var SPEECH_FALLBACK = {
    breatheIn:'Breathe in', breatheOut:'Breathe out', lastBreath:'Last breath',
    threeBreathsLeft:'Three breaths left', hold:'Hold your breath', recoveryIn:'Breathe in deeply',
    recoveryOut:'Let it go', roundComplete:'Round complete', wellDone:'Well done',
    getReady:'Get ready', ten:'Ten', twenty:'Twenty', pause:'Pause', newRecord:'New record',
    inhaleLeft:'Inhale left', exhaleRight:'Exhale right', inhaleRight:'Inhale right',
    exhaleLeft:'Exhale left', humOut:'Hum out', nextStage:'Next stage'
  };

  function speakFallback(name) {
    if(typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
    var txt = SPEECH_FALLBACK[name];
    if(!txt) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(txt);
      u.rate = 0.88;
      u.volume = Math.max(0, Math.min(1, App.Config.get('volVoice') / 100));
      window.speechSynthesis.speak(u);
    } catch(e) {}
  }

  function speak(name) {
    if(App.Config.get('voiceMode') === 'off') return;
    if(App.Audio && App.Audio.isMasterMuted()) return;
    var c = App.Audio.getCtx();
    if(!c) { speakFallback(name); return; }
    App.Audio.resume();
    if(buffers[name]) {
      playBuffer(c, buffers[name], name);
    } else if(typeof VOICE_CLIPS !== 'undefined' && VOICE_CLIPS[name]) {
      decodeClip(c, name, function(buf) {
        playBuffer(c, buf, name);
      });
    } else {
      speakFallback(name);
    }
  }

  return { init:init, speak:speak, applyVolume:applyVolume };
})();

/* ======== App.Haptics ======== */
App.Haptics = (function() {
  function mode() {
    return App.Config ? App.Config.get('vibration') : 'off';
  }
  function buzz(pattern) {
    var m = mode();
    if(m !== 'on' && m !== 'pocket') return;
    if(!navigator.vibrate) return;
    try { navigator.vibrate(pattern); } catch(e) {}
  }
  return {
    tick:       function() { buzz(15); },
    inhale:     function() { buzz(mode() === 'pocket' ? [20,45,30,45,45] : 35); },
    exhale:     function() { buzz(mode() === 'pocket' ? [45,45,25,45,15] : [12,30,12]); },
    pause:      function() { buzz(mode() === 'pocket' ? [18,35,18] : 15); },
    sip:        function() { buzz(mode() === 'pocket' ? [15,25,30] : 18); },
    halfway:    function() { buzz(mode() === 'pocket' ? [25,60,25] : 22); },
    focusNudge: function() { buzz([20,50,35,70,50]); },
    holdStart:  function() { buzz([80,60,80]); },
    holdEnd:    function() { buzz([60,50,60,50,60]); },
    complete:   function() { buzz([100,80,100,80,220]); }
  };
})();

/* ======== App.Ambience ========
   Generated soundscape (WebAudio, no assets): filtered brown noise
   ("ocean") + a soft two-tone pad. The filter opens with the inhale
   and closes with the exhale; everything calms during holds. */
App.Ambience = (function() {
  /* up to two scenes play in parallel (Ambience + Ambience 2), each with its
     own volume, mixed into one master used for fades and ducking */
  var master = null, scenes = [], running = false, runningKey = null;
  var MASTER = 1.0;

  function slotVol(slot) {
    if(App.Audio && App.Audio.isMasterMuted()) return 0;
    return App.Config.get(slot === 0 ? 'volAmbience' : 'volAmbience2') / 100;
  }

  var NATURE_TRACKS = {
    ocean:    './music/ocean.mp3',
    rain:     './music/rain.mp3',
    stream:   './music/stream.mp3',
    forest:   './music/forest.mp3',
    fire:     './music/fire.mp3',
    wind:     './music/wind.mp3',
    bowls:    './music/singing-bowls.mp3',
    theta:    './music/theta-drone.mp3',
    harmonic: './music/harmonic-pad.mp3',
    delta:    './music/velvet-noise.mp3'
  };
  var PROCEDURAL_NOISE = { brown:true, pink:true, green:true };
  var natureBuffers = {};
  var loadingBuffers = {};
  var rawBuffers = {};
  var pendingNatureCallbacks = {};
  var pulseNodes = null;
  var bilateralNodes = null;

  function earlyFetch(forceWarm) {
    if(typeof App === 'undefined' || !App.Config) return;
    if(typeof navigator !== 'undefined' && navigator.connection && navigator.connection.saveData) return;
    var t1 = App.Config.get('ambience'), t2 = App.Config.get('ambience2');
    var selected = [];
    [t1, t2].forEach(function(t) {
      if(NATURE_TRACKS[t] && selected.indexOf(t) === -1) selected.push(t);
    });

    function fetchOne(type) {
      if(!NATURE_TRACKS[type] || (!forceWarm && (rawBuffers[type] || natureBuffers[type]))) return Promise.resolve();
      return fetch(NATURE_TRACKS[type])
        .then(function(res) { if(res.ok) return res.arrayBuffer(); })
        .then(function(arr) { if(arr && !rawBuffers[type] && !natureBuffers[type]) rawBuffers[type] = arr; })
        .catch(function() {});
    }
    function fetchMusicUrl(u) {
      return fetch(u).then(function(res) { if(res.ok) return res.arrayBuffer(); }).catch(function() {});
    }

    if(selected.length) {
      Promise.all(selected.map(fetchOne));
    }
    if(IS_MUSIC[t1]) {
      ['./music/active-flow.mp3', './music/deep-retention.mp3'].forEach(fetchMusicUrl);
    }
  }

  function preloadNatureBuffer(c, type, onReady) {
    if(!NATURE_TRACKS[type]) return;
    if(natureBuffers[type]) {
      if(onReady) onReady(natureBuffers[type]);
      return;
    }
    if(!pendingNatureCallbacks[type]) pendingNatureCallbacks[type] = [];
    if(onReady) pendingNatureCallbacks[type].push(onReady);

    if(loadingBuffers[type]) return;
    loadingBuffers[type] = true;

    function dispatchReady(buf) {
      natureBuffers[type] = buf;
      delete rawBuffers[type];
      loadingBuffers[type] = false;
      var cbs = pendingNatureCallbacks[type] || [];
      pendingNatureCallbacks[type] = [];
      cbs.forEach(function(cb) {
        try { cb(buf); } catch(e) {}
      });
    }

    function dispatchError() {
      loadingBuffers[type] = false;
      pendingNatureCallbacks[type] = [];
    }

    var fetchP = rawBuffers[type]
      ? Promise.resolve(rawBuffers[type].slice(0))
      : fetch(NATURE_TRACKS[type])
          .then(function(res) {
            if(!res.ok) throw new Error('Fetch failed: ' + res.status);
            return res.arrayBuffer();
          })
          .then(function(arr) {
            try { rawBuffers[type] = arr.slice(0); } catch(e) {}
            return arr;
          });

    fetchP
      .then(function(arr) {
        var audioCtx = c || App.Audio.getCtx();
        if(!audioCtx) {
          loadingBuffers[type] = false;
          return;
        }
        audioCtx.decodeAudioData(arr.slice(0), function(buf) {
          dispatchReady(buf);
        }, function() {
          dispatchError();
        });
      })
      .catch(function() {
        dispatchError();
      });
  }

  function preload(type) {
    var c = App.Audio.getCtx();
    if(!c) return;
    if(type) {
      preloadNatureBuffer(c, type);
    } else {
      var t1 = App.Config.get('ambience'), t2 = App.Config.get('ambience2');
      if(NATURE_TRACKS[t1]) preloadNatureBuffer(c, t1);
      if(NATURE_TRACKS[t2]) preloadNatureBuffer(c, t2);
    }
  }

  var NATURE_PRESETS = {
    brown:    { lp: 480,   q: 0.55, vol: 0.92, hp: 32 },
    pink:     { lp: 4500,  q: 0.5,  vol: 0.78, hp: 28 },
    green:    { lp: 1400,  q: 0.65, vol: 0.88, hp: 180 },
    ocean:    { lp: 16000, q: 0.5, vol: 1.0 },
    rain:     { lp: 16000, q: 0.5, vol: 1.0 },
    stream:   { lp: 16000, q: 0.5, vol: 1.0 },
    forest:   { lp: 16000, q: 0.5, vol: 1.0 },
    fire:     { lp: 16000, q: 0.5, vol: 1.0 },
    wind:     { lp: 16000, q: 0.5, vol: 1.0 },
    bowls:    { lp: 16000, q: 0.5, vol: 1.0 },
    theta:    { lp: 16000, q: 0.5, vol: 1.0 },
    harmonic: { lp: 16000, q: 0.5, vol: 1.0 },
    delta:    { lp: 16000, q: 0.5, vol: 1.0 }
  };

  function generateNoiseBuffer(c, type) {
    if(natureBuffers[type]) return natureBuffers[type];
    var sr = c.sampleRate || 44100;
    var len = Math.floor(sr * 10);
    var chCount = 2;
    var buf = c.createBuffer(chCount, len, sr);
    var xfade = Math.min(Math.floor(len * 0.02), Math.floor(sr * 0.2));
    for(var ch = 0; ch < chCount; ch++) {
      var data = buf.getChannelData ? buf.getChannelData(ch) : null;
      if(!data) continue;
      var last = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      var hpPrev = 0, lpPrev = 0;
      for(var i = 0; i < len; i++) {
        var white = Math.random() * 2 - 1;
        var out = 0;
        if(type === 'brown') {
          last = (last + 0.02 * white) / 1.02;
          out = last * 3.2;
        } else {
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          var pinkVal = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
          b6 = white * 0.115926;
          if(type === 'green') {
            hpPrev = 0.975 * hpPrev + 0.025 * pinkVal;
            var mid = pinkVal - hpPrev;
            lpPrev = 0.82 * lpPrev + 0.18 * mid;
            out = lpPrev * 1.9;
          } else {
            out = pinkVal;
          }
        }
        data[i] = Math.max(-0.95, Math.min(0.95, out));
      }
      /* Seamless equal-power loop crossfade at boundaries */
      for(var k = 0; k < xfade; k++) {
        var p = k / xfade;
        var gIn = Math.sin(p * Math.PI * 0.5);
        var gOut = Math.cos(p * Math.PI * 0.5);
        var tailIdx = len - xfade + k;
        var blended = data[k] * gIn + data[tailIdx] * gOut;
        data[k] = blended;
        data[tailIdx] = data[tailIdx] * gIn + data[k] * gOut;
      }
    }
    natureBuffers[type] = buf;
    return buf;
  }

  /* build one scene graph; local `master` is the scene's own mix gain */
  function buildScene(c, type, slot, isPreview) {
      var disposed = false;
      var master = c.createGain();
      var muted = App.Audio && App.Audio.isMasterMuted && App.Audio.isMasterMuted();
      master.gain.value = muted ? 0 : (isPreview ? Math.max(0.7, slotVol(slot)) : slotVol(slot));
      var timers = [];
      var extras = [];
      var cfg = NATURE_PRESETS[type] || { lp: 16000, q: 0.5, vol: 1.0 };

      var filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cfg.lp;
      filter.Q.value = cfg.q;

      var entryNode = filter;
      if(cfg.hp) {
        var hpFilter = c.createBiquadFilter();
        hpFilter.type = 'highpass';
        hpFilter.frequency.value = cfg.hp;
        hpFilter.Q.value = 0.5;
        hpFilter.connect(filter);
        entryNode = hpFilter;
      }

      var sceneGain = c.createGain();
      filter.connect(sceneGain);
      sceneGain.connect(master);

      var currentSource = null;

      function startBuffer(buf, fadeDur) {
        if(disposed) return;
        if(!isPreview && !running) return;
        if(isPreview && previewingType !== type) return;
        try {
          var src = c.createBufferSource();
          src.buffer = buf;
          src.loop = true;
          src.connect(entryNode);
          src.start();
          currentSource = src;
          extras.push(src);

          var now = c.currentTime;
          var dur = fadeDur !== undefined ? fadeDur : 1.2;
          sceneGain.gain.cancelScheduledValues(now);
          sceneGain.gain.setValueAtTime(Math.max(0.0001, sceneGain.gain.value), now);
          sceneGain.gain.linearRampToValueAtTime(cfg.vol, now + dur);
        } catch(e) {}
      }

      if(PROCEDURAL_NOISE[type]) {
        var pBuf = generateNoiseBuffer(c, type);
        sceneGain.gain.setValueAtTime(cfg.vol, c.currentTime);
        startBuffer(pBuf, isPreview ? 0.08 : 0.25);
      } else if(natureBuffers[type]) {
        sceneGain.gain.setValueAtTime(cfg.vol, c.currentTime);
        startBuffer(natureBuffers[type], 0.05);
      } else {
        // Keep silent while loading HQ audio to prevent harsh procedural noise distortion
        sceneGain.gain.setValueAtTime(0.0001, c.currentTime);
        preloadNatureBuffer(c, type, function(buf) {
          startBuffer(buf, 0.2);
        });
      }

      return {
        slot: slot,
        type: type,
        gain: master,
        filter: filter,
        extras: extras,
        timers: timers,
        get noise() { return currentSource; },
        stop: function() {
          disposed = true;
          if(currentSource) { try { currentSource.stop(); } catch(e){} }
        }
      };
  }

  var MUSIC_TRACKS = {
    active:    './music/active-flow.mp3',
    retention: './music/deep-retention.mp3'
  };
  var IS_MUSIC = { pranayama:true, wimhof:true };

  /* Music streaming deck manager (HTML5 audio streaming, low memory, equal-power crossfader) */
  var music = (function() {
    var deckA = null, deckB = null;
    var gainA = 0, gainB = 0;
    var activeTrackType = null;
    var duckLevel = 1.0;
    var duckRaf = null, crossfadeRaf = null, stoppingFadeRaf = null;
    var isPaused = false;

    function getMasterVol() {
      if(App.Audio && App.Audio.isMasterMuted()) return 0;
      if(previewTimer) return Math.max(0.7, App.Config.get('volAmbience') / 100);
      return (App.Config.get('volAmbience') / 100);
    }

    function ensureDecks() {
      if(!deckA) {
        deckA = new Audio();
        deckA.loop = true;
        deckA.preload = 'auto';
      }
      if(!deckB) {
        deckB = new Audio();
        deckB.loop = true;
        deckB.preload = 'auto';
      }
    }

    function applyGains() {
      var baseVol = getMasterVol() * duckLevel;
      if(deckA) deckA.volume = Math.max(0, Math.min(1, baseVol * gainA));
      if(deckB) deckB.volume = Math.max(0, Math.min(1, baseVol * gainB));
    }

    function stopFades() {
      if(crossfadeRaf) { cancelAnimationFrame(crossfadeRaf); crossfadeRaf = null; }
      if(duckRaf) { cancelAnimationFrame(duckRaf); duckRaf = null; }
      if(stoppingFadeRaf) { cancelAnimationFrame(stoppingFadeRaf); stoppingFadeRaf = null; }
    }

    function start(type) {
      ensureDecks();
      stopFades();
      activeTrackType = type;
      isPaused = false;
      duckLevel = 1.0;

      if(type === 'pranayama' || type === 'wimhof') {
        if(deckA.src.indexOf('active-flow.mp3') === -1) {
          deckA.src = MUSIC_TRACKS.active;
        }
        if(deckB.src.indexOf('deep-retention.mp3') === -1) {
          deckB.src = MUSIC_TRACKS.retention;
        }
        deckA.currentTime = 0;
        deckB.currentTime = 0;
        gainA = 1; gainB = 0;
        applyGains();
        deckA.play().catch(function(){});
      }
    }

    function crossfade(toB, durationMs) {
      if(!deckA || !deckB || (activeTrackType !== 'pranayama' && activeTrackType !== 'wimhof')) return;
      if(crossfadeRaf) cancelAnimationFrame(crossfadeRaf);
      var dur = durationMs || 1800;
      var startTime = performance.now();
      var targetGainA = toB ? 0 : 1;
      var targetGainB = toB ? 1 : 0;

      if(toB) {
        deckB.play().catch(function(){});
      } else {
        deckA.play().catch(function(){});
      }

      function step(now) {
        var progress = Math.min(1, (now - startTime) / dur);
        var angle = progress * (Math.PI / 2);
        if(toB) {
          gainA = Math.cos(angle);
          gainB = Math.sin(angle);
        } else {
          gainA = Math.sin(angle);
          gainB = Math.cos(angle);
        }
        applyGains();
        if(progress < 1) {
          crossfadeRaf = requestAnimationFrame(step);
        } else {
          gainA = targetGainA;
          gainB = targetGainB;
          applyGains();
          crossfadeRaf = null;
          if(toB) {
            deckA.pause();
          } else {
            deckB.pause();
          }
        }
      }
      crossfadeRaf = requestAnimationFrame(step);
    }

    function duck(on) {
      if(!deckA) return;
      if(duckRaf) cancelAnimationFrame(duckRaf);
      var startLevel = duckLevel;
      var targetLevel = on ? 0.65 : 1.0;
      var startTime = performance.now();
      var dur = 300;
      function step(now) {
        var p = Math.min(1, (now - startTime) / dur);
        duckLevel = startLevel + (targetLevel - startLevel) * p;
        applyGains();
        if(p < 1) duckRaf = requestAnimationFrame(step);
        else duckRaf = null;
      }
      duckRaf = requestAnimationFrame(step);
    }

    function pause() {
      isPaused = true;
      if(deckA) deckA.pause();
      if(deckB) deckB.pause();
    }

    function resume() {
      if(!isPaused) return;
      isPaused = false;
      if(gainA > 0.01 && deckA) deckA.play().catch(function(){});
      if(gainB > 0.01 && deckB) deckB.play().catch(function(){});
    }

    function fadeOutAndStop(durationMs) {
      stopFades();
      if(!deckA && !deckB) return;
      var dur = durationMs || 3000;
      var startTime = performance.now();
      var initDuck = duckLevel;
      function step(now) {
        var p = Math.min(1, (now - startTime) / dur);
        var factor = Math.max(0, 1 - p);
        duckLevel = initDuck * factor;
        applyGains();
        if(p < 1) {
          stoppingFadeRaf = requestAnimationFrame(step);
        } else {
          stoppingFadeRaf = null;
          duckLevel = 1.0;
          stop();
        }
      }
      stoppingFadeRaf = requestAnimationFrame(step);
    }

    function stop() {
      stopFades();
      if(deckA) { deckA.pause(); try { deckA.currentTime = 0; } catch(e){} }
      if(deckB) { deckB.pause(); try { deckB.currentTime = 0; } catch(e){} }
      gainA = 0; gainB = 0;
      activeTrackType = null;
    }

    function onStateChange(state) {
      if(activeTrackType !== 'pranayama' && activeTrackType !== 'wimhof') return;
      if(state === STATES.HOLD) {
        crossfade(true, 1800);
      } else if(state === STATES.BREATHING_IN) {
        if(gainB > 0.5) {
          crossfade(false, 1500);
        }
      }
    }

    return {
      start: start,
      stop: stop,
      pause: pause,
      resume: resume,
      duck: duck,
      applyVolume: applyGains,
      fadeOutAndStop: fadeOutAndStop,
      onStateChange: onStateChange,
      isPlaying: function() { return !!activeTrackType; }
    };
  })();

  function startPulse(c, pulseMode) {
    stopPulse();
    if(!c || !pulseMode || pulseMode === 'off') return;
    try {
      var freq = pulseMode === 'beta' ? 16 : 10;
      var carrier = c.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.value = 180;
      var lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 320;
      var modGain = c.createGain();
      modGain.gain.value = 0.6;
      var lfo = c.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = freq;
      var lfoDepth = c.createGain();
      lfoDepth.gain.value = 0.4;
      var outGain = c.createGain();
      var muted = App.Audio && App.Audio.isMasterMuted && App.Audio.isMasterMuted();
      var cueVol = App.Config ? (App.Config.get('volCues') / 100) : 0.7;
      outGain.gain.value = muted ? 0 : (0.045 * cueVol);
      var dest = (App.Audio.getDestination && App.Audio.getDestination()) || c.destination;
      lfo.connect(lfoDepth);
      lfoDepth.connect(modGain.gain);
      carrier.connect(lp);
      lp.connect(modGain);
      modGain.connect(outGain);
      outGain.connect(dest);
      carrier.start();
      lfo.start();
      pulseNodes = { carrier: carrier, lfo: lfo, outGain: outGain, lfoDepth: lfoDepth };
    } catch(e) { pulseNodes = null; }
  }

  function stopPulse() {
    if(!pulseNodes) return;
    try { if(pulseNodes.carrier) pulseNodes.carrier.stop(); } catch(e) {}
    try { if(pulseNodes.lfo) pulseNodes.lfo.stop(); } catch(e) {}
    try { if(pulseNodes.outGain) pulseNodes.outGain.disconnect(); } catch(e) {}
    pulseNodes = null;
  }

  function stopBilateral() {
    if(!bilateralNodes) return;
    try { if(bilateralNodes.lfo) bilateralNodes.lfo.stop(); } catch(e) {}
    try { if(bilateralNodes.panner) bilateralNodes.panner.disconnect(); } catch(e) {}
    bilateralNodes = null;
  }

  function start() {
    var t1 = App.Config.get('ambience'), t2 = App.Config.get('ambience2');
    var pulseMode = App.Config.get('focusPulse') || 'off';
    var bilatMode = App.Config.get('bilateralAudio') || 'off';
    var key = t1 + '|' + t2 + '|' + pulseMode + '|' + bilatMode;
    if(running && key === runningKey) return;
    if(running) stop(true);
    if(t1 === 'off' && t2 === 'off' && pulseMode === 'off') return;

    App.Audio.init();
    App.Audio.resume();

    preload();

    var hasMusic = !!IS_MUSIC[t1];
    if(hasMusic) {
      music.start(t1);
    }

    running = true;
    runningKey = key;

    var c = App.Audio.getCtx();
    if(c && ((!hasMusic && t1 !== 'off') || t2 !== 'off')) {
      try {
        master = c.createGain();
        master.gain.setValueAtTime(0.0001, c.currentTime);
        master.gain.linearRampToValueAtTime(MASTER, c.currentTime + 0.3);
        var dest = (App.Audio.getDestination && App.Audio.getDestination()) || c.destination;
        if(bilatMode === 'focus' && typeof c.createStereoPanner === 'function') {
          var panner = c.createStereoPanner();
          var bLfo = c.createOscillator();
          bLfo.type = 'sine';
          bLfo.frequency.value = 0.2;
          var bDepth = c.createGain();
          bDepth.gain.value = 0.45;
          bLfo.connect(bDepth);
          bDepth.connect(panner.pan);
          master.connect(panner);
          panner.connect(dest);
          bLfo.start();
          bilateralNodes = { panner: panner, lfo: bLfo, depth: bDepth };
        } else {
          master.connect(dest);
        }
        scenes = [];
        if(!hasMusic && t1 !== 'off') scenes.push(buildScene(c, t1, 0, false));
        if(t2 !== 'off') scenes.push(buildScene(c, t2, 1, false));
        scenes.forEach(function(s) { s.gain.connect(master); });
      } catch(e) { scenes = []; master = null; running = false; runningKey = null; }
    }
    if(c && pulseMode !== 'off') {
      startPulse(c, pulseMode);
    }

    if(hasMusic) {
      App.Scene.start(t2 !== 'off' ? t2 : 'stardust');
    } else if(t1 !== 'off' || t2 !== 'off') {
      App.Scene.start(t1 !== 'off' ? t1 : t2);
    }
  }

  function stop(immediate) {
    App.Scene.stop();
    stopPulse();
    stopBilateral();
    if(music.isPlaying()) {
      if(immediate) music.stop();
      else music.fadeOutAndStop(3000);
    }
    if(!running) { return; }
    var c = App.Audio.getCtx();
    if(c && master) {
      try {
        scenes.forEach(function(s) {
          s.timers.forEach(function(id) { clearInterval(id); clearTimeout(id); });
        });
        var t = c.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t);
        master.gain.exponentialRampToValueAtTime(0.0001, t + (immediate ? 0.3 : 1.2));
        var oldScenes = scenes, oldMaster = master;
        setTimeout(function() {
          try {
            oldScenes.forEach(function(s) {
              try { if(s.stop) s.stop(); else if(s.noise) s.noise.stop(); } catch(e) {}
              s.extras.forEach(function(x) { try { x.stop(); } catch(e) {} });
            });
            oldMaster.disconnect();
          } catch(e) {}
        }, immediate ? 400 : 1400);
      } catch(e) {}
    }
    scenes = []; master = null; running = false; runningKey = null;
  }

  /* Per-breath filter modulation disabled so nature and harmonic soundscapes
     play with natural clarity without artificial filter whooshing. */
  function setBreath() {}

  /* Subtle hold deepening: warm & soften high frequencies during retention holds,
     and smoothly open back to full transparency when active breathing resumes. */
  var CALM_F = {
    brown: 320, pink: 2200, green: 900,
    ocean: 2800, rain: 3000, stream: 3000, forest: 3200, fire: 2800, wind: 2600,
    bowls: 2400, theta: 2200, harmonic: 2400, delta: 2000
  };
  function setCalm() {
    if(!running) return;
    var c = App.Audio.getCtx();
    scenes.forEach(function(s) {
      var f = CALM_F[s.type] || 2800;
      try { s.filter.frequency.setTargetAtTime(f, c.currentTime, 0.9); } catch(e) {}
    });
  }

  function setActive() {
    if(!running) return;
    var c = App.Audio.getCtx();
    scenes.forEach(function(s) {
      var cfg = NATURE_PRESETS[s.type] || { lp: 16000 };
      try { s.filter.frequency.setTargetAtTime(cfg.lp, c.currentTime, 0.8); } catch(e) {}
    });
  }

  function duck(on) {
    if(music.isPlaying()) music.duck(on);
    if(!running || !master) return;
    var c = App.Audio.getCtx();
    try {
      master.gain.setTargetAtTime(on ? MASTER*0.65 : MASTER, c.currentTime, 0.3);
    } catch(e) {}
  }

  function applyVolume() {
    if(music.isPlaying()) music.applyVolume();
    var c = App.Audio.getCtx();
    var muted = App.Audio && App.Audio.isMasterMuted && App.Audio.isMasterMuted();
    if(c && pulseNodes && pulseNodes.outGain && pulseNodes.outGain.gain) {
      var cueVol = App.Config ? (App.Config.get('volCues') / 100) : 0.7;
      try { pulseNodes.outGain.gain.setTargetAtTime(muted ? 0 : (0.045 * cueVol), c.currentTime, 0.15); } catch(e) {}
    }
    if(previewMusic) {
      previewMusic.volume = muted ? 0 : Math.max(0.5, App.Config.get('volAmbience') / 100);
    }
    if(c && previewScene && previewScene.gain && previewScene.gain.gain) {
      try {
        var pv = muted ? 0 : Math.max(0.7, slotVol(previewScene.slot));
        previewScene.gain.gain.setTargetAtTime(pv, c.currentTime, 0.15);
      } catch(e) {}
    }
    if(!running || !master || !c) return;
    scenes.forEach(function(s) {
      try { s.gain.gain.setTargetAtTime(slotVol(s.slot), c.currentTime, 0.15); } catch(e) {}
    });
  }

  function pause() {
    if(music.isPlaying()) music.pause();
    duck(true);
  }

  function resume() {
    if(!running) {
      sync();
    } else {
      if(music.isPlaying()) music.resume();
      duck(false);
    }
  }

  function onStateChange(newState) {
    if(music.isPlaying()) music.onStateChange(newState);
    if(newState === STATES.HOLD || newState === STATES.RECOVERY_HOLD) {
      setCalm();
    } else if(newState === STATES.BREATHING_IN || newState === STATES.GET_READY || newState === STATES.RECOVERY_IN) {
      setActive();
    } else if(newState === STATES.SESSION_COMPLETE) {
      if(App.Config.get('sleepMode') === 'on') {
        setCalm();
      } else {
        stop(false);
      }
    }
  }

  /* start/stop/switch according to config + session state (called on setting change) */
  function sync() {
    if(previewTimer) return;
    var active = App.Session && (App.Session.isActive() || App.Session.getState() === STATES.FOCUSING);
    var wanted = active &&
                 App.Session.getState() !== STATES.PAUSED &&
                 (App.Config.get('ambience') !== 'off' ||
                  App.Config.get('ambience2') !== 'off' ||
                  App.Config.get('focusPulse') !== 'off');
    if(wanted) { start(); applyVolume(); }
    else stop(true);
  }

  /* Preview soundscape without disturbing an active session's audio or scene (B8) */
  var previewTimer = null;
  var previewingType = null;
  var previewMaster = null;
  var previewScene = null;
  var previewMusic = null;

  function preview(targetType, slot) {
    stopPreview();

    var t = targetType || App.Config.get('ambience');
    if(!t || t === 'off') return false;

    App.Audio.init();
    App.Audio.resume();

    var isMusic = !!IS_MUSIC[t];
    previewingType = t;
    clearTimeout(previewTimer);
    previewTimer = setTimeout(function() {
      stopPreview();
    }, 6000);
    if(running) duck(true);

    if(isMusic) {
      try {
        previewMusic = new Audio(MUSIC_TRACKS.active);
        previewMusic.loop = true;
        var isMuted = App.Audio && App.Audio.isMasterMuted && App.Audio.isMasterMuted();
        previewMusic.volume = isMuted ? 0 : Math.max(0.5, App.Config.get('volAmbience') / 100);
        previewMusic.play().catch(function(){});
      } catch(e) {}
    } else if(NATURE_TRACKS[t] || PROCEDURAL_NOISE[t]) {
      var c = App.Audio.getCtx();
      if(c) {
        try {
          previewMaster = c.createGain();
          previewMaster.gain.setValueAtTime(0.0001, c.currentTime);
          previewMaster.gain.linearRampToValueAtTime(MASTER, c.currentTime + 0.15);
          var dest = (App.Audio.getDestination && App.Audio.getDestination()) || c.destination;
          previewMaster.connect(dest);
          previewScene = buildScene(c, t, slot !== undefined ? slot : 0, true);
          previewScene.gain.connect(previewMaster);
        } catch(e) { previewScene = null; previewMaster = null; }
      }
    }

    return true;
  }

  function isPreviewing(type) {
    if(!previewTimer) return false;
    if(type) return previewingType === type;
    return true;
  }

  function stopPreview() {
    if(previewTimer) {
      clearTimeout(previewTimer);
      previewTimer = null;
    }
    previewingType = null;
    if(previewMusic) {
      try { previewMusic.pause(); previewMusic.src = ''; } catch(e) {}
      previewMusic = null;
    }
    if(previewScene) {
      try { if(previewScene.stop) previewScene.stop(); } catch(e) {}
      (previewScene.extras || []).forEach(function(x) { try { x.stop(); } catch(e) {} });
      previewScene = null;
    }
    if(previewMaster) {
      try { previewMaster.disconnect(); } catch(e) {}
      previewMaster = null;
    }
    if(running) duck(false);
    document.querySelectorAll('.amb-preview').forEach(function(b) { b.classList.remove('playing'); });
    if(App.Session && App.Session.isActive() && App.Session.getState() !== STATES.PAUSED) {
      sync();
    }
  }

  return { start:start, stop:stop, pause:pause, resume:resume, setBreath:setBreath, setCalm:setCalm,
           duck:duck, applyVolume:applyVolume, sync:sync, preview:preview, preload:preload,
           earlyFetch:earlyFetch, isPreviewing:isPreviewing, stopPreview:stopPreview, onStateChange:onStateChange };
})();

/* ======== App.Pacer ========
   Airy breath-pacing tone: a bandpass noise sweep that rises over the
   inhale and falls over the exhale. Lets you pace with eyes closed
   without a voice cue on every breath. */
App.Pacer = (function() {
  var noiseBuf = null;
  var activeNodes = [];
  function trackNode(src, g) {
    activeNodes.push({ src: src, g: g });
    if(src) {
      src.onended = function() {
        activeNodes = activeNodes.filter(function(item) { return item.src !== src; });
      };
    }
  }
  function stop() {
    activeNodes.forEach(function(item) {
      try { if(item.g && item.g.gain) item.g.gain.value = 0; } catch(e) {}
      try { if(item.src) item.src.stop(); } catch(e) {}
      try { if(item.g) item.g.disconnect(); } catch(e) {}
    });
    activeNodes = [];
  }
  function connectOut(c, g, pan) {
    var dest = (App.Audio.getDestination && App.Audio.getDestination()) || c.destination;
    if(pan && typeof c.createStereoPanner === 'function') {
      var panner = c.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(panner);
      panner.connect(dest);
    } else {
      g.connect(dest);
    }
  }
  function ensureBuf(c) {
    if(noiseBuf) return noiseBuf;
    var b = c.createBuffer(1, c.sampleRate, c.sampleRate);
    var d = b.getChannelData(0);
    for(var i = 0; i < d.length; i++) d[i] = Math.max(-0.95, Math.min(0.95, (Math.random()*2 - 1) * 0.75));
    noiseBuf = b;
    return b;
  }
  function play(isIn, durMs, pan) {
    if(App.Config.get('pacer') !== 'on') return;
    if(App.Audio && App.Audio.isMasterMuted()) return;
    var c = App.Audio.getCtx();
    if(!c) return;
    App.Audio.resume();
    var vol = 0.22 * (App.Config.get('volCues') / 100);
    if(vol <= 0) return;
    try {
      var dur = Math.max(0.25, durMs / 1000);
      var t = Math.max(c.currentTime, c.currentTime + 0.005);
      var src = c.createBufferSource();
      src.buffer = ensureBuf(c); src.loop = true;
      var bp = c.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 2.2;
      bp.frequency.setValueAtTime(isIn ? 380 : 900, t);
      bp.frequency.exponentialRampToValueAtTime(isIn ? 900 : 380, t + dur*0.9);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + dur*0.35);
      g.gain.setValueAtTime(vol, t + dur*0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(bp); bp.connect(g);
      connectOut(c, g, pan);
      trackNode(src, g);
      src.start(t); src.stop(t + dur + 0.05);
    } catch(e) {}
  }
  function playSip(durMs) {
    if(App.Config.get('pacer') !== 'on') return;
    if(App.Audio && App.Audio.isMasterMuted()) return;
    var c = App.Audio.getCtx();
    if(!c) return;
    App.Audio.resume();
    var vol = 0.25 * (App.Config.get('volCues') / 100);
    if(vol <= 0) return;
    try {
      var dur = Math.max(0.25, durMs / 1000);
      var t = Math.max(c.currentTime, c.currentTime + 0.005);
      var src = c.createBufferSource();
      src.buffer = ensureBuf(c); src.loop = true;
      var bp = c.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 2.6;
      bp.frequency.setValueAtTime(780, t);
      bp.frequency.exponentialRampToValueAtTime(1250, t + dur*0.9);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + dur*0.25);
      g.gain.setValueAtTime(vol, t + dur*0.65);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(bp); bp.connect(g);
      connectOut(c, g, 0);
      trackNode(src, g);
      src.start(t); src.stop(t + dur + 0.05);
    } catch(e) {}
  }
  function playPump(durMs) {
    if(App.Config.get('pacer') !== 'on') return;
    if(App.Audio && App.Audio.isMasterMuted()) return;
    var c = App.Audio.getCtx();
    if(!c) return;
    App.Audio.resume();
    var vol = 0.30 * (App.Config.get('volCues') / 100);
    if(vol <= 0) return;
    try {
      var dur = Math.max(0.18, Math.min(0.5, (durMs || 350) / 1000));
      var t = Math.max(c.currentTime, c.currentTime + 0.005);
      var src = c.createBufferSource();
      src.buffer = ensureBuf(c); src.loop = true;
      var bp = c.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 1.8;
      bp.frequency.setValueAtTime(680, t);
      bp.frequency.exponentialRampToValueAtTime(260, t + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(bp); bp.connect(g);
      connectOut(c, g, 0);
      trackNode(src, g);
      src.start(t); src.stop(t + dur + 0.03);
    } catch(e) {}
  }
  function playHum(durMs) {
    if(App.Config.get('pacer') !== 'on') return;
    if(App.Audio && App.Audio.isMasterMuted()) return;
    var c = App.Audio.getCtx();
    if(!c) return;
    App.Audio.resume();
    var vol = 0.16 * (App.Config.get('volCues') / 100);
    if(vol <= 0) return;
    try {
      var dur = Math.max(1.0, (durMs || 8000) / 1000);
      var t = Math.max(c.currentTime, c.currentTime + 0.005);
      var lp = c.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 650;
      var masterG = c.createGain();
      masterG.gain.setValueAtTime(0.0001, t);
      masterG.gain.linearRampToValueAtTime(vol, t + Math.min(0.6, dur * 0.15));
      masterG.gain.setValueAtTime(vol, Math.max(t + 0.6, t + dur - 0.5));
      masterG.gain.linearRampToValueAtTime(0.0001, t + dur);
      lp.connect(masterG);
      connectOut(c, masterG, 0);
      [136.1, 272.2, 408.3].forEach(function(freq, idx) {
        var osc = c.createOscillator();
        var og = c.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.value = freq;
        og.gain.value = idx === 0 ? 0.68 : (idx === 1 ? 0.22 : 0.10);
        osc.connect(og); og.connect(lp);
        trackNode(osc, masterG);
        osc.start(t); osc.stop(t + dur + 0.05);
      });
    } catch(e) {}
  }
  return { play:play, playSip:playSip, playPump:playPump, playHum:playHum, stop:stop };
})();

/* ======== App.Scene ========
   Ambience-matched visual layers on a lightweight 2D canvas behind the
   app: rain streaks, ocean caustic light, wind wisps. Runs only while
   the matching soundscape is playing. */
App.Scene = (function() {
  var canvas = null, ctx = null, rafId = null, type = null, lastT = 0, lastSceneT = 0;
  var items = [], W = 0, H = 0;

  function ensureCanvas() {
    if(canvas) return;
    canvas = document.createElement('canvas');
    canvas.id = 'scene-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');
  }
  function resize() {
    if(!canvas) return;
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }
  function spawn(anywhere) {
    if(type === 'stardust') return {
      x: Math.random()*W, y: anywhere ? Math.random()*H : H + 12,
      r: 0.9 + Math.random()*1.8,
      sp: 12 + Math.random()*22,
      amp: 8 + Math.random()*20,
      ph: Math.random()*6.28,
      spP: 0.5 + Math.random()*1.2,
      a: 0.18 + Math.random()*0.32
    };
    if(type === 'rain') return {
      x: Math.random()*W, y: anywhere ? Math.random()*H : -30,
      len: 10 + Math.random()*18, sp: 380 + Math.random()*320,
      a: 0.06 + Math.random()*0.10, drift: 20 + Math.random()*30
    };
    if(type === 'wind') return {
      x: anywhere ? Math.random()*W : -12, y: Math.random()*H,
      sp: 60 + Math.random()*120, amp: 12 + Math.random()*30,
      ph: Math.random()*6.28, r: 0.8 + Math.random()*1.6,
      a: 0.05 + Math.random()*0.09
    };
    if(type === 'forest') return { /* firefly */
      x: Math.random()*W, y: Math.random()*H,
      vx: (Math.random()-0.5)*16, vy: (Math.random()-0.5)*10,
      ph: Math.random()*6.28, r: 1 + Math.random()*1.6,
      a: 0.25 + Math.random()*0.35
    };
    if(type === 'fire') return { /* rising ember */
      x: W*0.3 + Math.random()*W*0.4, y: anywhere ? Math.random()*H : H + 10,
      sp: 30 + Math.random()*70, drift: (Math.random()-0.5)*36,
      ph: Math.random()*6.28, r: 0.8 + Math.random()*1.4,
      a: 0.15 + Math.random()*0.3
    };
    return { /* ocean caustic blob */
      x: Math.random()*W, y: Math.random()*H, r: 90 + Math.random()*190,
      vx: (Math.random()-0.5)*14, vy: (Math.random()-0.5)*9,
      ph: Math.random()*6.28, a: 0.028 + Math.random()*0.030
    };
  }
  function initItems() {
    items = [];
    var n = type === 'rain' ? 70 : type === 'wind' ? 44
          : type === 'forest' ? 18 : type === 'fire' ? 30
          : type === 'stardust' ? 42 : 6;
    for(var i = 0; i < n; i++) items.push(spawn(true));
  }
  function frame(now) {
    rafId = null;
    if(!type) return;

    var st = (window.App && App.Session) ? App.Session.getState() : '';
    if(st === STATES.SLEEPING) {
      ctx.clearRect(0, 0, W, H);
      rafId = requestAnimationFrame(frame);
      return;
    }
    if(st === STATES.HOLD && (now - lastSceneT) < 55) {
      rafId = requestAnimationFrame(frame);
      return;
    }
    lastSceneT = now;

    var dt = Math.min(0.08, (now - lastT) / 1000);
    lastT = now;
    ctx.clearRect(0, 0, W, H);
    var col = '160,200,235';
    for(var i = 0; i < items.length; i++) {
      var it = items[i];
      if(type === 'stardust') {
        it.y -= it.sp*dt;
        it.ph += dt*it.spP;
        it.x += Math.sin(it.ph)*dt*14;
        if(it.y < -15) { items[i] = it = spawn(false); }
        if(it.x < -15) it.x = W + 15; if(it.x > W + 15) it.x = -15;
        var pulse = 0.5 + 0.5 * Math.sin(it.ph);
        var alpha = (it.a * (0.35 + 0.65 * pulse)).toFixed(4);
        var glowCol = '180,215,255';
        ctx.fillStyle = 'rgba(' + glowCol + ',' + alpha + ')';
        ctx.beginPath();
        ctx.arc(it.x, it.y, it.r, 0, 6.283);
        ctx.fill();
      } else if(type === 'rain') {
        it.y += it.sp*dt; it.x += it.drift*dt;
        if(it.y > H + 30) { items[i] = it = spawn(false); }
        ctx.strokeStyle = 'rgba(' + col + ',' + it.a + ')';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(it.x, it.y);
        ctx.lineTo(it.x - it.drift*0.05, it.y - it.len);
        ctx.stroke();
      } else if(type === 'wind') {
        it.x += it.sp*dt; it.ph += dt*1.7;
        if(it.x > W + 20) { items[i] = spawn(false); continue; }
        var y = it.y + Math.sin(it.ph)*it.amp;
        ctx.fillStyle = 'rgba(' + col + ',' + it.a + ')';
        ctx.beginPath();
        ctx.ellipse(it.x, y, it.r*3.4, it.r, 0, 0, 6.283);
        ctx.fill();
      } else if(type === 'forest') { /* firefly */
        it.x += it.vx*dt; it.y += it.vy*dt; it.ph += dt*0.9;
        if(it.x < -5) it.x = W + 5; if(it.x > W + 5) it.x = -5;
        if(it.y < -5) it.y = H + 5; if(it.y > H + 5) it.y = -5;
        var glow = Math.max(0, Math.sin(it.ph));
        if(glow > 0.02) {
          ctx.fillStyle = 'rgba(190,230,150,' + (it.a*glow).toFixed(4) + ')';
          ctx.beginPath();
          ctx.arc(it.x, it.y, it.r, 0, 6.283);
          ctx.fill();
        }
      } else if(type === 'fire') { /* ember */
        it.y -= it.sp*dt; it.ph += dt*3;
        it.x += Math.sin(it.ph)*it.drift*dt;
        if(it.y < -10) { items[i] = it = spawn(false); }
        var fade = Math.min(1, it.y / (H*0.7));
        ctx.fillStyle = 'rgba(255,175,90,' + (it.a*fade).toFixed(4) + ')';
        ctx.beginPath();
        ctx.arc(it.x, it.y, it.r, 0, 6.283);
        ctx.fill();
      } else { /* ocean */
        it.x += it.vx*dt; it.y += it.vy*dt; it.ph += dt*0.5;
        if(it.x < -it.r) it.x = W + it.r; if(it.x > W + it.r) it.x = -it.r;
        if(it.y < -it.r) it.y = H + it.r; if(it.y > H + it.r) it.y = -it.r;
        var rr = it.r * (1 + 0.15*Math.sin(it.ph));
        var pulse = Math.max(0, 0.5 + 0.5*Math.sin(it.ph*1.3));
        var g = ctx.createRadialGradient(it.x, it.y, rr*0.2, it.x, it.y, rr);
        g.addColorStop(0, 'rgba(' + col + ',' + (it.a*pulse).toFixed(4) + ')');
        g.addColorStop(1, 'rgba(' + col + ',0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(it.x, it.y, rr, 0, 6.283);
        ctx.fill();
      }
    }
    rafId = requestAnimationFrame(frame);
  }
  function start(t) {
    if(t === 'pranayama' || t === 'wimhof' || t === 'bowls' || t === 'theta' || t === 'harmonic') t = 'stardust';
    if(t === 'delta' || t === 'noise') { stop(); return; } /* deep sleep velvet: calm screen without particles */
    if(t === 'stream') t = 'ocean';                        /* stream reuses caustics */
    if(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ensureCanvas();
    resize();
    if(type === t) return;
    type = t;
    initItems();
    if(rafId === null) { lastT = performance.now(); rafId = requestAnimationFrame(frame); }
  }
  function stop() {
    type = null;
    if(rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
    if(ctx) ctx.clearRect(0, 0, W, H);
  }
  function init() {
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', function() {
      if(document.hidden) { if(rafId !== null) { cancelAnimationFrame(rafId); rafId = null; } }
      else if(type) { lastT = performance.now(); rafId = requestAnimationFrame(frame); }
    });
  }
  return { init:init, start:start, stop:stop };
})();

/* ======== App.WakeLock ======== */
App.WakeLock = (function() {
  var sentinel = null, wanted = false, requesting = false;
  function request() {
    wanted = true;
    if(!('wakeLock' in navigator) || !navigator.wakeLock || sentinel || requesting) return;
    requesting = true;
    navigator.wakeLock.request('screen').then(function(s) {
      requesting = false;
      if(!wanted) {
        try { s.release(); } catch(e) {}
        return;
      }
      sentinel = s;
      s.addEventListener('release', function() { sentinel = null; });
    }).catch(function() { requesting = false; });
  }
  function release() {
    wanted = false;
    if(sentinel) { try { sentinel.release(); } catch(e) {} sentinel = null; }
  }
  document.addEventListener('visibilitychange', function() {
    if(!document.hidden && wanted) request();
  });
  return { request:request, release:release };
})();

/* [BLE_HR_DISABLED] App.Biofeedback (F5 — Web Bluetooth HR & HRV) temporarily commented out until hardware sensor is available for testing.
App.Biofeedback = (function() {
  var device = null, server = null, charac = null;
  var connected = false, deviceName = '';
  var currentBpm = 0, rrWindow = [], rmssd = 0, coherence = 0, rrRejectStreak = 0;
  var sessSamples = [], holdActive = false, holdEntryBpm = 0, holdMinBpm = 0, maxHoldDrop = 0;
  function onGattDisconnected() {
    connected = false; currentBpm = 0; updateUI();
  }
  function onHrValueChanged(ev) {
    ingestPacket(parseHeartRate(ev.target.value));
  }

  function isSupported() {
    return !!(typeof navigator !== 'undefined' && navigator.bluetooth && typeof navigator.bluetooth.requestDevice === 'function');
  }

  function parseHeartRate(dv) {
    if(!dv || dv.byteLength < 2) return null;
    var flags = dv.getUint8(0);
    var is16Bit = (flags & 0x01) !== 0;
    var hasEnergy = (flags & 0x08) !== 0;
    var hasRR = (flags & 0x10) !== 0;
    var offset = 1;
    var bpm = is16Bit ? dv.getUint16(offset, true) : dv.getUint8(offset);
    offset += is16Bit ? 2 : 1;
    if(hasEnergy) offset += 2;
    var rrs = [];
    if(hasRR) {
      while(offset + 1 < dv.byteLength) {
        var rawRR = dv.getUint16(offset, true);
        rrs.push((rawRR / 1024) * 1000);
        offset += 2;
      }
    }
    return { bpm: bpm, rrs: rrs };
  }

  function computeHRVMetrics() {
    if(rrWindow.length < 4) { rmssd = 0; coherence = 0; return; }
    var sqSum = 0, count = 0;
    var minRR = Infinity, maxRR = 0;
    for(var i = 1; i < rrWindow.length; i++) {
      var diff = rrWindow[i] - rrWindow[i - 1];
      sqSum += diff * diff;
      count++;
    }
    for(var j = 0; j < rrWindow.length; j++) {
      if(rrWindow[j] < minRR) minRR = rrWindow[j];
      if(rrWindow[j] > maxRR) maxRR = rrWindow[j];
    }
    rmssd = count > 0 ? Math.round(Math.sqrt(sqSum / count)) : 0;
    var swing = Math.max(0, maxRR - minRR);
    var signChanges = 0;
    for(var k = 2; k < rrWindow.length; k++) {
      var d1 = rrWindow[k - 1] - rrWindow[k - 2];
      var d2 = rrWindow[k] - rrWindow[k - 1];
      if((d1 > 4 && d2 < -4) || (d1 < -4 && d2 > 4)) signChanges++;
    }
    var expectedCycles = Math.max(1, rrWindow.length / 8);
    var smoothness = Math.max(0.2, 1 - Math.abs(signChanges - expectedCycles * 2) / Math.max(4, rrWindow.length));
    var ampScore = Math.min(1, swing / 180);
    coherence = Math.min(100, Math.max(0, Math.round((ampScore * 0.65 + smoothness * 0.35) * 100)));
  }

  function ingestPacket(parsed) {
    if(!parsed || !parsed.bpm) return;
    currentBpm = parsed.bpm;
    if(parsed.rrs && parsed.rrs.length) {
      var expectedRR = parsed.bpm > 0 ? (60000 / parsed.bpm) : 0;
      parsed.rrs.forEach(function(rr) {
        if(rr < 300 || rr > 2200) return;
        if(rrWindow.length > 0) {
          var prev = rrWindow[rrWindow.length - 1];
          if(Math.abs(rr - prev) / prev > 0.28) {
            rrRejectStreak++;
            var matchesBpm = expectedRR > 0 && (Math.abs(rr - expectedRR) / expectedRR <= 0.25);
            if(!(rrRejectStreak >= 3 && matchesBpm) && rrRejectStreak < 5) {
              return;
            }
          }
        }
        rrRejectStreak = 0;
        rrWindow.push(rr);
        if(rrWindow.length > 60) rrWindow.shift();
      });
      computeHRVMetrics();
    }
    if(App.Session && App.Session.isActive && App.Session.isActive()) {
      sessSamples.push(currentBpm);
      if(holdActive && currentBpm > 0) {
        if(holdMinBpm === 0 || currentBpm < holdMinBpm) holdMinBpm = currentBpm;
      }
    }
    updateUI();
  }

  function onSessionStart() {
    sessSamples = []; rrRejectStreak = 0;
    holdActive = false; holdEntryBpm = 0; holdMinBpm = 0; maxHoldDrop = 0;
    updateUI();
  }
  function onHoldStart() {
    holdActive = true;
    holdEntryBpm = currentBpm;
    holdMinBpm = currentBpm;
    updateUI();
  }
  function onHoldEnd() {
    if(holdActive && holdEntryBpm > 0 && holdMinBpm > 0) {
      var drop = Math.max(0, holdEntryBpm - holdMinBpm);
      if(drop > maxHoldDrop) maxHoldDrop = drop;
    }
    holdActive = false;
    updateUI();
  }
  function onSessionEnd() {
    onHoldEnd();
    if(!sessSamples.length) return null;
    var sum = 0, minB = Infinity, maxB = 0;
    for(var i = 0; i < sessSamples.length; i++) {
      var b = sessSamples[i];
      sum += b;
      if(b < minB) minB = b;
      if(b > maxB) maxB = b;
    }
    return {
      avgBpm: Math.round(sum / sessSamples.length),
      minBpm: minB === Infinity ? 0 : minB,
      maxBpm: maxB,
      maxHoldDrop: Math.round(maxHoldDrop),
      rmssd: rmssd,
      coherence: coherence,
      samples: sessSamples.length
    };
  }

  function updateUI() {
    var btn = document.getElementById('hr-connect-btn');
    var lbl = document.getElementById('hr-live-bpm');
    var status = document.getElementById('hr-conn-status');
    var grid = document.getElementById('hr-metrics-grid');
    var note = document.getElementById('hr-note');
    var actBtn = document.getElementById('hr-action-btn');
    var pBpm = document.getElementById('hr-pop-bpm');
    var pRmssd = document.getElementById('hr-pop-rmssd');
    var pCoh = document.getElementById('hr-pop-coh');
    var holdBadge = document.getElementById('hr-hold-badge');

    if(btn) btn.classList.toggle('connected', connected);
    if(lbl) lbl.textContent = connected && currentBpm > 0 ? String(currentBpm) : (connected ? 'BLE' : 'HR');
    if(status) status.textContent = connected ? ('Connected: ' + (deviceName || 'BLE Strap')) : 'Disconnected';
    if(grid) grid.classList.toggle('hidden', !connected);
    if(pBpm) pBpm.textContent = currentBpm > 0 ? String(currentBpm) : '–';
    if(pRmssd) pRmssd.textContent = rmssd > 0 ? (rmssd + 'ms') : '–';
    if(pCoh) pCoh.textContent = coherence > 0 ? (coherence + '%') : '–';
    if(actBtn) {
      if(!isSupported()) {
        actBtn.textContent = 'Unavailable';
        actBtn.disabled = true;
      } else {
        actBtn.disabled = false;
        actBtn.textContent = connected ? 'Disconnect' : 'Connect Sensor';
      }
    }
    if(note) {
      if(!isSupported()) {
        note.textContent = 'Web Bluetooth requires Chrome, Edge, or Android browser and a standard BLE Heart Rate monitor.';
      } else if(connected) {
        note.textContent = 'Live heart rate & RR-interval HRV streaming. Diving-reflex drops are tracked automatically during holds.';
      } else {
        note.textContent = 'Pair a Bluetooth Low Energy heart rate strap or watch to track Diving Reflex & HRV.';
      }
    }
    if(holdBadge) {
      var st = (App.Session && App.Session.getState) ? App.Session.getState() : STATES.IDLE;
      var showHold = connected && currentBpm > 0 && (st === STATES.HOLD || st === STATES.BOLT_HOLD);
      holdBadge.classList.toggle('hidden', !showHold);
      if(showHold) {
        var dropNow = (holdEntryBpm > 0 && currentBpm < holdEntryBpm) ? (holdEntryBpm - currentBpm) : 0;
        holdBadge.textContent = '♥ ' + currentBpm + ' BPM' + (dropNow >= 2 ? (' · −' + dropNow + ' Diving Reflex') : '');
      }
    }
  }

  function cleanupBleHandles() {
    if(charac) {
      try { charac.removeEventListener('characteristicvaluechanged', onHrValueChanged); } catch(e) {}
      try { if(typeof charac.stopNotifications === 'function') charac.stopNotifications().catch(function(){}); } catch(e) {}
    }
    if(device) {
      try { device.removeEventListener('gattserverdisconnected', onGattDisconnected); } catch(e) {}
      try { if(device.gatt && device.gatt.connected) device.gatt.disconnect(); } catch(e) {}
    }
    device = null; server = null; charac = null;
  }

  function connect() {
    if(!isSupported()) { updateUI(); return Promise.resolve(false); }
    cleanupBleHandles();
    return navigator.bluetooth.requestDevice({ filters: [{ services: ['heart_rate'] }] })
      .then(function(dev) {
        device = dev;
        deviceName = dev.name || 'HR Sensor';
        dev.addEventListener('gattserverdisconnected', onGattDisconnected);
        return dev.gatt.connect();
      })
      .then(function(srv) {
        server = srv;
        return srv.getPrimaryService('heart_rate');
      })
      .then(function(svc) {
        return svc.getCharacteristic('heart_rate_measurement');
      })
      .then(function(ch) {
        charac = ch;
        ch.addEventListener('characteristicvaluechanged', onHrValueChanged);
        return ch.startNotifications();
      })
      .then(function() {
        connected = true;
        updateUI();
        return true;
      })
      .catch(function() {
        connected = false;
        updateUI();
        return false;
      });
  }

  function disconnect() {
    connected = false;
    currentBpm = 0; rrWindow = []; rmssd = 0; coherence = 0; rrRejectStreak = 0;
    cleanupBleHandles();
    updateUI();
  }

  return {
    isSupported: isSupported,
    isConnected: function() { return connected; },
    connect: connect,
    disconnect: disconnect,
    parseHeartRate: parseHeartRate,
    ingestPacket: ingestPacket,
    onSessionStart: onSessionStart,
    onHoldStart: onHoldStart,
    onHoldEnd: onHoldEnd,
    onSessionEnd: onSessionEnd,
    updateUI: updateUI,
    getCurrent: function() { return { connected: connected, bpm: currentBpm, rmssd: rmssd, coherence: coherence }; }
  };
})();
*/

/* ======== App.Bolt ========
   Body Oxygen Level Test (CO2 Tolerance Baseline):
   Resting breath-hold after a gentle nasal exhale until the first definite urge to breathe. */
App.Bolt = (function() {
  var SK = 'whm_bolt_history', MAX = 100;
  function getHistory() {
    try { return JSON.parse(localStorage.getItem(SK)) || []; } catch(e) { return []; }
  }
  function getLatest() {
    var h = getHistory();
    return h.length ? (h[h.length - 1].score || 0) : 0;
  }
  function getBest() {
    var h = getHistory();
    var best = 0;
    for(var i = 0; i < h.length; i++) {
      if(h[i].score > best) best = h[i].score;
    }
    return best;
  }
  function getTier(score) {
    if(score >= 40) {
      return {
        tier: 'ELITE CO₂ TOLERANCE',
        summary: 'Optimal chemoreceptor sensitivity and aerobic efficiency (40s+).',
        advice: 'Your ventilatory response to CO₂ is exceptionally calm. Ideal protocols: Deep Dive Mastery, Apnea O₂/CO₂ Tables, or Pranayama with Adaptive Hold targets.'
      };
    }
    if(score >= 25) {
      return {
        tier: 'ADVANCED BASELINE',
        summary: 'Strong everyday breath control and balanced CO₂ tolerance (25–39s).',
        advice: 'You have solid respiratory resilience. To reach 40s+, practice Coherent Breathing (5.5s), Nadi Shodhana, or CO₂ Apnea Tables 3–4 times per week.'
      };
    }
    if(score >= 15) {
      return {
        tier: 'FUNCTIONAL BASELINE',
        summary: 'Developing CO₂ tolerance with room to reduce air hunger (15–24s).',
        advice: 'Focus on slow nasal cadence and gentle exhale retention. Recommended: Coherent Breathing (5.5s), Box Breathing, or the 7-Day Guided Journey.'
      };
    }
    return {
      tier: 'DEVELOPING BASELINE',
      summary: 'High chemoreceptor sensitivity to CO₂ (<15s).',
      advice: 'Prioritize gentle nasal breathing and extended exhales before long retention holds. Recommended: Physiological Sigh, 4-7-8 Relaxing Breath, or Day 1 Foundations.'
    };
  }
  function updateSettingsHint() {
    var el = document.getElementById('bolt-settings-hint');
    if(!el) return;
    var latest = getLatest();
    var best = getBest();
    if(latest > 0) {
      el.textContent = 'Latest BOLT: ' + latest + 's (Best: ' + best + 's) • Calibrates Adaptive Holds';
    } else {
      el.textContent = 'Resting exhale breath-hold to first urge (calibrates Adaptive Holds)';
    }
  }
  function record(score) {
    var s = Math.max(1, Math.round(score));
    var h = getHistory();
    var prevBest = getBest();
    var prevLatest = getLatest();
    h.push({ ts: Date.now(), score: s });
    if(h.length > MAX) h = h.slice(h.length - MAX);
    try { localStorage.setItem(SK, JSON.stringify(h)); } catch(e) {}
    if(App.Achievements && s >= 40) {
      App.Achievements.unlock('bolt_high');
    }
    updateSettingsHint();
    return {
      score: s,
      best: Math.max(prevBest, s),
      isNewBest: s > prevBest && prevBest > 0,
      delta: prevLatest > 0 ? (s - prevLatest) : 0,
      tierInfo: getTier(s)
    };
  }
  return {
    getHistory: getHistory,
    getLatest: getLatest,
    getBest: getBest,
    getTier: getTier,
    record: record,
    updateSettingsHint: updateSettingsHint
  };
})();

/* ======== App.History ======== */
App.History = (function() {
  var SK = 'whm_history', MAX = 200;
  function loadAll() {
    try { return JSON.parse(localStorage.getItem(SK)) || []; } catch(e) { return []; }
  }
  function record(entry) {
    var all = loadAll();
    all.push(entry);
    if(all.length > MAX) all = all.slice(all.length - MAX);
    try { localStorage.setItem(SK, JSON.stringify(all)); } catch(e) {}
  }
  function bestHold(s) {
    return s.holds && s.holds.length ? Math.max.apply(null, s.holds) : 0;
  }
  /* best hold across the last n sessions that had holds (adaptive targets) */
  function recentBest(n) {
    var withHolds = loadAll().filter(function(s) { return bestHold(s) > 0; }).slice(-n);
    return withHolds.length
      ? Math.max.apply(null, withHolds.map(bestHold))
      : 0;
  }
  function setLastFeeling(feel) {
    var all = loadAll();
    if(!all.length) return;
    all[all.length-1].feeling = feel;
    try { localStorage.setItem(SK, JSON.stringify(all)); } catch(e) {}
  }
  function setLastSleep(sec) {
    var all = loadAll();
    if(!all.length) return;
    all[all.length-1].sleepSec = sec;
    try { localStorage.setItem(SK, JSON.stringify(all)); } catch(e) {}
  }
  function setLastFocus(sec, stepDone) {
    var all = loadAll();
    if(!all.length) return;
    all[all.length-1].focusSec = sec;
    if(stepDone !== undefined) all[all.length-1].focusStepDone = !!stepDone;
    try { localStorage.setItem(SK, JSON.stringify(all)); } catch(e) {}
  }
  function stats() {
    var all = loadAll();
    var withHolds = all.filter(function(s) { return bestHold(s) > 0; });
    var best = 0;
    withHolds.forEach(function(s) { best = Math.max(best, bestHold(s)); });
    var avg = withHolds.length
      ? withHolds.reduce(function(a, s) { return a + bestHold(s); }, 0) / withHolds.length
      : 0;
    return { sessions: all.length, best: best, avgBest: avg, all: all };
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function toDayKey(d) {
    return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate());
  }
  function getMomentumInfo() {
    var all = loadAll();
    var weeklyGoal = (App.Config && App.Config.get) ? (App.Config.get('weeklyGoal') || 4) : 4;
    if(!all.length) {
      return { classicStreak: 0, graceStreak: 0, graceUsed: false, weeklyDays: 0, weeklyGoal: weeklyGoal };
    }
    var dayMap = {};
    all.forEach(function(s) {
      if(!s.ts) return;
      dayMap[toDayKey(new Date(s.ts))] = true;
    });
    var today = new Date();
    var todayNoon = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0, 0);

    /* Classic consecutive streak */
    var cCur = new Date(todayNoon.getTime());
    var classicStreak = 0;
    if(dayMap[toDayKey(cCur)]) {
      classicStreak = 1;
      cCur.setDate(cCur.getDate() - 1);
      while(dayMap[toDayKey(cCur)]) { classicStreak++; cCur.setDate(cCur.getDate() - 1); }
    } else {
      cCur.setDate(cCur.getDate() - 1);
      if(dayMap[toDayKey(cCur)]) {
        classicStreak = 1;
        cCur.setDate(cCur.getDate() - 1);
        while(dayMap[toDayKey(cCur)]) { classicStreak++; cCur.setDate(cCur.getDate() - 1); }
      }
    }

    /* Compassionate Grace Streak (1-day shield) */
    var gCur = new Date(todayNoon.getTime());
    var graceStreak = 0;
    var gapsUsed = 0;
    var graceUsed = false;
    if(dayMap[toDayKey(gCur)]) {
      graceStreak = 1;
      gCur.setDate(gCur.getDate() - 1);
    } else {
      gCur.setDate(gCur.getDate() - 1);
      if(dayMap[toDayKey(gCur)]) {
        graceStreak = 1;
        gCur.setDate(gCur.getDate() - 1);
      } else {
        gCur.setDate(gCur.getDate() - 1);
        if(dayMap[toDayKey(gCur)]) {
          graceStreak = 1;
          gapsUsed = 1;
          graceUsed = true;
          gCur.setDate(gCur.getDate() - 1);
        }
      }
    }
    if(graceStreak > 0) {
      while(true) {
        if(dayMap[toDayKey(gCur)]) {
          graceStreak++;
          gCur.setDate(gCur.getDate() - 1);
        } else if(gapsUsed === 0) {
          var peek = new Date(gCur.getTime());
          peek.setDate(peek.getDate() - 1);
          if(dayMap[toDayKey(peek)]) {
            gapsUsed = 1;
            graceUsed = true;
            gCur = peek;
          } else {
            break;
          }
        } else {
          break;
        }
      }
    }

    /* Weekly Rhythm (last 7 calendar days including today) */
    var weeklyDays = 0;
    var wCur = new Date(todayNoon.getTime());
    for(var i = 0; i < 7; i++) {
      if(dayMap[toDayKey(wCur)]) weeklyDays++;
      wCur.setDate(wCur.getDate() - 1);
    }
    return {
      classicStreak: classicStreak,
      graceStreak: graceStreak,
      graceUsed: graceUsed,
      weeklyDays: weeklyDays,
      weeklyGoal: weeklyGoal
    };
  }
  function getStreak() {
    var mode = (App.Config && App.Config.get) ? App.Config.get('momentumMode') : 'grace';
    var info = getMomentumInfo();
    return mode === 'classic' ? info.classicStreak : info.graceStreak;
  }
  function deleteSession(ts) {
    var all = loadAll();
    var idx = -1;
    for(var i = all.length - 1; i >= 0; i--) {
      if(all[i] && all[i].ts === ts) { idx = i; break; }
    }
    if(idx === -1) return false;
    all.splice(idx, 1);
    try { localStorage.setItem(SK, JSON.stringify(all)); } catch(e) {}
    return true;
  }
  function clearAll() {
    try { localStorage.removeItem(SK); } catch(e) {}
  }
  function exportData() {
    var all = loadAll();
    var achievements = [];
    try { achievements = JSON.parse(localStorage.getItem('whm_achievements')) || []; } catch(e) {}
    var config = {};
    try { config = JSON.parse(localStorage.getItem('whm_config')) || {}; } catch(e) {}
    var customPresets = {};
    try { customPresets = JSON.parse(localStorage.getItem('whm_custom_presets')) || {}; } catch(e) {}
    var journeyDone = {};
    try { journeyDone = JSON.parse(localStorage.getItem('whm_journey_done')) || {}; } catch(e) {}
    var boltHistory = [];
    try { boltHistory = JSON.parse(localStorage.getItem('whm_bolt_history')) || []; } catch(e) {}
    var favorites = [];
    try { favorites = JSON.parse(localStorage.getItem('whm_favorites')) || []; } catch(e) {}
    var routines = {};
    try { routines = JSON.parse(localStorage.getItem('whm_routines')) || {}; } catch(e) {}
    var theme = (App.Theme && App.Theme.get) ? App.Theme.get() : 'dark';
    var palette = (App.Config && App.Config.get) ? App.Config.get('palette') : 'ocean';
    var payload = {
      version: 5,
      exportedAt: new Date().toISOString(),
      history: all,
      achievements: achievements,
      config: config,
      customPresets: customPresets,
      journeyDone: journeyDone,
      boltHistory: boltHistory,
      favorites: favorites,
      routines: routines,
      theme: theme,
      palette: palette
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'breathe-backup-' + toDayKey(new Date()) + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
  function mergeByTs(existingArr, incomingArr, maxLen) {
    var map = {};
    (existingArr || []).forEach(function(item) { if(item && item.ts) map[item.ts] = item; });
    (incomingArr || []).forEach(function(item) { if(item && item.ts) map[item.ts] = item; });
    var out = Object.keys(map).sort(function(a, b) { return Number(a) - Number(b); }).map(function(k) { return map[k]; });
    return out.slice(-maxLen);
  }
  function importData(jsonString, mode) {
    try {
      var data = JSON.parse(jsonString);
      if(!data || (!Array.isArray(data.history) && !Array.isArray(data))) throw new Error('Invalid format: missing history data');
      var isMerge = mode === 'merge';
      var hist = Array.isArray(data) ? data : (data.history || []);
      if(Array.isArray(hist)) {
        var finalHist = isMerge ? mergeByTs(loadAll(), hist, MAX) : hist.slice(-MAX);
        localStorage.setItem(SK, JSON.stringify(finalHist));
      }
      if(data.achievements && Array.isArray(data.achievements)) {
        var ach = data.achievements;
        if(isMerge) {
          var curA = [];
          try { curA = JSON.parse(localStorage.getItem('whm_achievements')) || []; } catch(e) {}
          ach = curA.slice();
          data.achievements.forEach(function(id) { if(ach.indexOf(id) === -1) ach.push(id); });
        }
        localStorage.setItem('whm_achievements', JSON.stringify(ach));
      }
      if(data.config && typeof data.config === 'object') {
        localStorage.setItem('whm_config', JSON.stringify(data.config));
      }
      if(data.customPresets && typeof data.customPresets === 'object') {
        var cp = data.customPresets;
        if(isMerge) {
          var curCp = {};
          try { curCp = JSON.parse(localStorage.getItem('whm_custom_presets')) || {}; } catch(e) {}
          cp = Object.assign({}, curCp, cp);
        }
        localStorage.setItem('whm_custom_presets', JSON.stringify(cp));
      }
      if(data.journeyDone && typeof data.journeyDone === 'object') {
        var jd = data.journeyDone;
        if(isMerge) {
          var curJd = {};
          try { curJd = JSON.parse(localStorage.getItem('whm_journey_done')) || {}; } catch(e) {}
          jd = Object.assign({}, curJd, jd);
        }
        localStorage.setItem('whm_journey_done', JSON.stringify(jd));
      }
      if(data.boltHistory && Array.isArray(data.boltHistory)) {
        var curB = [];
        try { curB = JSON.parse(localStorage.getItem('whm_bolt_history')) || []; } catch(e) {}
        var finalB = isMerge ? mergeByTs(curB, data.boltHistory, 100) : data.boltHistory.slice(-100);
        localStorage.setItem('whm_bolt_history', JSON.stringify(finalB));
      }
      if(data.favorites && Array.isArray(data.favorites)) {
        localStorage.setItem('whm_favorites', JSON.stringify(data.favorites.slice(0, 4)));
      }
      if(data.routines && typeof data.routines === 'object') {
        var rt = data.routines;
        if(isMerge) {
          var curRt = {};
          try { curRt = JSON.parse(localStorage.getItem('whm_routines')) || {}; } catch(e) {}
          rt = Object.assign({}, curRt, rt);
        }
        localStorage.setItem('whm_routines', JSON.stringify(rt));
      }
      if(data.theme && App.Theme && App.Theme.apply) {
        var normTheme = data.theme === 'oled' ? 'oled' : 'dark';
        try { localStorage.setItem('pranayama_theme', normTheme); } catch(e) {}
        App.Theme.apply(normTheme);
      }
      if(App.Config) {
        App.Config.load();
        if(data.palette) { App.Config.set('palette', data.palette); App.Config.save(); }
        App.Config.populateInputs();
        if(App.Theme && App.Theme.applyPalette) App.Theme.applyPalette(App.Config.get('palette'));
        if(App.Theme && App.Theme.applyLowStim) App.Theme.applyLowStim(App.Config.get('lowStim'));
      }
      if(App.UI && App.UI.syncGuideStyle) App.UI.syncGuideStyle();
      if(App.UI && App.UI.updateStreakBadge) App.UI.updateStreakBadge();
      if(App.Bolt && App.Bolt.updateSettingsHint) {
        App.Bolt.updateSettingsHint();
      }
      if(App.Routines && App.Routines.rebuildSelectOptions) {
        App.Routines.rebuildSelectOptions();
        App.Routines.renderBuilderUI();
      }
      if(App.Presets) {
        if(App.Presets.rebuildCustomOptions) App.Presets.rebuildCustomOptions();
        if(App.Presets.updateJourneyLabels) App.Presets.updateJourneyLabels();
        if(App.Presets.updateSelect) App.Presets.updateSelect();
      }
      if(App.Favorites && App.Favorites.renderBar) App.Favorites.renderBar();
      return { success: true, count: hist.length };
    } catch(e) {
      return { success: false, error: e.message };
    }
  }
  return { record:record, stats:stats, bestHold:bestHold,
           recentBest:recentBest, setLastFeeling:setLastFeeling,
           setLastSleep:setLastSleep, setLastFocus:setLastFocus,
           getStreak:getStreak, getMomentumInfo:getMomentumInfo,
           deleteSession:deleteSession, clearAll:clearAll,
           exportData:exportData, importData:importData };
})();

/* ======== App.Achievements (Skill Trees) ======== */
App.Achievements = (function() {
  var SK = 'whm_achievements';
  var BRANCHES = [
    { id: 'retention',  name: 'Retention Mastery',  icon: '⏱️', subtitle: 'Prolong breath holds & CO₂ resilience' },
    { id: 'relaxation', name: 'Calm & Relaxation',  icon: '🌊', subtitle: 'Downshift, sleep & gentle resets' },
    { id: 'explorer',   name: 'Technique Explorer', icon: '🧭', subtitle: 'Try different styles, routines & journeys' },
    { id: 'rhythm',     name: 'Rhythm & Consistency', icon: '🔥', subtitle: 'Build sustainable daily & weekly habits' }
  ];
  var BADGES = [
    { id: 'first_breath',    branch: 'root',       parent: null,           tier: 0, title: 'First Step',          desc: 'Complete your first breathing session', icon: '🌱' },

    /* Retention Mastery branch */
    { id: 'hold_60',         branch: 'retention',  parent: 'first_breath', tier: 1, title: 'One-Minute Club',     desc: 'Achieve a retention hold of 60s+',      icon: '⏱️' },
    { id: 'hold_120',        branch: 'retention',  parent: 'hold_60',      tier: 2, title: 'Deep Diver (2m)',     desc: 'Reach a retention hold of 120s+',       icon: '🌊' },
    { id: 'overtake',        branch: 'retention',  parent: 'hold_60',      tier: 2, side: true, title: 'Shadow Hunter', desc: 'Overtake your personal best ghost pacer', icon: '👻' },
    { id: 'bolt_high',       branch: 'retention',  parent: 'hold_60',      tier: 2, side: true, title: 'CO₂ Resilient', desc: 'Hold past 40s to first urge or BOLT 40s+', icon: '🛡️' },
    { id: 'hold_180',        branch: 'retention',  parent: 'hold_120',     tier: 3, title: 'Trance State (3m)',   desc: 'Reach an extraordinary 180s+ hold',     icon: '🧘' },
    { id: 'hold_240',        branch: 'retention',  parent: 'hold_180',     tier: 4, title: 'Apnea Master (4m)',   desc: 'Shatter boundaries with a 240s+ hold',  icon: '🏔️' },
    /* [BLE_HR_DISABLED] { id: 'bio_diver', branch: 'retention', parent: 'hold_60', tier: 2, side: true, title: 'Mammalian Diver', desc: 'Trigger a 10+ BPM diving-reflex drop during a hold', icon: '🐬' }, */

    /* Calm & Relaxation branch */
    { id: 'sos_calm',        branch: 'relaxation', parent: 'first_breath', tier: 1, title: 'Storm Breaker',       desc: 'Complete an SOS or Grounding breath reset', icon: '🫧' },
    { id: 'calm_anchor',     branch: 'relaxation', parent: 'sos_calm',     tier: 2, title: 'Calm Anchor',         desc: 'Complete 3 calming breath sessions',    icon: '🪷' },
    { id: 'night_owl',       branch: 'relaxation', parent: 'calm_anchor',  tier: 3, title: 'Zen Slumber',         desc: 'Complete a relaxing session in Sleep Mode', icon: '🌙' },
    { id: 'focus_block',     branch: 'relaxation', parent: 'calm_anchor',  tier: 3, side: true, title: 'Deep Runway', desc: 'Complete a post-breath Focus Timer block', icon: '🎯' },

    /* Technique Explorer branch */
    { id: 'explore_3',       branch: 'explorer',   parent: 'first_breath', tier: 1, title: 'Curious Breather',    desc: 'Try 3 different breathing protocols',   icon: '🔍' },
    { id: 'explore_6',       branch: 'explorer',   parent: 'explore_3',    tier: 2, title: 'Style Explorer',      desc: 'Try 6 different breathing protocols',   icon: '🧭' },
    { id: 'routine_builder', branch: 'explorer',   parent: 'explore_3',    tier: 2, side: true, title: 'Routine Architect', desc: 'Complete a Multi-Phase Routine', icon: '⛓️' },
    { id: 'flow_master',     branch: 'explorer',   parent: 'explore_6',    tier: 3, title: 'Harmonic Resonance',  desc: 'Achieve 90%+ Cadence Flow sync',        icon: '✨' },
    { id: 'journey_grad',    branch: 'explorer',   parent: 'explore_6',    tier: 3, side: true, title: 'Journey Graduate', desc: 'Complete all 7 days of the Intro Journey', icon: '🎓' },

    /* Rhythm & Consistency branch */
    { id: 'streak_3',        branch: 'rhythm',     parent: 'first_breath', tier: 1, title: 'Ignition (3-Day)',    desc: 'Maintain a 3-day practice streak',      icon: '🔥' },
    { id: 'weekly_rhythm',   branch: 'rhythm',     parent: 'first_breath', tier: 1, side: true, title: 'Steady Rhythm', desc: 'Reach your weekly practice rhythm goal', icon: '🌿' },
    { id: 'streak_7',        branch: 'rhythm',     parent: 'streak_3',     tier: 2, title: 'Week of Prana',       desc: 'Reach a 7-day daily breathing streak',  icon: '⚡' },
    { id: 'sessions_10',     branch: 'rhythm',     parent: 'streak_3',     tier: 2, side: true, title: 'Consistent Warrior', desc: 'Complete 10 total breathing sessions', icon: '🥉' },
    { id: 'streak_30',       branch: 'rhythm',     parent: 'streak_7',     tier: 3, title: 'Iron Will (30-Day)',  desc: 'Master consistency with a 30-day streak', icon: '👑' },
    { id: 'sessions_50',     branch: 'rhythm',     parent: 'sessions_10',  tier: 3, side: true, title: 'Breath Alchemist', desc: 'Complete 50 total breathing sessions', icon: '🥇' }
  ];

  var CALMING_IDS = {
    fourSevenEight: true, coherent: true, physio_sigh: true,
    bhramari: true, sleep_winddown: true, adhd_sos: true, adhd_just_five: true
  };
  var CALMING_MATCH = /4-7-8|coherent|physiological sigh|bhramari|humming|sleep wind-down|sos sigh|just 5 breaths|rumination/i;

  function loadUnlocked() {
    try { return JSON.parse(localStorage.getItem(SK)) || []; } catch(e) { return []; }
  }

  function saveUnlocked(arr) {
    try { localStorage.setItem(SK, JSON.stringify(arr)); } catch(e) {}
  }

  function isUnlocked(id) {
    return loadUnlocked().indexOf(id) !== -1;
  }

  function unlock(id) {
    var arr = loadUnlocked();
    if (arr.indexOf(id) === -1) {
      arr.push(id);
      saveUnlocked(arr);
      var b = BADGES.find(function(x) { return x.id === id; });
      if (b) showToast(b);
      return true;
    }
    return false;
  }

  var toastQueue = [], toastActive = false;

  function showNextToast() {
    if(toastActive || !toastQueue.length) return;
    var badge = toastQueue.shift();
    var el = document.getElementById('achievement-toast');
    if (!el) { toastQueue = []; return; }
    toastActive = true;
    var iconEl = document.getElementById('achieve-toast-icon');
    var titleEl = document.getElementById('achieve-toast-name');
    var descEl = document.getElementById('achieve-toast-desc');
    if (iconEl) iconEl.textContent = badge.icon;
    if (titleEl) titleEl.textContent = badge.title;
    if (descEl) descEl.textContent = badge.desc;

    el.classList.remove('hidden');
    requestAnimationFrame(function() {
      el.classList.add('toast-in');
    });
    try { App.Audio.playMilestoneChime(); } catch(e) {}
    if (App.Config && App.Config.get('vibration') === 'on' && navigator.vibrate) {
      try { navigator.vibrate([60, 40, 100]); } catch(e) {}
    }

    setTimeout(function() {
      el.classList.remove('toast-in');
      setTimeout(function() {
        el.classList.add('hidden');
        toastActive = false;
        showNextToast();
      }, 450);
    }, 3800);
  }

  function showToast(badge) {
    if (!badge) return;
    if (App.Config && App.Config.get('lowStim') === 'on') return;
    toastQueue.push(badge);
    showNextToast();
  }

  function computeAggregateProgress() {
    var st = (App.History && App.History.stats) ? App.History.stats() : { sessions: 0, best: 0, all: [] };
    var all = st.all || [];
    var distinctMap = {};
    var calmingCount = 0;
    var hasRoutine = false;
    all.forEach(function(s) {
      if(!s) return;
      var pid = String(s.presetId || '').trim();
      var pLbl = String(s.preset || '').trim();
      if(pid) distinctMap[pid.toLowerCase()] = true;
      else if(pLbl && pLbl.toLowerCase() !== 'custom') distinctMap[pLbl.toLowerCase()] = true;
      if(s.isRoutine) hasRoutine = true;
      var isCalm = (pid && CALMING_IDS[pid]) ||
                   CALMING_MATCH.test(pLbl) ||
                   s.preState === 'overwhelmed' || s.preState === 'wired';
      if(isCalm) calmingCount++;
    });
    var distinctCount = Object.keys(distinctMap).length;
    var boltBest = (App.Bolt && App.Bolt.getBest) ? App.Bolt.getBest() : 0;
    var jDone = (App.Presets && App.Presets.getJourneyDone) ? App.Presets.getJourneyDone() : {};
    var journeyCount = Object.keys(jDone).filter(function(k) { return !!jDone[k]; }).length;
    var streak = (App.History && App.History.getStreak) ? App.History.getStreak() : 0;
    var momInfo = (App.History && App.History.getMomentumInfo) ? App.History.getMomentumInfo() : { weeklyDays: 0, weeklyGoal: 4 };
    return {
      totalSessions: st.sessions || 0,
      bestHold: st.best || 0,
      distinctProtocols: distinctCount,
      calmingSessions: calmingCount,
      hasRoutine: hasRoutine,
      boltBest: boltBest,
      journeyCount: journeyCount,
      streak: streak,
      weeklyDays: momInfo.weeklyDays || 0,
      weeklyGoal: momInfo.weeklyGoal || 4
    };
  }

  function formatBadgeProgress(id, agg) {
    var cur = 0, target = 0, unit = '';
    switch(id) {
      case 'first_breath':    cur = agg.totalSessions; target = 1; break;
      case 'hold_60':         cur = Math.round(agg.bestHold); target = 60; unit = 's'; break;
      case 'hold_120':        cur = Math.round(agg.bestHold); target = 120; unit = 's'; break;
      case 'hold_180':        cur = Math.round(agg.bestHold); target = 180; unit = 's'; break;
      case 'hold_240':        cur = Math.round(agg.bestHold); target = 240; unit = 's'; break;
      case 'bolt_high':       cur = Math.round(agg.boltBest); target = 40; unit = 's'; break;
      case 'calm_anchor':     cur = agg.calmingSessions; target = 3; break;
      case 'explore_3':       cur = agg.distinctProtocols; target = 3; break;
      case 'explore_6':       cur = agg.distinctProtocols; target = 6; break;
      case 'journey_grad':    cur = agg.journeyCount; target = 7; unit = 'd'; break;
      case 'streak_3':        cur = agg.streak; target = 3; unit = 'd'; break;
      case 'streak_7':        cur = agg.streak; target = 7; unit = 'd'; break;
      case 'streak_30':       cur = agg.streak; target = 30; unit = 'd'; break;
      case 'weekly_rhythm':   cur = agg.weeklyDays; target = Math.max(1, agg.weeklyGoal); unit = 'd'; break;
      case 'sessions_10':     cur = agg.totalSessions; target = 10; break;
      case 'sessions_50':     cur = agg.totalSessions; target = 50; break;
      default: return { text: '', pct: 0 };
    }
    var capped = Math.min(cur, target);
    return {
      text: capped + unit + ' / ' + target + unit,
      pct: Math.min(100, Math.round((capped / Math.max(1, target)) * 100))
    };
  }

  function check(ctx) {
    ctx = ctx || {};
    var agg = computeAggregateProgress();
    var totalSessions = Math.max(ctx.totalSessions || 0, agg.totalSessions);
    var sessionBest = Math.max(ctx.sessionBest || 0, agg.bestHold);
    var streak = Math.max(ctx.streak || 0, agg.streak);
    var maxUrge = Math.max(ctx.maxUrge || 0, agg.boltBest);
    var newlyUnlocked = [];

    function tryUnlock(id, cond) {
      if (cond && !isUnlocked(id)) {
        if (unlock(id)) newlyUnlocked.push(id);
      }
    }

    tryUnlock('first_breath', totalSessions >= 1);
    tryUnlock('streak_3', streak >= 3);
    tryUnlock('streak_7', streak >= 7);
    tryUnlock('streak_30', streak >= 30);
    tryUnlock('hold_60', sessionBest >= 60);
    tryUnlock('hold_120', sessionBest >= 120);
    tryUnlock('hold_180', sessionBest >= 180);
    tryUnlock('hold_240', sessionBest >= 240);
    tryUnlock('overtake', !!ctx.ghostOvertaken);
    tryUnlock('flow_master', (ctx.flowScore || 0) >= 90);
    tryUnlock('bolt_high', maxUrge >= 40);
    tryUnlock('sessions_10', totalSessions >= 10);
    tryUnlock('sessions_50', totalSessions >= 50);
    tryUnlock('night_owl', !!ctx.isSleep);
    /* [BLE_HR_DISABLED] tryUnlock('bio_diver', (ctx.maxHoldDrop || 0) >= 10); */
    tryUnlock('sos_calm', !!ctx.isSosOrGrounding);
    tryUnlock('calm_anchor', agg.calmingSessions >= 3);
    tryUnlock('focus_block', !!ctx.isFocusBlock);
    tryUnlock('weekly_rhythm', !!ctx.weeklyGoalMet || (agg.weeklyDays >= agg.weeklyGoal && agg.totalSessions > 0));
    tryUnlock('explore_3', agg.distinctProtocols >= 3);
    tryUnlock('explore_6', agg.distinctProtocols >= 6);
    tryUnlock('routine_builder', !!ctx.isRoutine || agg.hasRoutine);
    tryUnlock('journey_grad', agg.journeyCount >= 7);

    return newlyUnlocked;
  }

  function getAll() {
    var un = loadUnlocked();
    return BADGES.map(function(b) {
      return {
        id: b.id,
        branch: b.branch,
        parent: b.parent,
        tier: b.tier,
        side: !!b.side,
        title: b.title,
        desc: b.desc,
        icon: b.icon,
        unlocked: un.indexOf(b.id) !== -1
      };
    });
  }

  function getTrees() {
    var un = loadUnlocked();
    var agg = computeAggregateProgress();
    var unlockedSet = {};
    un.forEach(function(id) { unlockedSet[id] = true; });

    function enrich(b) {
      var isUn = !!unlockedSet[b.id];
      var parentDone = !b.parent || !!unlockedSet[b.parent];
      var prog = isUn ? { text: '', pct: 100 } : formatBadgeProgress(b.id, agg);
      return {
        id: b.id,
        branch: b.branch,
        parent: b.parent,
        tier: b.tier,
        side: !!b.side,
        title: b.title,
        desc: b.desc,
        icon: b.icon,
        unlocked: isUn,
        available: !isUn && parentDone,
        progressText: prog.text,
        progressPct: prog.pct
      };
    }

    var rootBadge = BADGES.find(function(b) { return b.branch === 'root'; });
    var branches = BRANCHES.map(function(br) {
      var nodes = BADGES.filter(function(b) { return b.branch === br.id; }).map(enrich);
      var doneCount = nodes.filter(function(n) { return n.unlocked; }).length;
      return {
        id: br.id,
        name: br.name,
        icon: br.icon,
        subtitle: br.subtitle,
        unlockedCount: doneCount,
        totalCount: nodes.length,
        nodes: nodes
      };
    });

    return {
      root: rootBadge ? enrich(rootBadge) : null,
      branches: branches,
      totalUnlocked: BADGES.filter(function(b) { return !!unlockedSet[b.id]; }).length,
      totalBadges: BADGES.length
    };
  }

  return {
    isUnlocked: isUnlocked,
    unlock: unlock,
    check: check,
    getAll: getAll,
    getTrees: getTrees,
    showToast: showToast
  };
})();

/* ======== App.Liquid ========
   Liquid-metal blob rendered with Three.js (vendored ./three.module.min.js,
   cached by the service worker): a noise-displaced icosphere with a PBR
   metal material and a procedural studio environment map. Quality adapts
   to measured frame times (resolution → geometry → bloom). Falls back to
   the plain SVG circle when module import / WebGL fails or
   prefers-reduced-motion is set. */
App.Liquid = (function() {
  var THREE = null;
  var canvas, renderer, scene, camera, mesh, material;
  var geoHigh = null, geoLow = null;
  var envRT = null, envIsLight = null;
  var enabled = false, rafId = null, lastT = 0, timePhase = 0;
  var lowStimOff = false;
  var atmosphereEl = null;

  /* animated params (same semantics as the previous engine) */
  var cur    = { scale:0.45, color:[0.39,0.45,0.55], agitation:0.3 };
  var target = { scale:0.45, color:[0.39,0.45,0.55], agitation:0.3 };
  var mode = 'drift';            /* 'drift' | 'breath' | 'fixed' */
  var driftBase = 0.45, driftAmp = 0.04, driftSpeed = 0.18;
  var breathScale = 0, prevScale = 0.45;
  var lastRenderT = 0;

  var pressure = 0;   /* 0..1.3: retention-hold tension */
  var uniforms = {
    uTime: { value: 0 },
    uAmp:  { value: 0.06 },
    uFreq: { value: 1.65 },
    uLava: { value: 0 }
  };

  /* ---- adaptive quality ---- */
  var TIERS = [
    { dpr: 1.0,  low: true,  bloom: false },
    { dpr: 1.5,  low: false, bloom: false },
    { dpr: 2.0,  low: false, bloom: true  }
  ];
  var isMobile = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  var tier = isMobile ? 1 : 2;
  var maxTier = isMobile ? 1 : 2;
  var frameEMA = 16, evalCounter = 0;

  /* ---- gyro / camera drift ---- */
  var gyro = { x:0, y:0, tx:0, ty:0 };

  /* ---- particles ---- */
  var P_MAX = 220;
  var pts = null, pData = null, pGeo = null;

  /* ---- bloom (compact custom composer, high tier only) ---- */
  var bloom = null;

  var NOISE_GLSL = [
    'vec3 permute3(vec3 x){ return mod(((x*34.0)+1.0)*x, 289.0); }',
    'vec4 permute4(vec4 x){ return mod(((x*34.0)+1.0)*x, 289.0); }',
    'vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }',
    'float snoise(vec3 v){',
    '  const vec2 C = vec2(1.0/6.0, 1.0/3.0);',
    '  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);',
    '  vec3 i  = floor(v + dot(v, C.yyy));',
    '  vec3 x0 = v - i + dot(i, C.xxx);',
    '  vec3 g = step(x0.yzx, x0.xyz);',
    '  vec3 l = 1.0 - g;',
    '  vec3 i1 = min(g.xyz, l.zxy);',
    '  vec3 i2 = max(g.xyz, l.zxy);',
    '  vec3 x1 = x0 - i1 + 1.0*C.xxx;',
    '  vec3 x2 = x0 - i2 + 2.0*C.xxx;',
    '  vec3 x3 = x0 - 1.0 + 3.0*C.xxx;',
    '  i = mod(i, 289.0);',
    '  vec4 p = permute4(permute4(permute4(',
    '        i.z + vec4(0.0, i1.z, i2.z, 1.0))',
    '      + i.y + vec4(0.0, i1.y, i2.y, 1.0))',
    '      + i.x + vec4(0.0, i1.x, i2.x, 1.0));',
    '  float n_ = 1.0/7.0;',
    '  vec3 ns = n_ * D.wyz - D.xzx;',
    '  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);',
    '  vec4 x_ = floor(j * ns.z);',
    '  vec4 y_ = floor(j - 7.0 * x_);',
    '  vec4 x = x_ * ns.x + ns.yyyy;',
    '  vec4 y = y_ * ns.x + ns.yyyy;',
    '  vec4 h = 1.0 - abs(x) - abs(y);',
    '  vec4 b0 = vec4(x.xy, y.xy);',
    '  vec4 b1 = vec4(x.zw, y.zw);',
    '  vec4 s0 = floor(b0)*2.0 + 1.0;',
    '  vec4 s1 = floor(b1)*2.0 + 1.0;',
    '  vec4 sh = -step(h, vec4(0.0));',
    '  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;',
    '  vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;',
    '  vec3 p0 = vec3(a0.xy, h.x);',
    '  vec3 p1 = vec3(a0.zw, h.y);',
    '  vec3 p2 = vec3(a1.xy, h.z);',
    '  vec3 p3 = vec3(a1.zw, h.w);',
    '  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));',
    '  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;',
    '  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);',
    '  m = m * m;',
    '  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));',
    '}',
    'float liquidFbm(vec3 p){',
    '  float a = 0.6, r = 0.0;',
    '  for(int i = 0; i < 3; i++){ r += a * snoise(p); p = p*2.05 + vec3(11.3); a *= 0.5; }',
    '  return r;',
    '}',
    'float liquidNoise(vec3 p){',
    '  return liquidFbm(p * uFreq + vec3(uTime*0.35, uTime*0.27, uTime*0.19));',
    '}',
    'vec3 liquidOrth(vec3 v){ return abs(v.x) > 0.9 ? vec3(0.0,1.0,0.0) : vec3(1.0,0.0,0.0); }'
  ].join('\n');

  function hexToRgb(hex) {
    var h = hex.replace('#','');
    return [
      parseInt(h.substr(0,2),16)/255,
      parseInt(h.substr(2,2),16)/255,
      parseInt(h.substr(4,2),16)/255
    ];
  }

  function wrapperClass(on) {
    var w = document.getElementById('circle-wrapper');
    if(w) w.classList.toggle('liquid-on', on);
  }

  function disable() {
    enabled = false;
    stopLoop();
    if(canvas) canvas.classList.add('hidden');
    wrapperClass(false);
  }

  function setLowStim(on) {
    lowStimOff = !!on;
    if(lowStimOff) {
      stopLoop();
      if(canvas) canvas.classList.add('hidden');
      wrapperClass(false);
    } else {
      if(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if(renderer) {
        enabled = true;
        if(canvas) canvas.classList.remove('hidden');
        wrapperClass(true);
        startLoop();
      } else if(canvas) {
        init();
      }
    }
  }

  /* procedural studio environment: gradient sky + softbox highlights */
  function makeEnv() {
    var cv = document.createElement('canvas');
    cv.width = 512; cv.height = 256;
    var ctx = cv.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#0a0d18'); g.addColorStop(0.45, '#4d5b78'); g.addColorStop(1, '#0c101c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
    /* softboxes */
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fillRect(64, 28, 140, 58);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(330, 52, 104, 38);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(0, 214, 512, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(180, 120, 90, 30);
    var tex = new THREE.CanvasTexture(cv);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    var pm = new THREE.PMREMGenerator(renderer);
    var rt = pm.fromEquirectangular(tex);
    pm.dispose();
    tex.dispose();
    return rt;
  }

  function syncEnv() {
    if(envRT) return;
    envRT = makeEnv();
    envIsLight = false;
    scene.environment = envRT.texture;
  }

  function makeMaterial() {
    var m = new THREE.MeshPhysicalMaterial({
      color: 0xccd2da, metalness: 1.0, roughness: 0.16,
      envMapIntensity: 1.5, clearcoat: 0.5, clearcoatRoughness: 0.25
    });
    m.onBeforeCompile = function(shader) {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uAmp  = uniforms.uAmp;
      shader.uniforms.uFreq = uniforms.uFreq;
      shader.uniforms.uLava = uniforms.uLava;
      shader.vertexShader =
        'uniform float uTime; uniform float uAmp; uniform float uFreq;\n' +
        'varying float vLiquidNoise;\n' + NOISE_GLSL + '\n' +
        shader.vertexShader
          .replace('#include <beginnormal_vertex>', [
            'float lqE = 0.14;',
            'vec3 lqT1 = normalize(cross(normal, liquidOrth(normal)));',
            'vec3 lqT2 = normalize(cross(normal, lqT1));',
            'float lqF0 = liquidNoise(position);',
            'float lqF1 = liquidNoise(position + lqT1*lqE);',
            'float lqF2 = liquidNoise(position + lqT2*lqE);',
            'vec3 lqP0 = position + normal * lqF0 * uAmp;',
            'vec3 lqP1 = (position + lqT1*lqE) + normal * lqF1 * uAmp;',
            'vec3 lqP2 = (position + lqT2*lqE) + normal * lqF2 * uAmp;',
            'vec3 lqN = normalize(cross(lqP1 - lqP0, lqP2 - lqP0));',
            'if(dot(lqN, normal) < 0.0) lqN = -lqN;',
            'vLiquidNoise = lqF0 * 0.5 + 0.5;',
            'vec3 objectNormal = lqN;',
            '#ifdef USE_TANGENT',
            'vec3 objectTangent = vec3( tangent.xyz );',
            '#endif'
          ].join('\n'))
          .replace('#include <begin_vertex>',
            'vec3 transformed = position + normal * lqF0 * uAmp;');
      shader.fragmentShader =
        'uniform float uLava;\nvarying float vLiquidNoise;\n' +
        shader.fragmentShader
          .replace('#include <emissivemap_fragment>',
            '#include <emissivemap_fragment>\n' +
            'totalEmissiveRadiance *= mix(1.0, smoothstep(0.42, 0.78, vLiquidNoise) * 2.2, uLava);');
    };
    return m;
  }

  /* map the configured look + current phase color onto the PBR material */
  var lookApplied = '';
  function applyLook() {
    var look = App.Config.get('material');
    var c = cur.color;
    var eFac = 0.05 + 0.16 * pressure;
    if(look !== lookApplied) {
      lookApplied = look;
      var hadIrid = material.iridescence > 0;
      material.iridescence = look === 'aurora' ? 1.0 : 0.0;
      material.iridescenceIOR = 1.6;
      material.metalness = look === 'lava' ? 0.55 : 1.0;
      material.roughness = look === 'lava' ? 0.5 : (look === 'gold' ? 0.18 : 0.15);
      material.envMapIntensity = look === 'lava' ? 0.5 : 1.5;
      uniforms.uLava.value = look === 'lava' ? 1 : 0;
      if((material.iridescence > 0) !== hadIrid) material.needsUpdate = true;
    }
    if(look === 'gold') {
      material.color.setRGB(0.97*0.85 + c[0]*0.15, 0.76*0.85 + c[1]*0.15, 0.31*0.85 + c[2]*0.15);
      material.emissive.setRGB(c[0]*eFac, c[1]*eFac, c[2]*eFac);
    } else if(look === 'lava') {
      material.color.setRGB(0.09, 0.07, 0.08);
      material.emissive.setRGB(c[0], c[1], c[2]);
    } else if(look === 'aurora') {
      material.color.setRGB(0.14 + c[0]*0.25, 0.16 + c[1]*0.25, 0.21 + c[2]*0.25);
      material.emissive.setRGB(c[0]*eFac, c[1]*eFac, c[2]*eFac);
    } else { /* chrome */
      material.color.setRGB(0.62 + c[0]*0.38, 0.64 + c[1]*0.36, 0.68 + c[2]*0.32);
      material.emissive.setRGB(c[0]*eFac, c[1]*eFac, c[2]*eFac);
    }
  }

  /* ---- particles: breath mist + record burst ---- */
  function makeParticleTexture() {
    var cv = document.createElement('canvas');
    cv.width = 64; cv.height = 64;
    var ctx = cv.getContext('2d');
    var g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(cv);
  }

  function initParticles() {
    pGeo = new THREE.BufferGeometry();
    var pos = new Float32Array(P_MAX * 3);
    var col = new Float32Array(P_MAX * 3);
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    pData = [];
    for(var i = 0; i < P_MAX; i++) {
      pData.push({ x:0, y:0, z:0, vx:0, vy:0, vz:0, life:0, max:1, r:0, g:0, b:0 });
      pos[i*3+1] = 9999;
    }
    var mat = new THREE.PointsMaterial({
      size: 0.055, sizeAttenuation: true, map: makeParticleTexture(),
      vertexColors: true, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    pts = new THREE.Points(pGeo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
  }

  function spawnParticle(outward, speed, colr, spread) {
    for(var i = 0; i < P_MAX; i++) {
      var p = pData[i];
      if(p.life > 0) continue;
      var th = Math.random()*Math.PI*2;
      var ph = Math.acos(2*Math.random() - 1);
      var dx = Math.sin(ph)*Math.cos(th), dy = Math.sin(ph)*Math.sin(th), dz = Math.cos(ph);
      var r0 = outward ? cur.scaleWorld() : 2.0 + Math.random()*0.6;
      p.x = dx*r0; p.y = dy*r0; p.z = dz*r0;
      var v = (outward ? 1 : -1) * speed * (0.7 + Math.random()*0.6);
      p.vx = dx*v + (Math.random()-0.5)*spread;
      p.vy = dy*v + (Math.random()-0.5)*spread;
      p.vz = dz*v + (Math.random()-0.5)*spread;
      p.max = 1.1 + Math.random()*0.9;
      p.life = p.max;
      p.r = colr[0]; p.g = colr[1]; p.b = colr[2];
      return;
    }
  }

  function updateParticles(dt) {
    if(!pGeo) return;
    var pos = pGeo.attributes.position.array;
    var col = pGeo.attributes.color.array;
    for(var i = 0; i < P_MAX; i++) {
      var p = pData[i];
      if(p.life <= 0) { pos[i*3+1] = 9999; continue; }
      p.life -= dt;
      p.x += p.vx*dt; p.y += p.vy*dt; p.z += p.vz*dt;
      pos[i*3] = p.x; pos[i*3+1] = p.y; pos[i*3+2] = p.z;
      var a = Math.max(0, p.life / p.max) * 0.55;
      col[i*3] = p.r*a; col[i*3+1] = p.g*a; col[i*3+2] = p.b*a;
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
  }

  /* golden celebration burst (new record) */
  function burst() {
    if(!enabled) return;
    for(var i = 0; i < 130; i++) {
      spawnParticle(true, 1.6 + Math.random()*1.2, [1.0, 0.84, 0.30], 0.5);
    }
  }

  /* harmonic milestone / ghost overtake pulse */
  function pulse(colorRgb) {
    if(!enabled) return;
    var c = colorRgb || [0.4, 0.8, 1.0];
    for(var i = 0; i < 50; i++) {
      spawnParticle(true, 1.2 + Math.random()*0.8, c, 0.4);
    }
  }

  /* ---- compact bloom: scene RT → bright → blur ×2 → composite ---- */
  function makeBloom(w, h) {
    var bw = Math.max(1, w >> 2), bh = Math.max(1, h >> 2);
    var rtScene = new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { samples: 2 });
    var rtA = new THREE.WebGLRenderTarget(bw, bh);
    var rtB = new THREE.WebGLRenderTarget(bw, bh);
    var quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    var quadGeo = new THREE.PlaneGeometry(2, 2);
    function quad(fs, unis) {
      var m = new THREE.ShaderMaterial({
        uniforms: unis, depthTest: false, depthWrite: false, transparent: true,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: fs
      });
      var msh = new THREE.Mesh(quadGeo, m);
      var sc = new THREE.Scene(); sc.add(msh);
      return { scene: sc, mat: m };
    }
    var bright = quad(
      'uniform sampler2D tex; varying vec2 vUv;' +
      'void main(){ vec4 c = texture2D(tex, vUv);' +
      '  float l = max(max(c.r, c.g), c.b);' +
      '  float f = smoothstep(0.72, 1.15, l);' +
      '  gl_FragColor = vec4(c.rgb*f, 1.0); }',
      { tex: { value: rtScene.texture } });
    var blur = quad(
      'uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;' +
      'void main(){ vec3 s = texture2D(tex, vUv).rgb * 0.227;' +
      '  s += (texture2D(tex, vUv + dir*1.384).rgb + texture2D(tex, vUv - dir*1.384).rgb) * 0.316;' +
      '  s += (texture2D(tex, vUv + dir*3.230).rgb + texture2D(tex, vUv - dir*3.230).rgb) * 0.070;' +
      '  gl_FragColor = vec4(s, 1.0); }',
      { tex: { value: rtA.texture }, dir: { value: new THREE.Vector2() } });
    var combine = quad(
      'uniform sampler2D tScene; uniform sampler2D tBloom; varying vec2 vUv;' +
      'void main(){ vec4 c = texture2D(tScene, vUv);' +
      '  vec3 b = texture2D(tBloom, vUv).rgb * 0.85;' +
      '  float ba = max(max(b.r, b.g), b.b);' +
      '  gl_FragColor = vec4(c.rgb + b, max(c.a, min(1.0, ba))); }',
      { tScene: { value: rtScene.texture }, tBloom: { value: rtB.texture } });
    return {
      rtScene: rtScene, rtA: rtA, rtB: rtB, quadCam: quadCam,
      bright: bright, blur: blur, combine: combine,
      setSize: function(w2, h2) {
        var bw2 = Math.max(1, w2 >> 2), bh2 = Math.max(1, h2 >> 2);
        rtScene.setSize(Math.max(1, w2), Math.max(1, h2)); rtA.setSize(bw2, bh2); rtB.setSize(bw2, bh2);
      },
      dispose: function() { rtScene.dispose(); rtA.dispose(); rtB.dispose(); }
    };
  }

  function renderWithBloom() {
    var w = renderer.domElement.width, h = renderer.domElement.height;
    if(bloom.rtScene.width !== w || bloom.rtScene.height !== h) bloom.setSize(w, h);
    renderer.setRenderTarget(bloom.rtScene);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(bloom.rtA);
    renderer.render(bloom.bright.scene, bloom.quadCam);
    bloom.blur.mat.uniforms.tex.value = bloom.rtA.texture;
    bloom.blur.mat.uniforms.dir.value.set(1/(w>>2), 0);
    renderer.setRenderTarget(bloom.rtB);
    renderer.render(bloom.blur.scene, bloom.quadCam);
    bloom.blur.mat.uniforms.tex.value = bloom.rtB.texture;
    bloom.blur.mat.uniforms.dir.value.set(0, 1/(h>>2));
    renderer.setRenderTarget(bloom.rtA);
    renderer.render(bloom.blur.scene, bloom.quadCam);
    bloom.combine.mat.uniforms.tBloom.value = bloom.rtA.texture;
    renderer.setRenderTarget(null);
    renderer.render(bloom.combine.scene, bloom.quadCam);
  }

  /* ---- adaptive quality ---- */
  function applyTier() {
    var t = TIERS[tier];
    var dpr = Math.min(window.devicePixelRatio || 1, t.dpr);
    renderer.setPixelRatio(dpr);
    resize(true);
    if(mesh) mesh.geometry = t.low ? geoLow : geoHigh;
  }

  function evaluateQuality(dt) {
    frameEMA += (dt*1000 - frameEMA) * 0.04;
    if(++evalCounter < 120) return;
    evalCounter = 0;
    if(frameEMA > 25 && tier > 0) { tier--; applyTier(); }
    else if(frameEMA < 11 && tier < maxTier) { tier++; applyTier(); }
  }

  function resize(force) {
    if(!renderer || !canvas) return;
    var rect = canvas.getBoundingClientRect();
    var w = Math.max(1, Math.round(rect.width));
    var h = Math.max(1, Math.round(rect.height));
    var cw = renderer.domElement.width, dpr = renderer.getPixelRatio();
    if(force || Math.abs(cw - w*dpr) > 1) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }

  cur.scaleWorld = function() { return 0.40 + 0.45 * cur.scale; };

  function startLoop() {
    if(!enabled || rafId !== null || document.hidden) return;
    lastT = performance.now();
    rafId = requestAnimationFrame(frame);
  }
  function stopLoop() {
    if(rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
  }

  function frame(nowMs) {
    rafId = null;
    if(!enabled) return;

    var st = (window.App && App.Session) ? App.Session.getState() : '';
    var hasModalOpen = ['disclaimer-overlay','stats-overlay','victory-overlay','bolt-overlay'].some(function(id) {
      var el = document.getElementById(id);
      return el && !el.classList.contains('hidden');
    });
    if(hasModalOpen && (nowMs - lastRenderT) < 400) {
      rafId = requestAnimationFrame(frame);
      return;
    }
    var isStatic = (st === STATES.HOLD || st === STATES.SLEEPING || st === STATES.PAUSED);
    var isIdle = (st === STATES.IDLE || st === STATES.SESSION_COMPLETE);
    if((isStatic && (nowMs - lastRenderT) < 33) || (isIdle && (nowMs - lastRenderT) < 42)) {
      rafId = requestAnimationFrame(frame);
      return;
    }
    lastRenderT = nowMs;

    var dt = Math.min(0.1, (nowMs - lastT) / 1000);
    lastT = nowMs;

    if(mode === 'breath') target.scale = breathScale;
    else if(mode === 'drift') {
      target.scale = driftBase + driftAmp * Math.sin(nowMs * 0.001 * driftSpeed * 6.283);
    }
    var k  = 1 - Math.exp(-dt * 4);
    var kS = mode === 'breath' ? 1 - Math.exp(-dt * 10) : k;
    prevScale = cur.scale;
    cur.scale     += (target.scale - cur.scale) * kS;
    cur.agitation += (target.agitation - cur.agitation) * k;
    for(var i = 0; i < 3; i++) cur.color[i] += (target.color[i] - cur.color[i]) * k;

    /* liquid motion: time advances faster when agitated; retention
       pressure adds tension and a heartbeat pulse near the target */
    var agitEff = Math.min(1, cur.agitation + pressure * 0.35);
    timePhase += dt * (0.22 + 0.85 * agitEff);
    uniforms.uTime.value = timePhase;
    uniforms.uAmp.value  = 0.025 + 0.095 * agitEff;

    var s = cur.scaleWorld();
    if(pressure > 0.25) {
      s *= 1 + 0.018 * pressure * Math.sin(nowMs * 0.0055);
    }
    mesh.scale.setScalar(s);
    applyLook();
    syncEnv();

    /* camera: slow drift + gyro parallax */
    gyro.x += (gyro.tx - gyro.x) * (1 - Math.exp(-dt * 3));
    gyro.y += (gyro.ty - gyro.y) * (1 - Math.exp(-dt * 3));
    var ct = nowMs * 0.001 * 0.05;
    camera.position.set(
      Math.sin(ct) * 0.22 + gyro.x,
      Math.cos(ct * 0.8) * 0.15 + gyro.y,
      4.1
    );
    camera.lookAt(0, 0, 0);

    /* breath mist: emit while the blob is moving */
    var delta = cur.scale - prevScale;
    if(mode === 'breath' && Math.abs(delta) > 0.0004 && cur.agitation > 0.3) {
      var outward = delta < 0;  /* shrinking blob = exhale = mist flows out */
      if(Math.random() < 0.65) {
        spawnParticle(outward, 0.55, cur.color, 0.25);
      }
    }
    updateParticles(dt);

    /* atmosphere breathes with the blob */
    if(atmosphereEl) {
      atmosphereEl.style.transform = 'scale(' + (0.85 + 0.3 * cur.scale).toFixed(3) + ')';
    }

    resize(false);
    if(TIERS[tier].bloom && bloom) renderWithBloom();
    else {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    }
    if(!hasModalOpen && !isStatic && !isIdle) evaluateQuality(dt);
    rafId = requestAnimationFrame(frame);
  }

  function setup() {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas, alpha: true, antialias: true, powerPreference: 'high-performance'
    });
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.3;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
    camera.position.set(0, 0, 4.1);

    geoHigh = new THREE.IcosahedronGeometry(1, 31);
    geoLow  = new THREE.IcosahedronGeometry(1, 17);
    material = makeMaterial();
    mesh = new THREE.Mesh(geoHigh, material);
    scene.add(mesh);

    var key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2.5, 4, 3);
    scene.add(key);

    syncEnv();
    initParticles();
    try { bloom = makeBloom(4, 4); } catch(e) { bloom = null; }

    atmosphereEl = document.getElementById('atmosphere');

    window.addEventListener('resize', function() { resize(true); });
    document.addEventListener('visibilitychange', function() {
      if(document.hidden) stopLoop(); else startLoop();
    });
    canvas.addEventListener('webglcontextlost', function(ev) {
      ev.preventDefault();
      disable();
    });
    /* gyro parallax (fires without permission on Android; iOS needs a
       permission prompt we deliberately avoid) */
    window.addEventListener('deviceorientation', function(ev) {
      if(ev.gamma == null || ev.beta == null) return;
      gyro.tx = Math.max(-0.3, Math.min(0.3, ev.gamma / 90));
      gyro.ty = Math.max(-0.3, Math.min(0.3, (ev.beta - 45) / 120));
    });

    applyTier();
    enabled = true;
    wrapperClass(true);
    startLoop();
  }

  function init() {
    canvas = document.getElementById('liquid-canvas');
    if(!canvas) return;
    if(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      disable();
      return;
    }
    if(App.Config && (App.Config.get('lowStim') === 'on' || App.Config.get('guideStyle') === 'minimal')) {
      lowStimOff = true;
      disable();
      return;
    }
    import('./three.module.min.js')
      .then(function(mod) {
        THREE = mod;
        if(!lowStimOff) {
          try { setup(); } catch(e) { disable(); }
        }
      })
      .catch(function() { disable(); });
  }

  /* Public API — set phase look; opts: {mode, scale, amp, speed, agitation} */
  function set(colorHex, opts) {
    opts = opts || {};
    pressure = 0;
    target.color = hexToRgb(colorHex);
    if(opts.agitation !== undefined) target.agitation = opts.agitation;
    if(opts.mode) mode = opts.mode;
    if(mode === 'drift') {
      if(opts.scale !== undefined) driftBase = opts.scale;
      driftAmp   = opts.amp   !== undefined ? opts.amp : 0.04;
      driftSpeed = opts.speed !== undefined ? opts.speed : 0.18;
    } else if(mode === 'fixed') {
      if(opts.scale !== undefined) target.scale = opts.scale;
    } else if(mode === 'breath') {
      if(opts.scale !== undefined) breathScale = opts.scale;
    }
    startLoop();
  }

  /* Per-frame breath progress from the session timer (0 = empty, 1 = full) */
  function setBreath(p) {
    breathScale = Math.min(1, Math.max(0, p));
  }

  function setPressure(p) {
    pressure = Math.min(1.3, Math.max(0, p));
  }

  return { init:init, set:set, setBreath:setBreath, burst:burst, pulse:pulse,
           setPressure:setPressure, setLowStim:setLowStim,
           isEnabled:function() { return enabled && !lowStimOff; } };
})();

/* ======== App.Timer ======== */
App.Timer = (function() {
  var rafId=null, timeoutId=null, phaseStart=null, phaseDurMs=null;
  var onExpireFn=null, tickFn=null, running=false, pausedElapsed=null;

  function clearScheduled() {
    if(rafId !== null)     { cancelAnimationFrame(rafId); rafId = null; }
    if(timeoutId !== null) { clearTimeout(timeoutId); timeoutId = null; }
  }
  function expire() {
    if(!running) return;
    running = false;
    clearScheduled();
    if(onExpireFn) onExpireFn();
  }
  function tick(now) {
    rafId = null;
    if(!running || pausedElapsed !== null) return;
    var elapsed = now - phaseStart;
    if(tickFn) tickFn(elapsed);
    if(phaseDurMs !== null && elapsed >= phaseDurMs) { expire(); return; }
    rafId = requestAnimationFrame(tick);
  }
  return {
    startPhase: function(durMs, onExpire, onTick) {
      running = false;
      clearScheduled();
      phaseStart    = performance.now();
      phaseDurMs    = (durMs !== null && durMs !== undefined) ? durMs : null;
      onExpireFn    = onExpire || null;
      tickFn        = onTick   || null;
      pausedElapsed = null;
      running       = true;
      /* setTimeout backstop: rAF freezes in hidden tabs, this keeps
         phase transitions (and their audio cues) firing */
      if(phaseDurMs !== null) timeoutId = setTimeout(expire, phaseDurMs + 8);
      rafId = requestAnimationFrame(tick);
    },
    pause: function() {
      if(!running || pausedElapsed !== null) return;
      pausedElapsed = performance.now() - phaseStart;
      clearScheduled();
    },
    resume: function() {
      if(!running || pausedElapsed === null) return;
      var remaining = phaseDurMs !== null ? Math.max(0, phaseDurMs - pausedElapsed) : null;
      phaseStart = performance.now() - pausedElapsed;
      pausedElapsed = null;
      if(remaining !== null) timeoutId = setTimeout(expire, remaining + 8);
      rafId = requestAnimationFrame(tick);
    },
    stop: function() { running=false; pausedElapsed=null; clearScheduled(); },
    getElapsed: function() {
      if(pausedElapsed !== null) return pausedElapsed;
      return phaseStart ? performance.now()-phaseStart : 0;
    },
    getRemaining: function() {
      if(phaseDurMs === null) return null;
      var el = pausedElapsed !== null ? pausedElapsed : (phaseStart ? performance.now() - phaseStart : 0);
      return Math.max(0, phaseDurMs - el);
    }
  };
})();

/* ======== App.Session ======== */
App.Session = (function() {
  var state='IDLE', currentRound=0, breathCount=0;
  var holdAchieved=0, holdTarget=0;
  var stateBeforePause=null, roundHolds=[], roundTargets=[], roundBreaths=[], sessionStartMs=0;
  var pausedAtMs=0, pausedTotalMs=0, totalRoundIdx=0;
  var actualBreathsCompleted=0, sipTriggered=false;
  var roundUrges=[], urgeMarked=false, urgeTime=0;
  var prevBestEver=0, prevSessionBest=0, newRecord=false;
  var sleepStartTs=0, lastSleepSec=0;
  var lastMilestoneSec=0, ghostSec=0;
  var roundGhostOvertaken=false, sessionGhostOvertaken=false;
  var flowInSyncMs=0, flowTotalMs=0, flowTouchActive=false, flowTouchEvents=0;
  var lastRoundSummary=null, lastSessionEntry=null;
  var routineObj=null, routineStages=null, routineStageIdx=0, routineStageSummaries=[], savedPreRoutineCfg=null;
  var stageStartBreaths=0, stageStartHoldIdx=0;
  var savedPreQuickReset=null, quickResetPreState=null, quickResetNextStep='', quickResetFocusSuggested=false;
  var microCheckinMode=false, microCheckinPending=false;
  var sessionTotalEstSec=0, timeTimerHalfFired=false, timeTimer3qFired=false;
  var focusDurationSec=0, focusRemainingSec=0, focusElapsedSec=0, focusPaused=false;
  var focusTimeoutId=null, focusLastMs=0, focusSighIntervalSec=900, focusSighAccumSec=0;
  var focusStepText='', savedPreFocusAmb=null;

  function isActive() {
    return state !== STATES.IDLE && state !== STATES.SESSION_COMPLETE;
  }

  function snapshotConfig(includeExtras) {
    var keys = ['breathsPerRound','breathStep','holdStartTime','holdIncrement','rounds',
                'inhaleDuration','exhaleDuration','pauseAfterInhale','pauseAfterExhale',
                'recoveryHold','ramp','holdMode','breathStyle'];
    if(includeExtras) {
      keys = keys.concat(['groundingCues','guideStyle','sleepMode','ambience','ambience2']);
    }
    var snap = {};
    keys.forEach(function(k) { snap[k] = App.Config.get(k); });
    return snap;
  }

  function applyConfigSnapshot(snap) {
    if(!snap) return;
    Object.keys(snap).forEach(function(k) { App.Config.set(k, snap[k]); });
    App.Config.populateInputs();
  }

  function applyStageConfig(st) {
    if(!st) return;
    var p = (App.Presets && App.Presets.getPreset) ? App.Presets.getPreset(st.preset) : null;
    if(p) {
      Object.keys(p).forEach(function(k) { App.Config.set(k, p[k]); });
    }
    if(st.rounds !== undefined) App.Config.set('rounds', st.rounds);
    if(st.breathsPerRound !== undefined) App.Config.set('breathsPerRound', st.breathsPerRound);
    if(st.holdStartTime !== undefined) {
      App.Config.set('holdStartTime', st.holdStartTime);
      if(st.holdStartTime === 0) App.Config.set('holdIncrement', 0);
    }
    App.Config.set('holdMode', 'fixed');
  }

  function restorePreRoutineConfig() {
    if(savedPreRoutineCfg) {
      applyConfigSnapshot(savedPreRoutineCfg);
      savedPreRoutineCfg = null;
    }
    routineObj = null; routineStages = null; routineStageIdx = 0; routineStageSummaries = [];
  }

  function restorePreQuickReset() {
    if(!savedPreQuickReset) return;
    applyConfigSnapshot(savedPreQuickReset.cfg);
    App.Config.save();
    if(App.Routines) {
      if(savedPreQuickReset.activeRoutineId) {
        App.Routines.activate(savedPreQuickReset.activeRoutineId, true);
      } else if(App.Routines.clearActive) {
        App.Routines.clearActive(true);
      }
    }
    savedPreQuickReset = null;
    if(App.Presets && App.Presets.updateSelect) App.Presets.updateSelect();
    if(App.SettingsDrawer) {
      App.SettingsDrawer.updateSummaryPill();
      App.SettingsDrawer.updatePresetBadge();
    }
    if(App.UI && App.UI.syncGuideStyle) App.UI.syncGuideStyle();
  }

  function getBreathPan(isIn) {
    if(App.Config.get('breathStyle') === 'alternateNostril') {
      var isOdd = (breathCount % 2) === 1;
      if(isIn) return isOdd ? -0.78 : 0.78;
      return isOdd ? 0.78 : -0.78;
    }
    var bilat = App.Config.get('bilateralAudio');
    if(bilat === 'gentle') return isIn ? -0.45 : 0.45;
    if(bilat === 'focus') return isIn ? -0.72 : 0.72;
    return 0;
  }

  function tickSessionTimeTimer() {
    if(!sessionTotalEstSec || sessionTotalEstSec <= 0) return;
    if(!App.UI || !App.UI.updateSessionTimeTimer) return;
    var activeElapsed = Math.max(0, (performance.now() - sessionStartMs - pausedTotalMs) / 1000);
    App.UI.updateSessionTimeTimer(activeElapsed, sessionTotalEstSec);
    var frac = activeElapsed / sessionTotalEstSec;
    if(!timeTimerHalfFired && frac >= 0.5) {
      timeTimerHalfFired = true;
      if(App.Haptics && App.Haptics.halfway) App.Haptics.halfway();
      if(App.UI.showTimeTimerMilestone) App.UI.showTimeTimerMilestone('Halfway there');
    }
    if(!timeTimer3qFired && sessionTotalEstSec >= 120 && frac >= 0.75) {
      timeTimer3qFired = true;
      if(App.UI.showTimeTimerMilestone) App.UI.showTimeTimerMilestone('Almost done');
    }
  }

  function requestFullscreen() {
    if(App.Config.get('fullscreen') !== 'on') return;
    var el = document.documentElement;
    try {
      var p = el.requestFullscreen && el.requestFullscreen({navigationUI:'hide'});
      if(p && p.catch) p.catch(function() {});
    } catch(e) {}
  }
  function exitFullscreen() {
    try {
      if(document.fullscreenElement && document.exitFullscreen) {
        var p = document.exitFullscreen();
        if(p && p.catch) p.catch(function() {});
      }
    } catch(e) {}
  }

  function transition(newState, opts) {
    state = newState;
    App.UI.render(newState, opts);
    if(App.Ambience && App.Ambience.onStateChange) App.Ambience.onStateChange(newState);
  }

  /* Voice cue for a breath, honoring the configured cue mode and protocol */
  function cueBreath(isIn) {
    var mode = App.Config.get('voiceMode');
    if(mode === 'off') return;
    var style = App.Config.get('breathStyle');
    var n = breathCount, max = App.Config.getBreathsForRound(currentRound);

    if(style === 'kapalabhati') {
      if(isIn && n === max && holdTarget > 0) { App.Voice.speak('lastBreath'); return; }
      if(isIn && n === 1) App.Voice.speak('breatheIn');
      return;
    }
    if(style === 'alternateNostril') {
      if(isIn && n === max && holdTarget > 0) { App.Voice.speak('lastBreath'); return; }
      var isOdd = (n % 2) === 1;
      var clip = isIn ? (isOdd ? 'inhaleLeft' : 'inhaleRight') : (isOdd ? 'exhaleRight' : 'exhaleLeft');
      if(mode === 'every' || (mode === 'smart' && n <= 4) || (mode === 'phases' && isIn && n === 1)) {
        App.Voice.speak(clip);
      }
      return;
    }
    if(style === 'bhramari' && !isIn) {
      if(mode === 'every' || (mode === 'smart' && n <= 3)) {
        App.Voice.speak('humOut');
      }
      return;
    }

    if(isIn && n === max && holdTarget > 0) { App.Voice.speak('lastBreath'); return; }
    if(isIn && n === max - 2 && holdTarget > 0) { App.Voice.speak('threeBreathsLeft'); return; }
    if(mode === 'every') { App.Voice.speak(isIn ? 'breatheIn' : 'breatheOut'); return; }
    if(mode === 'smart') {
      if(n <= 3)          { App.Voice.speak(isIn ? 'breatheIn' : 'breatheOut'); return; }
      if(isIn && n === 10) { App.Voice.speak('ten'); return; }
      if(isIn && n === 20) { App.Voice.speak('twenty'); return; }
      return;
    }
    /* phases: only announce the very first inhale of a round */
    if(isIn && n === 1) App.Voice.speak('breatheIn');
  }

  function cuePause() {
    var mode = App.Config.get('voiceMode');
    if(mode === 'off') return;
    if(mode === 'every' || breathCount <= 3) App.Voice.speak('pause');
  }

  /* Flow Cadence Sync Mode */
  function onFlowPointerDown() {
    if(App.Config.get('flowMode') !== 'on') return;
    flowTouchActive = true;
    flowTouchEvents++;
    if(App.UI && App.UI.setFlowPressing) App.UI.setFlowPressing(true);
    if(App.UI && App.UI.triggerFlowRipple) App.UI.triggerFlowRipple();
    if(state === STATES.BREATHING_IN && App.Liquid && App.Liquid.pulse) {
      App.Liquid.pulse([0.2, 0.85, 0.95]);
    }
    checkFlowSync();
  }
  function onFlowPointerUp() {
    if(App.Config.get('flowMode') !== 'on') return;
    flowTouchActive = false;
    flowTouchEvents++;
    if(App.UI && App.UI.setFlowPressing) App.UI.setFlowPressing(false);
    checkFlowSync();
  }
  function checkFlowSync() {
    if(App.Config.get('flowMode') !== 'on' || (state !== STATES.BREATHING_IN && state !== STATES.BREATHING_OUT)) {
      App.UI.hideFlowIndicator();
      return;
    }
    var inSync = (state === STATES.BREATHING_IN && flowTouchActive) ||
                 (state === STATES.BREATHING_OUT && !flowTouchActive);
    App.UI.updateFlowIndicator(inSync, flowTouchEvents > 0);
  }
  function updateFlowTick(dt) {
    if(App.Config.get('flowMode') !== 'on') return;
    if(state !== STATES.BREATHING_IN && state !== STATES.BREATHING_OUT) return;
    flowTotalMs += dt;
    var inSync = (state === STATES.BREATHING_IN && flowTouchActive) ||
                 (state === STATES.BREATHING_OUT && !flowTouchActive);
    if(inSync) flowInSyncMs += dt;
    App.UI.updateFlowIndicator(inSync, flowTouchEvents > 0);
  }

  function beginGetReady() {
    transition(STATES.GET_READY);
    App.Voice.speak('getReady');
    App.Haptics.tick();
    var lastSec = GET_READY_DUR;
    App.Timer.startPhase(GET_READY_DUR * 1000, beginBreathingIn, function(elapsed) {
      var s = Math.max(1, GET_READY_DUR - Math.floor(elapsed/1000));
      if(s !== lastSec) {
        lastSec = s;
        App.Audio.playBreathTick();
      }
      App.UI.updateGetReadyCountdown(s);
    });
  }

  function beginBreathingIn() {
    breathCount++;
    actualBreathsCompleted++;
    var rIdx = routineStages ? totalRoundIdx : (currentRound - 1);
    roundBreaths[rIdx] = (roundBreaths[rIdx] || 0) + 1;
    sipTriggered = false;
    holdTarget = App.Config.getHoldTarget(currentRound);
    if(!routineStages) roundTargets[currentRound - 1] = holdTarget;
    transition(STATES.BREATHING_IN);
    checkFlowSync();
    cueBreath(true);
    App.Haptics.inhale();
    var pan = getBreathPan(true);
    if(App.Config.get('breathStyle') === 'alternateNostril' && pan !== 0 && App.Audio.playNostrilTick) {
      App.Audio.playNostrilTick(pan);
    } else {
      App.Audio.playBreathTick();
    }
    var durMs = App.Config.get('inhaleDuration') * App.Config.getRampFactor(currentRound) * 1000;
    var style = App.Config.get('breathStyle');
    var isDouble = style === 'doubleInhale';
    if(style !== 'kapalabhati') {
      App.Pacer.play(true, isDouble ? durMs * 0.65 : durMs, pan);
    }
    var pauseInhale = App.Config.get('pauseAfterInhale');
    var nextFn = pauseInhale > 0 ? beginPauseAfterInhale : beginBreathingOut;
    var lastElapsed = 0;
    App.Timer.startPhase(durMs, nextFn, function(elapsed) {
      var dt = Math.max(0, elapsed - lastElapsed);
      lastElapsed = elapsed;
      updateFlowTick(dt);
      if(isDouble && !sipTriggered && elapsed >= durMs * 0.68) {
        sipTriggered = true;
        App.Audio.playBreathTick();
        if(App.Haptics.sip) App.Haptics.sip(); else App.Haptics.tick();
        if(App.Pacer.playSip) App.Pacer.playSip(durMs * 0.32);
      }
      App.UI.updateBreathingProgress(elapsed, durMs, true);
      tickSessionTimeTimer();
    });
  }

  function advanceAfterLastRound() {
    if(routineStages && routineStageIdx < routineStages.length - 1) {
      beginStageTransition();
    } else {
      beginSessionComplete(false);
    }
  }

  function triggerMicroCheckin() {
    if(!microCheckinMode) { beginBreathingIn(); return; }
    microCheckinPending = true;
    stateBeforePause = STATES.BREATHING_OUT;
    pausedAtMs = performance.now();
    if(App.Pacer && App.Pacer.stop) App.Pacer.stop();
    App.Ambience.pause();
    transition(STATES.PAUSED);
    App.UI.setStartButton('resume');
    if(App.UI.showMicroCheckin) App.UI.showMicroCheckin(true);
  }

  function continueMicroCheckin() {
    if(!microCheckinPending) return;
    microCheckinPending = false;
    microCheckinMode = false;
    if(App.UI.showMicroCheckin) App.UI.showMicroCheckin(false);
    if(pausedAtMs > 0) {
      pausedTotalMs += (performance.now() - pausedAtMs);
      pausedAtMs = 0;
    }
    stateBeforePause = null;
    var nextTotal = Math.max(App.Config.get('breathsPerRound'), breathCount + 10);
    App.Config.set('breathsPerRound', nextTotal);
    sessionTotalEstSec = App.Config.estimateSeconds();
    App.Ambience.resume();
    App.UI.setStartButton('pause');
    beginBreathingIn();
  }

  function beginBreathingOut() {
    transition(STATES.BREATHING_OUT);
    checkFlowSync();
    cueBreath(false);
    App.Haptics.exhale();
    var pan = getBreathPan(false);
    if(App.Config.get('breathStyle') === 'alternateNostril' && pan !== 0 && App.Audio.playNostrilTick) {
      App.Audio.playNostrilTick(pan);
    }
    var last = breathCount >= App.Config.getBreathsForRound(currentRound);
    var durMs = App.Config.get('exhaleDuration') * App.Config.getRampFactor(currentRound) * 1000;
    var style = App.Config.get('breathStyle');
    if(style === 'kapalabhati' && App.Pacer.playPump) App.Pacer.playPump(durMs);
    else if(style === 'bhramari' && App.Pacer.playHum) App.Pacer.playHum(durMs);
    else App.Pacer.play(false, durMs, pan);
    var pauseExhale = App.Config.get('pauseAfterExhale');
    var nextFn;
    if (microCheckinMode && breathCount === 5) {
      nextFn = triggerMicroCheckin;
    } else if (last) {
      if (holdTarget > 0) {
        nextFn = beginHold;
      } else {
        /* zero hold target (e.g. Box / 4-7-8 / Coherent / Sigh / Nadi / Bhramari presets): skip retention + recovery */
        nextFn = currentRound >= App.Config.get('rounds') ? advanceAfterLastRound : beginRoundComplete;
      }
    } else if (pauseExhale > 0) {
      nextFn = beginPauseAfterExhale;
    } else {
      nextFn = beginBreathingIn;
    }
    var lastElapsed = 0;
    App.Timer.startPhase(durMs, nextFn, function(elapsed) {
      var dt = Math.max(0, elapsed - lastElapsed);
      lastElapsed = elapsed;
      updateFlowTick(dt);
      App.UI.updateBreathingProgress(elapsed, durMs, false);
      tickSessionTimeTimer();
    });
  }

  function beginPauseAfterInhale() {
    App.UI.hideFlowIndicator();
    transition(STATES.PAUSE_AFTER_INHALE);
    cuePause();
    App.Audio.playBreathTick();
    if(App.Haptics.pause) App.Haptics.pause(); else App.Haptics.tick();
    var durMs = App.Config.get('pauseAfterInhale') * 1000;
    App.Timer.startPhase(durMs, beginBreathingOut, function(elapsed) {
      App.UI.updatePauseCountdown(elapsed, durMs);
      tickSessionTimeTimer();
    });
  }

  function beginPauseAfterExhale() {
    App.UI.hideFlowIndicator();
    transition(STATES.PAUSE_AFTER_EXHALE);
    cuePause();
    App.Audio.playBreathTick();
    if(App.Haptics.pause) App.Haptics.pause(); else App.Haptics.tick();
    var durMs = App.Config.get('pauseAfterExhale') * 1000;
    App.Timer.startPhase(durMs, beginBreathingIn, function(elapsed) {
      App.UI.updatePauseCountdown(elapsed, durMs);
      tickSessionTimeTimer();
    });
  }

  function beginHold() {
    urgeMarked = false; urgeTime = 0;
    lastMilestoneSec = 0; roundGhostOvertaken = false;
    var targetReachedChimed = false;
    var finishShown = false;
    var tIdx = routineStages ? roundHolds.length : (currentRound - 1);
    if(roundTargets[tIdx] === undefined) {
      roundTargets[tIdx] = holdTarget;
    }
    ghostSec = prevSessionBest > 0 ? prevSessionBest : (prevBestEver > 0 ? prevBestEver : 0);
    App.UI.hideFlowIndicator();
    /* [BLE_HR_DISABLED] if(App.Biofeedback && App.Biofeedback.onHoldStart) App.Biofeedback.onHoldStart(); */
    transition(STATES.HOLD);
    App.Audio.playHoldStart();
    App.Voice.speak('hold');
    App.Haptics.holdStart();
    App.Ambience.setCalm();
    App.UI.setupGhostTarget(ghostSec, holdTarget);

    App.Timer.startPhase(null, null, function(elapsed) {
      var secs = Math.floor(elapsed/1000);
      App.UI.updateHoldTimer(secs, holdTarget);
      tickSessionTimeTimer();
      if(!finishShown && secs >= 1 && canFinish()) {
        finishShown = true;
        var finishBtn = document.getElementById('btn-finish');
        if(finishBtn) finishBtn.classList.remove('hidden');
      }

      /* Hold target reached chime & pulse (Option A: continue free hold) */
      if(holdTarget > 0 && secs >= holdTarget && !targetReachedChimed) {
        targetReachedChimed = true;
        App.Audio.playTargetReachedChime();
        App.Haptics.tick();
        App.Liquid.pulse([0.2, 0.83, 0.6]);
      }

      /* Ghost target overtake check */
      if(ghostSec > 0 && secs >= ghostSec && !roundGhostOvertaken) {
        roundGhostOvertaken = true;
        sessionGhostOvertaken = true;
        App.UI.showGhostOvertaken(ghostSec);
        App.Audio.playGhostOvertaken();
        App.Liquid.pulse([0.2, 0.9, 1.0]);
      }

      /* 30s milestone singing bowl check */
      if(secs > 0 && secs % 30 === 0 && secs !== lastMilestoneSec) {
        lastMilestoneSec = secs;
        App.Audio.playMilestoneChime();
        App.UI.showHoldMilestone(secs);
        App.Liquid.pulse();
      }
    });
  }

  function recordCurrentStageSummary() {
    if(!routineStages || !routineStages[routineStageIdx]) return;
    var st = routineStages[routineStageIdx];
    var stageHolds = roundHolds.slice(stageStartHoldIdx);
    var bestH = stageHolds.length ? Math.max.apply(null, stageHolds) : 0;
    routineStageSummaries.push({
      preset: st.preset,
      label: App.Presets ? App.Presets.getLabelFor(st.preset) : st.preset,
      rounds: App.Config.get('rounds'),
      breaths: actualBreathsCompleted - stageStartBreaths,
      bestHold: Math.round(bestH * 10) / 10
    });
  }

  function beginStageTransition() {
    recordCurrentStageSummary();
    routineStageIdx++;
    totalRoundIdx++;
    stageStartBreaths = actualBreathsCompleted;
    stageStartHoldIdx = roundHolds.length;
    var nextStage = routineStages[routineStageIdx];
    applyStageConfig(nextStage);
    currentRound = 1; breathCount = 0;
    holdTarget = App.Config.getHoldTarget(1);
    var bridgeSec = (routineObj && routineObj.bridgeSec) ? routineObj.bridgeSec : 5;
    transition(STATES.STAGE_TRANSITION);
    App.Audio.playMilestoneChime();
    App.Voice.speak('nextStage');
    App.UI.updateStageTransitionCountdown(bridgeSec, App.Presets ? App.Presets.getLabelFor(nextStage.preset) : nextStage.preset);
    App.Timer.startPhase(bridgeSec * 1000, beginBreathingIn, function(elapsed) {
      var rem = Math.max(1, bridgeSec - Math.floor(elapsed / 1000));
      App.UI.updateStageTransitionCountdown(rem, App.Presets ? App.Presets.getLabelFor(nextStage.preset) : nextStage.preset);
    });
  }

  /* Skip remaining breaths in the current round and immediately enter retention hold */
  function holdNow() {
    var isBreathingPhase = (state === STATES.BREATHING_IN || state === STATES.BREATHING_OUT ||
                            state === STATES.PAUSE_AFTER_INHALE || state === STATES.PAUSE_AFTER_EXHALE);
    if(!isBreathingPhase || holdTarget <= 0) return;
    App.Timer.stop();
    if(App.Pacer && App.Pacer.stop) App.Pacer.stop();
    App.UI.hideFlowIndicator();
    beginHold();
  }

  function canFinish() {
    if(!isActive()) return false;
    if(state === STATES.GET_READY || state === STATES.SLEEPING || state === STATES.FOCUSING || state === STATES.BOLT_PREP || state === STATES.BOLT_HOLD) return false;
    if(roundHolds.length > 0 || currentRound > 1 || routineStageIdx > 0) return true;
    var activeOrPausedHold = (state === STATES.HOLD) || (state === STATES.PAUSED && stateBeforePause === STATES.HOLD);
    if(activeOrPausedHold && App.Timer.getElapsed() >= 1000) return true;
    if(actualBreathsCompleted >= 5) return true;
    return false;
  }

  /* Finish session early and save completed rounds/holds to history */
  function finishAndSave() {
    if(!canFinish()) return;
    microCheckinPending = false;
    microCheckinMode = false;
    if(App.UI.showMicroCheckin) App.UI.showMicroCheckin(false);
    if(pausedAtMs > 0) {
      pausedTotalMs += (performance.now() - pausedAtMs);
      pausedAtMs = 0;
    }
    if(App.Pacer && App.Pacer.stop) App.Pacer.stop();
    var activeOrPausedHold = (state === STATES.HOLD) || (state === STATES.PAUSED && stateBeforePause === STATES.HOLD);
    if(activeOrPausedHold) {
      var elSec = App.Timer.getElapsed() / 1000;
      if(elSec >= 1) {
        holdAchieved = elSec;
        roundHolds.push(holdAchieved);
        roundUrges.push(urgeMarked ? Math.round(urgeTime*10)/10 : null);
        var tIdx = routineStages ? (roundHolds.length - 1) : (currentRound - 1);
        if(roundTargets[tIdx] === undefined) {
          roundTargets[tIdx] = holdTarget;
        }
      }
      /* [BLE_HR_DISABLED] if(App.Biofeedback && App.Biofeedback.onHoldEnd) App.Biofeedback.onHoldEnd(); */
    }
    App.Timer.stop();
    stateBeforePause = null;
    App.UI.hideGhostTarget();
    App.UI.hideHoldMilestone();
    App.UI.hideFlowIndicator();
    beginSessionComplete(true);
  }

  /* Guided BOLT (Body Oxygen Level Test) Flow */
  function beginBoltHold() {
    transition(STATES.BOLT_HOLD);
    App.UI.setStartButton('end_bolt');
    App.Audio.playHoldStart();
    App.Voice.speak('hold');
    App.Haptics.holdStart();
    /* [BLE_HR_DISABLED] if(App.Biofeedback && App.Biofeedback.onHoldStart) App.Biofeedback.onHoldStart(); */
    App.Timer.startPhase(null, null, function(elapsed) {
      var secs = Math.floor(elapsed / 1000);
      App.UI.updateBoltTimer(secs);
    });
  }

  function startBolt() {
    if(App.Guide && App.Guide.isOpen && App.Guide.isOpen()) App.Guide.close(false);
    if(App.SettingsDrawer && App.SettingsDrawer.isOpen()) App.SettingsDrawer.close();
    if(typeof Stats !== 'undefined' && Stats.isOpen && Stats.isOpen()) Stats.close();
    App.UI.hideVictoryModal();
    App.UI.hideBoltModal();
    App.Audio.init();
    App.Audio.resume();
    App.Voice.init();
    App.Config.setInputsDisabled(true);
    App.UI.setStartButton('bolt_prep');
    currentRound = 0; breathCount = 0; holdTarget = 0;
    roundHolds = []; roundTargets = []; roundBreaths = []; roundUrges = [];
    stateBeforePause = null;
    App.WakeLock.request();
    transition(STATES.BOLT_PREP);
    App.Audio.playBreathTick();
    App.Voice.speak('breatheIn');
    App.Pacer.play(true, 4000);
    var exhaleCued = false;
    App.Timer.startPhase(8000, beginBoltHold, function(elapsed) {
      if(!exhaleCued && elapsed >= 4000) {
        exhaleCued = true;
        App.Audio.playBreathTick();
        App.Voice.speak('breatheOut');
        App.Haptics.exhale();
        App.Pacer.play(false, 4000);
        App.UI.setBoltPrepPhase(false);
      }
      App.UI.updateBoltPrepProgress(elapsed, 8000);
    });
  }

  function endBolt() {
    if(state !== STATES.BOLT_HOLD) return;
    var score = Math.max(1, Math.round(App.Timer.getElapsed() / 1000));
    App.Timer.stop();
    if(App.Pacer && App.Pacer.stop) App.Pacer.stop();
    /* [BLE_HR_DISABLED] if(App.Biofeedback && App.Biofeedback.onHoldEnd) App.Biofeedback.onHoldEnd(); */
    App.WakeLock.release();
    App.Audio.playHoldEnd();
    App.Haptics.complete();
    var res = App.Bolt.record(score);
    App.Config.setInputsDisabled(false);
    App.UI.setStartButton('start');
    transition(STATES.IDLE);
    App.UI.showBoltModal(res);
  }

  /* mark the first urge to breathe (CO2-tolerance metric) */
  function markUrge() {
    if(state !== STATES.HOLD || urgeMarked) return;
    urgeMarked = true;
    urgeTime = App.Timer.getElapsed() / 1000;
    App.Haptics.tick();
    App.Audio.playUrgeChime();
    App.UI.showUrgeMarked(urgeTime);
  }

  function endHold() {
    if(state !== STATES.HOLD) return;
    holdAchieved = App.Timer.getElapsed() / 1000;
    roundHolds.push(holdAchieved);
    roundUrges.push(urgeMarked ? Math.round(urgeTime*10)/10 : null);
    var tIdx = routineStages ? (roundHolds.length - 1) : (currentRound - 1);
    if(roundTargets[tIdx] === undefined) {
      roundTargets[tIdx] = holdTarget;
    }
    /* [BLE_HR_DISABLED] if(App.Biofeedback && App.Biofeedback.onHoldEnd) App.Biofeedback.onHoldEnd(); */
    App.Timer.stop();
    App.UI.hideGhostTarget();
    App.UI.hideHoldMilestone();
    App.Audio.playHoldEnd();
    App.Haptics.holdEnd();
    beginRecoveryIn();
  }

  function beginRecoveryIn() {
    transition(STATES.RECOVERY_IN);
    App.Voice.speak('recoveryIn');
    var durMs = RECOVERY_BREATH_DUR * 1000;
    App.Pacer.play(true, durMs);
    App.Timer.startPhase(durMs, beginRecoveryHold, function(elapsed) {
      App.UI.updateBreathingProgress(elapsed, durMs, true);
      tickSessionTimeTimer();
    });
  }

  function beginRecoveryHold() {
    transition(STATES.RECOVERY_HOLD);
    App.Ambience.setCalm();
    var holdSec = App.Config.get('recoveryHold');
    var durMs = holdSec * 1000;
    App.Timer.startPhase(
      durMs,
      beginRecoveryOut,
      function(elapsed) {
        var rem = Math.max(0, holdSec - Math.floor(elapsed/1000));
        App.UI.updateRecoveryCountdown(rem, elapsed, durMs);
        tickSessionTimeTimer();
      }
    );
  }

  function beginRecoveryOut() {
    App.Audio.playRecoveryHoldEnd();
    transition(STATES.RECOVERY_OUT);
    App.Voice.speak('recoveryOut');
    var last = currentRound >= App.Config.get('rounds');
    var durMs = RECOVERY_BREATH_DUR * 1000;
    App.Pacer.play(false, durMs);
    App.Timer.startPhase(durMs, last ? advanceAfterLastRound : beginRoundComplete, function(elapsed) {
      App.UI.updateBreathingProgress(elapsed, durMs, false);
      tickSessionTimeTimer();
    });
  }

  function beginRoundComplete() {
    var summary = {
      roundNumber:  currentRound,
      holdAchieved: holdAchieved,
      holdTarget:   holdTarget,
      urge:         roundUrges.length ? roundUrges[roundUrges.length-1] : null,
      totalRounds:  App.Config.get('rounds')
    };
    lastRoundSummary = summary;
    currentRound++; breathCount=0;
    if(routineStages) totalRoundIdx++;
    holdTarget = App.Config.getHoldTarget(currentRound);
    if(!routineStages) roundTargets[currentRound - 1] = holdTarget;
    transition(STATES.ROUND_COMPLETE);
    App.Voice.speak('roundComplete');
    App.UI.showRoundSummary(summary);
    var lastSec = ROUND_SUMMARY_DUR;
    App.Timer.startPhase(
      ROUND_SUMMARY_DUR * 1000,
      beginBreathingIn,
      function(elapsed) {
        var s = Math.max(0, ROUND_SUMMARY_DUR - Math.floor(elapsed/1000));
        if(s !== lastSec) { lastSec=s; }
        App.UI.updateSummaryCountdown(s, currentRound, App.Config.get('rounds'));
      }
    );
  }

  /* shared tail of session end; silent skips celebration cues (sleep mode) */
  function showComplete(silent, sessionEntry, streak) {
    if(!silent) {
      App.Audio.playSessionComplete();
      App.Voice.speak(newRecord ? 'newRecord' : 'wellDone');
      App.Haptics.complete();
    }
    App.WakeLock.release();
    App.Ambience.stop(false);
    exitFullscreen();
    App.Config.setInputsDisabled(false);
    App.UI.setStartButton('start');
    transition(STATES.SESSION_COMPLETE);

    if(!silent && sessionEntry) {
      App.UI.showVictoryModal({
        sessionBest: roundHolds.length ? Math.max.apply(null, roundHolds) : 0,
        holds: roundHolds,
        targets: sessionEntry.targets || roundTargets.slice(),
        urges: roundUrges,
        rounds: sessionEntry.rounds || App.Config.get('rounds'),
        breaths: sessionEntry.breaths || App.Config.get('breathsPerRound'),
        isSleep: !!sessionEntry.isSleep,
        roundBreaths: roundBreaths.slice(),
        totalBreaths: sessionEntry.totalBreaths,
        newRecord: newRecord,
        streak: streak || App.History.getStreak(),
        flowScore: sessionEntry.flowScore,
        durationSec: sessionEntry.durationSec,
        ghostOvertaken: sessionGhostOvertaken,
        journeyDay: sessionEntry.journeyDay || 0,
        isRoutine: sessionEntry.isRoutine,
        stages: sessionEntry.stages,
        hr: sessionEntry.hr,
        preState: sessionEntry.preState || null,
        nextStep: quickResetNextStep || '',
        focusSuggested: !!quickResetFocusSuggested
      });
    }
  }

  function computeSessionTotalBreaths() {
    return actualBreathsCompleted;
  }

  function beginSessionComplete(isEarly) {
    App.Timer.stop();
    if(App.Pacer && App.Pacer.stop) App.Pacer.stop();
    var isRoutine = !!(routineStages && routineStages.length);
    if(isRoutine) recordCurrentStageSummary();
    var completedRounds = isRoutine
      ? (roundHolds.length > 0
          ? roundHolds.length
          : Math.max(1, routineStageSummaries.reduce(function(a, st) { return a + (st.rounds || 1); }, 0)))
      : (isEarly
          ? Math.max(1, roundHolds.length > 0 ? roundHolds.length : currentRound)
          : App.Config.get('rounds'));
    var targetsSnapshot = [];
    if(isRoutine) {
      targetsSnapshot = roundHolds.length > 0 ? roundTargets.slice(0, roundHolds.length) : [];
    } else {
      for(var r = 1; r <= completedRounds; r++) {
        targetsSnapshot.push(roundTargets[r - 1] !== undefined ? roundTargets[r - 1] : App.Config.getHoldTarget(r));
      }
    }

    var sessionBest = roundHolds.length ? Math.max.apply(null, roundHolds) : 0;
    var isFirstEver = prevBestEver === 0 || App.History.stats().sessions === 0;
    newRecord = (sessionBest > 0) && (isFirstEver || sessionBest > prevBestEver);

    var flowScore = (App.Config.get('flowMode') === 'on' && flowTouchEvents >= 2 && flowTotalMs > 0)
      ? Math.min(100, Math.round((flowInSyncMs / flowTotalMs) * 100))
      : null;

    var journeyDay = (!isRoutine && !isEarly && App.Presets && App.Presets.getActiveJourneyDay) ? App.Presets.getActiveJourneyDay() : 0;
    if(journeyDay > 0 && App.Presets.markJourneyDay) {
      App.Presets.markJourneyDay(journeyDay);
    }

    var totalBreaths = computeSessionTotalBreaths();
    var hrStats = null; /* [BLE_HR_DISABLED] (App.Biofeedback && App.Biofeedback.onSessionEnd) ? App.Biofeedback.onSessionEnd() : null; */
    var presetId = isRoutine && routineObj ? routineObj.id : ((App.Presets && App.Presets.detectPreset) ? App.Presets.detectPreset() : '');
    var presetLabel = isRoutine && routineObj ? routineObj.name : App.Presets.getCurrentLabel();
    var breathStyleCfg = App.Config.get('breathStyle') || 'standard';
    var stagesCopy = isRoutine ? routineStageSummaries.slice() : null;
    var breathsCfg = App.Config.get('breathsPerRound');
    var isSleepCfg = App.Config.get('sleepMode') === 'on';
    var isSosOrGround = (quickResetPreState === 'overwhelmed') ||
                        (App.Presets && App.Presets.detectPreset && App.Presets.detectPreset() === 'adhd_sos') ||
                        (App.Config.get('groundingCues') !== 'off');

    if(isRoutine) restorePreRoutineConfig();

    var sessionEntry = {
      ts: Date.now(),
      presetId: presetId,
      preset: presetLabel,
      breathStyle: breathStyleCfg,
      isRoutine: isRoutine,
      isSleep: isSleepCfg,
      stages: stagesCopy,
      rounds: completedRounds,
      breaths: breathsCfg,
      totalBreaths: totalBreaths,
      holds: roundHolds.map(function(h) { return Math.round(h*10)/10; }),
      targets: targetsSnapshot,
      urges: roundUrges,
      durationSec: Math.max(0, Math.round((performance.now() - sessionStartMs - pausedTotalMs) / 1000)),
      flowScore: flowScore,
      ghostOvertaken: sessionGhostOvertaken,
      journeyDay: journeyDay,
      hr: hrStats,
      preState: quickResetPreState || null
    };
    lastSessionEntry = sessionEntry;
    App.History.record(sessionEntry);

    var currentStreak = App.History.getStreak();
    var momInfo = App.History.getMomentumInfo ? App.History.getMomentumInfo() : { weeklyDays: 0, weeklyGoal: 4 };
    var totalSessions = App.History.stats().sessions;
    var validUrges = roundUrges.filter(function(u) { return typeof u === 'number' && u > 0; });
    var maxUrge = validUrges.length ? Math.max.apply(null, validUrges) : 0;

    App.Achievements.check({
      sessionBest: sessionBest,
      streak: currentStreak,
      totalSessions: totalSessions,
      ghostOvertaken: sessionGhostOvertaken,
      flowScore: flowScore || 0,
      isSleep: isSleepCfg,
      maxUrge: maxUrge,
      /* [BLE_HR_DISABLED] maxHoldDrop: hrStats ? hrStats.maxHoldDrop : 0, */
      isSosOrGrounding: isSosOrGround,
      isRoutine: isRoutine,
      weeklyGoalMet: momInfo.weeklyDays >= momInfo.weeklyGoal
    });

    App.UI.updateStreakBadge();

    if(isSleepCfg && !isEarly) { beginSleep(); return; }
    if(savedPreQuickReset) restorePreQuickReset();
    showComplete(false, sessionEntry, currentStreak);
  }

  /* sleep mode: ambience keeps playing, screen goes near-black, wake lock held */
  function beginSleep() {
    sleepStartTs = Date.now();
    transition(STATES.SLEEPING);
    App.Ambience.setCalm();
    App.UI.enterSleep();
  }

  function endSleep() {
    if(state !== STATES.SLEEPING) return;
    lastSleepSec = Math.round((Date.now() - sleepStartTs) / 1000);
    App.History.setLastSleep(lastSleepSec);
    App.UI.exitSleep();
    var entry = lastSessionEntry || {};
    var sessionBest = roundHolds.length ? Math.max.apply(null, roundHolds) : 0;
    var dur = entry.durationSec !== undefined ? entry.durationSec : Math.max(0, Math.round((performance.now() - sessionStartMs - pausedTotalMs) / 1000));
    var streak = App.History.getStreak();
    var journeyDay = entry.journeyDay || 0;
    var totalBreaths = entry.totalBreaths !== undefined ? entry.totalBreaths : computeSessionTotalBreaths();
    if(savedPreQuickReset) restorePreQuickReset();
    showComplete(true, {
      sessionBest: sessionBest,
      durationSec: dur,
      flowScore: entry.flowScore !== undefined ? entry.flowScore : null,
      totalBreaths: totalBreaths,
      journeyDay: journeyDay,
      targets: entry.targets || roundTargets.slice(),
      isRoutine: entry.isRoutine,
      stages: entry.stages,
      hr: entry.hr,
      rounds: entry.rounds || App.Config.get('rounds'),
      breaths: entry.breaths || App.Config.get('breathsPerRound'),
      isSleep: !!entry.isSleep,
      preState: entry.preState || null
    }, streak);
    App.UI.showVictoryModal({
      sessionBest: sessionBest,
      holds: roundHolds,
      targets: entry.targets || roundTargets.slice(),
      urges: roundUrges,
      rounds: entry.rounds || App.Config.get('rounds'),
      breaths: entry.breaths || App.Config.get('breathsPerRound'),
      isSleep: !!entry.isSleep,
      roundBreaths: roundBreaths.slice(),
      totalBreaths: totalBreaths,
      newRecord: newRecord,
      streak: streak,
      flowScore: entry.flowScore !== undefined ? entry.flowScore : null,
      durationSec: dur,
      ghostOvertaken: sessionGhostOvertaken,
      journeyDay: journeyDay,
      isRoutine: entry.isRoutine,
      stages: entry.stages,
      hr: entry.hr,
      preState: entry.preState || null,
      nextStep: quickResetNextStep || '',
      focusSuggested: !!quickResetFocusSuggested
    });
  }

  /* Post-Session Breathe -> Focus Bridge Timer */
  function clearFocusTimeout() {
    if(focusTimeoutId !== null) { clearTimeout(focusTimeoutId); focusTimeoutId = null; }
  }

  function focusTickLoop() {
    focusTimeoutId = null;
    if(state !== STATES.FOCUSING || focusPaused) return;
    var now = performance.now();
    var dtSec = Math.max(0, (now - focusLastMs) / 1000);
    focusLastMs = now;
    focusElapsedSec += dtSec;
    focusRemainingSec = Math.max(0, focusDurationSec - focusElapsedSec);
    App.UI.updateFocusTimer(focusRemainingSec, focusDurationSec, focusPaused);
    if(focusSighIntervalSec > 0) {
      focusSighAccumSec += dtSec;
      if(focusSighAccumSec >= focusSighIntervalSec && focusRemainingSec > 20) {
        focusSighAccumSec = 0;
        if(App.UI.showFocusSigh) App.UI.showFocusSigh();
        if(App.Haptics.focusNudge) App.Haptics.focusNudge();
        App.Audio.playBreathTick();
      }
    }
    if(focusRemainingSec <= 0) {
      endFocus(true);
      return;
    }
    focusTimeoutId = setTimeout(focusTickLoop, 1000);
  }

  function startFocus(opts) {
    opts = opts || {};
    var mins = Math.max(1, Math.min(180, Number(opts.durationMin) || 25));
    focusDurationSec = mins * 60;
    focusRemainingSec = focusDurationSec;
    focusElapsedSec = 0;
    focusPaused = false;
    focusSighIntervalSec = opts.sighIntervalMin !== undefined ? Math.max(0, Number(opts.sighIntervalMin) * 60) : 900;
    focusSighAccumSec = 0;
    focusStepText = (opts.stepText || '').trim();
    clearFocusTimeout();
    App.UI.hideVictoryModal();
    if(opts.useBrownNoise && App.Config.get('ambience') === 'off' && App.Config.get('ambience2') === 'off') {
      savedPreFocusAmb = 'off';
      App.Config.set('ambience', 'brown');
    } else {
      savedPreFocusAmb = null;
    }
    App.Audio.init();
    App.Audio.resume();
    App.WakeLock.request();
    transition(STATES.FOCUSING);
    if(App.UI.enterFocus) App.UI.enterFocus({ durationSec: focusDurationSec, stepText: focusStepText });
    App.Ambience.sync();
    focusLastMs = performance.now();
    focusTimeoutId = setTimeout(focusTickLoop, 1000);
  }

  function pauseFocus() {
    if(state !== STATES.FOCUSING || focusPaused) return;
    var now = performance.now();
    var dtSec = Math.max(0, (now - focusLastMs) / 1000);
    focusElapsedSec += dtSec;
    focusRemainingSec = Math.max(0, focusDurationSec - focusElapsedSec);
    focusPaused = true;
    clearFocusTimeout();
    App.Ambience.pause();
    App.UI.updateFocusTimer(focusRemainingSec, focusDurationSec, true);
  }

  function resumeFocus() {
    if(state !== STATES.FOCUSING || !focusPaused) return;
    focusPaused = false;
    focusLastMs = performance.now();
    App.Ambience.resume();
    App.UI.updateFocusTimer(focusRemainingSec, focusDurationSec, false);
    focusTimeoutId = setTimeout(focusTickLoop, 1000);
  }

  function extendFocus(addSec) {
    if(state !== STATES.FOCUSING) return;
    var extra = Number(addSec) || 300;
    focusDurationSec += extra;
    focusRemainingSec += extra;
    App.UI.updateFocusTimer(focusRemainingSec, focusDurationSec, focusPaused);
  }

  function endFocus(completed) {
    if(state !== STATES.FOCUSING) return;
    if(!focusPaused) {
      var now = performance.now();
      focusElapsedSec += Math.max(0, (now - focusLastMs) / 1000);
    }
    clearFocusTimeout();
    var spent = Math.max(0, Math.round(focusElapsedSec));
    var stepDoneEl = document.getElementById('focus-step-done');
    var stepDone = !!(stepDoneEl && stepDoneEl.checked);
    if(App.History && App.History.setLastFocus) App.History.setLastFocus(spent, stepDone);
    if(spent >= 60 && App.Achievements && App.Achievements.unlock) {
      App.Achievements.unlock('focus_block');
    }
    if(savedPreFocusAmb !== null) {
      App.Config.set('ambience', savedPreFocusAmb);
      savedPreFocusAmb = null;
    }
    App.Ambience.stop(false);
    App.WakeLock.release();
    if(App.UI.exitFocus) App.UI.exitFocus();
    if(completed) {
      App.Audio.playMilestoneChime();
      App.Haptics.complete();
    }
    transition(STATES.IDLE);
    if(spent >= 60) {
      var subEl = document.getElementById('idle-subtitle');
      if(subEl) subEl.textContent = 'Focus block finished (' + Math.max(1, Math.round(spent / 60)) + 'm) · press START';
    }
  }

  return {
    getState: function() { return state; },
    getCurrentRound: function() { return currentRound; },
    getBreathCount: function() { return breathCount; },
    getHoldTarget: function() { return holdTarget; },
    getRoundHolds: function() { return roundHolds.slice(); },
    getRoundTargets: function() { return roundTargets.slice(); },
    getRoundUrges: function() { return roundUrges.slice(); },
    isUrgeMarked: function() { return urgeMarked; },
    getUrgeTime: function() { return urgeTime; },
    isRoundGhostOvertaken: function() { return roundGhostOvertaken; },
    getGhostSec: function() { return ghostSec; },
    getLastRoundSummary: function() { return lastRoundSummary; },
    getRoutineProgress: function() {
      if(!routineStages || !routineObj) return null;
      return {
        name: routineObj.name,
        stageIndex: routineStageIdx,
        totalStages: routineStages.length,
        stageLabel: App.Presets ? App.Presets.getLabelFor(routineStages[routineStageIdx].preset) : ''
      };
    },
    isNewRecord: function() { return newRecord; },
    getPrevSessionBest: function() { return prevSessionBest; },
    canFinish: canFinish,
    markUrge: markUrge,
    holdNow: holdNow,
    finishAndSave: finishAndSave,
    startBolt: startBolt,
    endBolt: endBolt,
    onFlowPointerDown: onFlowPointerDown,
    onFlowPointerUp: onFlowPointerUp,
    isFlowTouchActive: function() { return flowTouchActive; },
    isActive: isActive,
    start: function(opts) {
      opts = opts || {};
      if(App.Guide && App.Guide.isOpen && App.Guide.isOpen()) App.Guide.close(false);
      if(!opts.keepQuickResetMeta) {
        quickResetPreState = null;
        quickResetNextStep = '';
        quickResetFocusSuggested = false;
        microCheckinMode = false;
      }
      microCheckinPending = false;
      if(App.UI.showMicroCheckin) App.UI.showMicroCheckin(false);
      App.Audio.init();
      App.Audio.resume();
      App.Voice.init();
      var actRoutine = (App.Routines && App.Routines.getActive) ? App.Routines.getActive() : null;
      if(actRoutine && actRoutine.stages && actRoutine.stages.length) {
        savedPreRoutineCfg = snapshotConfig();
        routineObj = actRoutine;
        routineStages = actRoutine.stages.slice();
        routineStageIdx = 0;
        routineStageSummaries = [];
        stageStartBreaths = 0;
        stageStartHoldIdx = 0;
        applyStageConfig(routineStages[0]);
      } else {
        restorePreRoutineConfig();
        if(!opts.keepQuickResetMeta) {
          App.Config.readFromInputs();
          App.Config.save();
        }
      }
      sessionTotalEstSec = actRoutine ? App.Routines.estimateSeconds(actRoutine) : App.Config.estimateSeconds();
      timeTimerHalfFired = false;
      timeTimer3qFired = false;
      App.Config.setInputsDisabled(true);
      App.UI.setStartButton('pause');
      currentRound=1; breathCount=0; holdAchieved=0;
      actualBreathsCompleted=0; sipTriggered=false;
      roundHolds=[]; roundTargets=[]; roundBreaths=[]; roundUrges=[]; stateBeforePause=null;
      lastRoundSummary=null; lastSessionEntry=null;
      newRecord=false; sleepStartTs=0; lastSleepSec=0;
      lastMilestoneSec=0; ghostSec=0;
      roundGhostOvertaken=false; sessionGhostOvertaken=false;
      flowInSyncMs=0; flowTotalMs=0; flowTouchActive=false; flowTouchEvents=0;
      prevBestEver = App.History.stats().best;
      prevSessionBest = App.History.recentBest(1);
      sessionStartMs = performance.now();
      pausedAtMs = 0; pausedTotalMs = 0; totalRoundIdx = 0;
      holdTarget = App.Config.getHoldTarget(1);
      if(!routineStages) roundTargets[0] = holdTarget;
      /* [BLE_HR_DISABLED] if(App.Biofeedback && App.Biofeedback.onSessionStart) App.Biofeedback.onSessionStart(); */
      App.WakeLock.request();
      App.Ambience.start();
      requestFullscreen();
      beginGetReady();
    },
    startQuickReset: function(spec) {
      if(!spec) return;
      if(this.isActive()) this.reset();
      savedPreQuickReset = {
        cfg: snapshotConfig(true),
        activeRoutineId: (App.Routines && App.Routines.getActive) ? (App.Routines.getActive() ? App.Routines.getActive().id : null) : null
      };
      quickResetPreState = spec.preState || null;
      quickResetNextStep = spec.nextStep || '';
      quickResetFocusSuggested = !!spec.focusSuggested;
      microCheckinMode = !!spec.microCheckin;

      if(spec.routineId && App.Routines && App.Routines.activate) {
        App.Routines.activate(spec.routineId, true);
      } else {
        if(App.Routines && App.Routines.clearActive) App.Routines.clearActive(true);
        if(spec.preset && App.Presets && App.Presets.apply) {
          App.Presets.apply(spec.preset, true, { skipSave: true });
        }
        if(spec.durationSec && App.Config.applyTimeBudget) {
          App.Config.applyTimeBudget(spec.durationSec, { skipSave: true });
        }
      }
      if(spec.groundingCues) {
        App.Config.set('groundingCues', spec.groundingCues);
        var gEl = document.getElementById('cfg-grounding');
        if(gEl) gEl.value = spec.groundingCues;
      }
      if(spec.guideStyle && App.Config.get('guideStyle') === 'orb') {
        App.Config.set('guideStyle', spec.guideStyle);
        var gsEl = document.getElementById('cfg-guide-style');
        if(gsEl) gsEl.value = spec.guideStyle;
      }
      if(spec.sleepMode) {
        App.Config.set('sleepMode', spec.sleepMode);
        var slEl = document.getElementById('cfg-sleep');
        if(slEl) slEl.value = spec.sleepMode;
      }
      if(App.UI && App.UI.syncGuideStyle) App.UI.syncGuideStyle();
      this.start({ keepQuickResetMeta: true });
    },
    continueMicroCheckin: continueMicroCheckin,
    startFocus: startFocus,
    pauseFocus: pauseFocus,
    resumeFocus: resumeFocus,
    extendFocus: extendFocus,
    endFocus: endFocus,
    isFocusPaused: function() { return focusPaused; },
    pause: function() {
      if(state === STATES.FOCUSING) { pauseFocus(); return; }
      if(!this.isActive() || state === STATES.PAUSED || state === STATES.SLEEPING || state === STATES.BOLT_PREP || state === STATES.BOLT_HOLD) return;
      stateBeforePause = state;
      pausedAtMs = performance.now();
      App.Timer.pause();
      if(App.Pacer && App.Pacer.stop) App.Pacer.stop();
      App.Voice.speak('pause');
      App.Ambience.pause();
      transition(STATES.PAUSED);
      App.UI.setStartButton('resume');
    },
    resume: function() {
      if(state === STATES.FOCUSING) { resumeFocus(); return; }
      if(state !== STATES.PAUSED) return;
      if(microCheckinPending) { continueMicroCheckin(); return; }
      if(pausedAtMs > 0) {
        pausedTotalMs += (performance.now() - pausedAtMs);
        pausedAtMs = 0;
      }
      state = stateBeforePause;
      stateBeforePause = null;
      var remMs = App.Timer.getRemaining ? App.Timer.getRemaining() : null;
      App.UI.render(state, { resuming: true });
      App.UI.setStartButton('pause');
      App.Timer.resume();
      if(remMs !== null && remMs > 250 && App.Pacer) {
        var style = App.Config.get('breathStyle');
        if(state === STATES.BREATHING_IN && style !== 'kapalabhati') {
          var panIn = getBreathPan(true);
          if(style === 'doubleInhale' && sipTriggered && App.Pacer.playSip) {
            App.Pacer.playSip(remMs);
          } else {
            App.Pacer.play(true, remMs, panIn);
          }
        } else if(state === STATES.BREATHING_OUT) {
          var panOut = getBreathPan(false);
          if(style === 'bhramari' && App.Pacer.playHum) App.Pacer.playHum(remMs);
          else if(style !== 'kapalabhati') App.Pacer.play(false, remMs, panOut);
        } else if(state === STATES.RECOVERY_IN) {
          App.Pacer.play(true, remMs);
        } else if(state === STATES.RECOVERY_OUT) {
          App.Pacer.play(false, remMs);
        }
      }
      App.WakeLock.request();
      App.Ambience.resume();
    },
    reset: function() {
      if(state === STATES.FOCUSING) { endFocus(false); return; }
      if(state === STATES.SLEEPING) {
        lastSleepSec = Math.round((Date.now() - sleepStartTs) / 1000);
        App.History.setLastSleep(lastSleepSec);
        App.UI.exitSleep();
      }
      microCheckinMode = false; microCheckinPending = false;
      if(App.UI.showMicroCheckin) App.UI.showMicroCheckin(false);
      App.Timer.stop();
      if(App.Pacer && App.Pacer.stop) App.Pacer.stop();
      /* [BLE_HR_DISABLED] if(App.Biofeedback && App.Biofeedback.onHoldEnd) App.Biofeedback.onHoldEnd(); */
      restorePreRoutineConfig();
      restorePreQuickReset();
      quickResetPreState = null; quickResetNextStep = ''; quickResetFocusSuggested = false;
      App.WakeLock.release();
      App.Ambience.stop(true);
      exitFullscreen();
      currentRound=0; breathCount=0; holdAchieved=0;
      actualBreathsCompleted=0; sipTriggered=false;
      pausedAtMs=0; pausedTotalMs=0; totalRoundIdx=0;
      roundHolds=[]; roundTargets=[]; roundBreaths=[]; roundUrges=[]; stateBeforePause=null;
      lastRoundSummary=null; lastSessionEntry=null;
      App.UI.hideGhostTarget();
      App.UI.hideHoldMilestone();
      App.UI.hideFlowIndicator();
      App.Config.setInputsDisabled(false);
      App.UI.setStartButton('start');
      transition(STATES.IDLE);
    },
    endHold: endHold,
    endSleep: endSleep,
    getSleepElapsedSec: function() {
      return state === STATES.SLEEPING ? Math.round((Date.now() - sleepStartTs) / 1000) : 0;
    },
    getLastSleepSec: function() { return lastSleepSec; }
  };
})();

/* ======== App.UI ======== */
App.UI = (function() {
  var e = {};

  function init() {
    e.circleWrapper     = document.getElementById('circle-wrapper');
    e.circleContent     = document.getElementById('circle-content');
    e.circleGlow        = document.querySelector('.circle-glow');
    e.idleTitle         = document.getElementById('idle-title');
    e.idleSubtitle      = document.getElementById('idle-subtitle');
    e.phaseLabel        = document.getElementById('phase-label');
    e.nostrilIndicator  = document.getElementById('nostril-indicator');
    e.nostrilArc        = document.getElementById('nostril-arc');
    e.breathCounter     = document.getElementById('breath-counter');
    e.holdTimer         = document.getElementById('hold-timer');
    e.holdTargetDisplay = document.getElementById('hold-target-display');
    e.tapPrompt         = document.getElementById('tap-prompt');
    e.recoveryCountdown = document.getElementById('recovery-countdown');
    e.pauseCountdown    = document.getElementById('pause-countdown');
    e.roundSummary      = document.getElementById('round-summary');
    e.summaryTitle      = document.getElementById('summary-title');
    e.summaryHold       = document.getElementById('summary-hold');
    e.summaryDetails    = document.getElementById('summary-details');
    e.summaryNext       = document.getElementById('summary-next');
    e.roundIndicator      = document.getElementById('round-indicator');
    e.phaseAnnounce       = document.getElementById('phase-announce');
    e.breathTimeRemaining = document.getElementById('breath-time-remaining');
    e.circleRing          = document.querySelector('.circle-ring');
    e.circleRingGlow      = document.querySelector('.circle-ring-glow');
    e.geoGroup            = document.getElementById('geo-guide-group');
    e.geoTrack            = document.getElementById('geo-track');
    e.geoProgress         = document.getElementById('geo-progress');
    e.geoOrb              = document.getElementById('geo-orb');
    e.flowRipple          = document.getElementById('flow-ripple');
    e.groundingCue        = document.getElementById('grounding-cue');
    e.timeTimerWrap       = document.getElementById('session-time-timer');
    e.timeTimerFill       = document.getElementById('stt-fill');
    e.timeTimerRem        = document.getElementById('stt-remaining');
    e.timeTimerMilestone  = document.getElementById('stt-milestone');
    e.CIRCUMFERENCE       = 2 * Math.PI * 88; /* ≈ 552.92 */
    syncGuideStyle();
  }

  var SOMATIC_CUES = [
    'Drop your shoulders',
    'Unclench your jaw',
    'Soften behind your eyes',
    'Let your hands rest heavy',
    'Feel your feet on the floor',
    'Release belly tension',
    'Nothing to fix right now'
  ];
  var SENSORY_54321_CUES = [
    'Notice 5 things you can see',
    'Notice 4 things you can feel',
    'Notice 3 sounds around you',
    'Notice 2 scents in the air',
    'Notice 1 gentle thing in this moment'
  ];

  var GEO_PATHS = {
    box: 'M 28 172 L 28 28 L 172 28 L 172 172 Z',
    triangle: 'M 30 164 L 100 26 L 170 164 Z',
    infinity: (function() {
      var pts = [];
      for(var i = 0; i <= 80; i++) {
        var t = (i / 80) * Math.PI * 2;
        var x = (100 - 76 * Math.sin(t)).toFixed(1);
        var y = (100 + 44 * Math.sin(2 * t)).toFixed(1);
        pts.push((i === 0 ? 'M ' : 'L ') + x + ' ' + y);
      }
      return pts.join(' ') + ' Z';
    })()
  };

  function lerpPt(ax, ay, bx, by, f) {
    return { x: ax + (bx - ax) * f, y: ay + (by - ay) * f };
  }

  function computeGeoPoint(style, state, p, cfg) {
    var frac = Math.min(1, Math.max(0, p || 0));
    var pi = cfg ? (cfg.get('pauseAfterInhale') || 0) : 0;
    var pe = cfg ? (cfg.get('pauseAfterExhale') || 0) : 0;
    if(style === 'box') {
      if(state === STATES.BREATHING_IN) {
        if(pi === 0 && pe === 0) {
          if(frac < 0.5) {
            var pt1 = lerpPt(28, 172, 28, 28, frac * 2);
            return { x: pt1.x, y: pt1.y, d: 'M 28 172 L ' + pt1.x.toFixed(1) + ' ' + pt1.y.toFixed(1) };
          }
          var pt2 = lerpPt(28, 28, 172, 28, (frac - 0.5) * 2);
          return { x: pt2.x, y: pt2.y, d: 'M 28 172 L 28 28 L ' + pt2.x.toFixed(1) + ' ' + pt2.y.toFixed(1) };
        }
        var ptIn = lerpPt(28, 172, 28, 28, frac);
        return { x: ptIn.x, y: ptIn.y, d: 'M 28 172 L ' + ptIn.x.toFixed(1) + ' ' + ptIn.y.toFixed(1) };
      }
      if(state === STATES.PAUSE_AFTER_INHALE) {
        var ptPi = lerpPt(28, 28, 172, 28, frac);
        return { x: ptPi.x, y: ptPi.y, d: 'M 28 28 L ' + ptPi.x.toFixed(1) + ' ' + ptPi.y.toFixed(1) };
      }
      if(state === STATES.BREATHING_OUT) {
        if(pe === 0) {
          if(frac < 0.5) {
            var ptO1 = lerpPt(172, 28, 172, 172, frac * 2);
            return { x: ptO1.x, y: ptO1.y, d: 'M 172 28 L ' + ptO1.x.toFixed(1) + ' ' + ptO1.y.toFixed(1) };
          }
          var ptO2 = lerpPt(172, 172, 28, 172, (frac - 0.5) * 2);
          return { x: ptO2.x, y: ptO2.y, d: 'M 172 28 L 172 172 L ' + ptO2.x.toFixed(1) + ' ' + ptO2.y.toFixed(1) };
        }
        var ptOut = lerpPt(172, 28, 172, 172, frac);
        return { x: ptOut.x, y: ptOut.y, d: 'M 172 28 L ' + ptOut.x.toFixed(1) + ' ' + ptOut.y.toFixed(1) };
      }
      if(state === STATES.PAUSE_AFTER_EXHALE) {
        var ptPe = lerpPt(172, 172, 28, 172, frac);
        return { x: ptPe.x, y: ptPe.y, d: 'M 172 172 L ' + ptPe.x.toFixed(1) + ' ' + ptPe.y.toFixed(1) };
      }
      return { x: 28, y: 172, d: '' };
    }
    if(style === 'triangle') {
      if(state === STATES.BREATHING_IN) {
        var tIn = lerpPt(30, 164, 100, 26, frac);
        return { x: tIn.x, y: tIn.y, d: 'M 30 164 L ' + tIn.x.toFixed(1) + ' ' + tIn.y.toFixed(1) };
      }
      if(state === STATES.PAUSE_AFTER_INHALE) {
        var tPi = lerpPt(100, 26, 170, 164, frac);
        return { x: tPi.x, y: tPi.y, d: 'M 100 26 L ' + tPi.x.toFixed(1) + ' ' + tPi.y.toFixed(1) };
      }
      if(state === STATES.BREATHING_OUT) {
        if(pi > 0 && pe === 0) {
          var tOut = lerpPt(170, 164, 30, 164, frac);
          return { x: tOut.x, y: tOut.y, d: 'M 170 164 L ' + tOut.x.toFixed(1) + ' ' + tOut.y.toFixed(1) };
        }
        if(pi === 0 && pe > 0) {
          var tOutB = lerpPt(100, 26, 170, 164, frac);
          return { x: tOutB.x, y: tOutB.y, d: 'M 100 26 L ' + tOutB.x.toFixed(1) + ' ' + tOutB.y.toFixed(1) };
        }
        if(pi === 0 && pe === 0) {
          if(frac < 0.5) {
            var tO1 = lerpPt(100, 26, 170, 164, frac * 2);
            return { x: tO1.x, y: tO1.y, d: 'M 100 26 L ' + tO1.x.toFixed(1) + ' ' + tO1.y.toFixed(1) };
          }
          var tO2 = lerpPt(170, 164, 30, 164, (frac - 0.5) * 2);
          return { x: tO2.x, y: tO2.y, d: 'M 100 26 L 170 164 L ' + tO2.x.toFixed(1) + ' ' + tO2.y.toFixed(1) };
        }
        var tOutC = lerpPt(170, 164, 30, 164, frac);
        return { x: tOutC.x, y: tOutC.y, d: 'M 170 164 L ' + tOutC.x.toFixed(1) + ' ' + tOutC.y.toFixed(1) };
      }
      if(state === STATES.PAUSE_AFTER_EXHALE) {
        if(pi === 0) {
          var tPe = lerpPt(170, 164, 30, 164, frac);
          return { x: tPe.x, y: tPe.y, d: 'M 170 164 L ' + tPe.x.toFixed(1) + ' ' + tPe.y.toFixed(1) };
        }
        return { x: 30, y: 164, d: '' };
      }
      return { x: 30, y: 164, d: '' };
    }
    if(style === 'infinity') {
      var t0 = 0, t1 = 0;
      if(state === STATES.BREATHING_IN) { t0 = 0; t1 = frac * Math.PI; }
      else if(state === STATES.PAUSE_AFTER_INHALE) { t0 = Math.PI; t1 = Math.PI; }
      else if(state === STATES.BREATHING_OUT) { t0 = Math.PI; t1 = Math.PI + frac * Math.PI; }
      else { t0 = 0; t1 = 0; }
      var segs = [], steps = 20;
      for(var k = 0; k <= steps; k++) {
        var tk = t0 + (t1 - t0) * (k / steps);
        var px = (100 - 76 * Math.sin(tk)).toFixed(1);
        var py = (100 + 44 * Math.sin(2 * tk)).toFixed(1);
        segs.push((k === 0 ? 'M ' : 'L ') + px + ' ' + py);
      }
      return {
        x: 100 - 76 * Math.sin(t1),
        y: 100 + 44 * Math.sin(2 * t1),
        d: t1 === t0 ? '' : segs.join(' ')
      };
    }
    return { x: 100, y: 100, d: '' };
  }

  function isGeoStyle(style) {
    return style === 'box' || style === 'triangle' || style === 'infinity';
  }

  function syncGuideStyle(state) {
    if(!e.circleWrapper || !App.Config) return;
    var style = App.Config.get('guideStyle') || 'orb';
    var lowStim = App.Config.get('lowStim') === 'on';
    var st = state || (App.Session ? App.Session.getState() : STATES.IDLE);
    var holdLike = (st === STATES.HOLD || st === STATES.BOLT_PREP || st === STATES.BOLT_HOLD || st === STATES.RECOVERY_HOLD);
    var showGeo = isGeoStyle(style) && !holdLike;
    e.circleWrapper.classList.toggle('guide-geo', showGeo);
    e.circleWrapper.classList.toggle('guide-minimal', style === 'minimal' || lowStim);
    if(App.Liquid && App.Liquid.setLowStim) {
      App.Liquid.setLowStim(lowStim || style === 'minimal');
    }
    if(e.geoGroup) e.geoGroup.classList.toggle('hidden', !showGeo);
    if(showGeo && e.geoTrack) {
      e.geoTrack.setAttribute('d', GEO_PATHS[style] || '');
      if(st === STATES.IDLE || st === STATES.GET_READY || st === STATES.SESSION_COMPLETE) {
        var pt0 = computeGeoPoint(style, STATES.IDLE, 0, App.Config);
        if(e.geoOrb) {
          e.geoOrb.setAttribute('cx', pt0.x.toFixed(1));
          e.geoOrb.setAttribute('cy', pt0.y.toFixed(1));
        }
        if(e.geoProgress) e.geoProgress.setAttribute('d', '');
      }
    }
  }

  function updateGeometricGuide(state, p) {
    if(!e.geoGroup || !App.Config) return;
    var style = App.Config.get('guideStyle') || 'orb';
    if(!isGeoStyle(style)) return;
    var pt = computeGeoPoint(style, state, p, App.Config);
    if(e.geoOrb) {
      e.geoOrb.setAttribute('cx', pt.x.toFixed(1));
      e.geoOrb.setAttribute('cy', pt.y.toFixed(1));
    }
    if(e.geoProgress) e.geoProgress.setAttribute('d', pt.d || '');
  }

  function updateGroundingCue(state, breathCount) {
    if(!e.groundingCue || !App.Config) return;
    var gMode = App.Config.get('groundingCues') || 'off';
    var show = (gMode !== 'off') && (state === STATES.BREATHING_OUT || state === STATES.PAUSE_AFTER_EXHALE);
    if(!show) {
      e.groundingCue.classList.add('hidden');
      return;
    }
    var cues = gMode === 'sensory54321' ? SENSORY_54321_CUES : SOMATIC_CUES;
    var idx = (Math.max(1, breathCount || 1) - 1) % cues.length;
    e.groundingCue.textContent = cues[idx];
    e.groundingCue.classList.remove('hidden');
  }

  var timeTimerMilestoneHandle = null;
  function updateSessionTimeTimer(elapsedSec, totalSec) {
    if(!e.timeTimerWrap || !App.Config) return;
    if(App.Config.get('timeTimer') !== 'on' || !totalSec || totalSec <= 0) {
      e.timeTimerWrap.classList.add('hidden');
      return;
    }
    var rem = Math.max(0, totalSec - (elapsedSec || 0));
    var pct = Math.max(0, Math.min(100, Math.round((rem / totalSec) * 100)));
    e.timeTimerWrap.classList.remove('hidden');
    e.timeTimerWrap.setAttribute('aria-valuenow', String(pct));
    if(e.timeTimerFill) e.timeTimerFill.style.width = pct + '%';
    if(e.timeTimerRem) e.timeTimerRem.textContent = formatTimeMinSec(rem) + ' left';
  }

  function showTimeTimerMilestone(text) {
    if(!e.timeTimerMilestone) return;
    e.timeTimerMilestone.textContent = text;
    e.timeTimerMilestone.classList.remove('hidden');
    clearTimeout(timeTimerMilestoneHandle);
    timeTimerMilestoneHandle = setTimeout(function() {
      if(e.timeTimerMilestone) e.timeTimerMilestone.classList.add('hidden');
    }, 3200);
  }

  function showMicroCheckin(show) {
    var bar = document.getElementById('micro-checkin-bar');
    if(bar) bar.classList.toggle('hidden', !show);
  }

  function setFlowPressing(on) {
    if(e.circleWrapper) e.circleWrapper.classList.toggle('flow-pressing', !!on);
  }

  function triggerFlowRipple() {
    if(!e.flowRipple || (App.Config && App.Config.get('lowStim') === 'on')) return;
    e.flowRipple.classList.remove('active');
    void e.flowRipple.offsetWidth;
    e.flowRipple.classList.add('active');
  }

  function css(prop, val) {
    document.documentElement.style.setProperty(prop, val);
  }

  function lighten(hex, f) {
    var c = hex.replace('#','');
    var r = parseInt(c.substr(0,2),16), g = parseInt(c.substr(2,2),16), b = parseInt(c.substr(4,2),16);
    r = Math.round(r + (255-r)*f); g = Math.round(g + (255-g)*f); b = Math.round(b + (255-b)*f);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  /* phase color drives CSS var + the ring gradient stops */
  function setPhaseColor(color) {
    css('--current-phase-color', color);
    var a = document.getElementById('ring-stop-a');
    var b = document.getElementById('ring-stop-b');
    if(a) a.setAttribute('stop-color', color);
    if(b) b.setAttribute('stop-color', lighten(color, 0.45));
  }

  var SCALE_CLASSES = [
    'scale-idle','scale-inhale','scale-exhale','scale-pause-inhale','scale-pause-exhale',
    'scale-hold','scale-recovery-in','scale-recovery-hold','scale-recovery-out','scale-complete'
  ];
  function setScale(cls) {
    SCALE_CLASSES.forEach(function(sc) { e.circleWrapper.classList.remove(sc); });
    if(cls) e.circleWrapper.classList.add(cls);
  }

  function setStartButton(mode) {
    var btn = document.getElementById('btn-start');
    if(!btn) return;
    btn.disabled = (mode === 'bolt_prep');
    if(mode === 'end_bolt') btn.textContent = 'FIRST URGE (DONE)';
    else if(mode === 'bolt_prep') btn.textContent = 'PREPARING…';
    else btn.textContent = mode === 'pause' ? 'PAUSE' : (mode === 'resume' ? 'RESUME' : 'START');
  }

  var ALL_TOGGLES = [
    'idle-title','idle-subtitle','quick-summary-pill','phase-label','breath-counter','breath-time-remaining',
    'hold-timer','hold-target-display','tap-prompt','recovery-countdown','pause-countdown','round-summary'
  ];

  function showOnly(ids) {
    ALL_TOGGLES.forEach(function(id) {
      var el = document.getElementById(id);
      if(!el) return;
      if(ids.indexOf(id) >= 0) { el.classList.remove('hidden'); }
      else { el.classList.add('hidden'); }
    });
  }

  function updateNostrilUI(state) {
    if(!e.nostrilIndicator || !e.nostrilArc) return;
    var style = App.Config.get('breathStyle');
    var activePhase = (state === STATES.BREATHING_IN || state === STATES.BREATHING_OUT ||
                       state === STATES.PAUSE_AFTER_INHALE || state === STATES.PAUSE_AFTER_EXHALE);
    if(style !== 'alternateNostril' || !activePhase) {
      e.nostrilIndicator.classList.add('hidden');
      e.nostrilArc.classList.add('hidden');
      return;
    }
    var breath = App.Session.getBreathCount();
    var isOdd = (breath % 2) === 1;
    e.nostrilIndicator.classList.remove('hidden', 'nostril-right', 'nostril-both');
    e.nostrilArc.classList.remove('hidden', 'arc-right');

    if(state === STATES.PAUSE_AFTER_INHALE) {
      e.nostrilIndicator.textContent = '◆ BOTH NOSTRILS CLOSED';
      e.nostrilIndicator.classList.add('nostril-both');
      e.nostrilArc.classList.add('hidden');
    } else if(state === STATES.BREATHING_IN) {
      if(isOdd) {
        e.nostrilIndicator.textContent = '◀ LEFT NOSTRIL';
        e.nostrilArc.setAttribute('d', 'M 100 12 A 88 88 0 0 0 100 188');
      } else {
        e.nostrilIndicator.textContent = 'RIGHT NOSTRIL ▶';
        e.nostrilIndicator.classList.add('nostril-right');
        e.nostrilArc.classList.add('arc-right');
        e.nostrilArc.setAttribute('d', 'M 100 12 A 88 88 0 0 1 100 188');
      }
    } else { /* BREATHING_OUT or PAUSE_AFTER_EXHALE */
      if(isOdd) {
        e.nostrilIndicator.textContent = 'RIGHT NOSTRIL ▶';
        e.nostrilIndicator.classList.add('nostril-right');
        e.nostrilArc.classList.add('arc-right');
        e.nostrilArc.setAttribute('d', 'M 100 12 A 88 88 0 0 1 100 188');
      } else {
        e.nostrilIndicator.textContent = '◀ LEFT NOSTRIL';
        e.nostrilArc.setAttribute('d', 'M 100 12 A 88 88 0 0 0 100 188');
      }
    }
  }

  function announce(msg) {
    if(!e.phaseAnnounce) return;
    e.phaseAnnounce.textContent = '';
    setTimeout(function() { e.phaseAnnounce.textContent = msg; }, 60);
  }

  function makeTappable(yes, label) {
    if(yes) {
      e.circleContent.classList.add('tappable');
      e.circleContent.setAttribute('role','button');
      e.circleContent.setAttribute('tabindex','0');
      e.circleContent.setAttribute('aria-label', label || 'Tap to end breath hold');
    } else {
      e.circleContent.classList.remove('tappable');
      e.circleContent.removeAttribute('role');
      e.circleContent.removeAttribute('tabindex');
      e.circleContent.removeAttribute('aria-label');
    }
  }

  function render(state, opts) {
    if(!e.circleWrapper) return;
    opts = opts || {};
    var cfg   = App.Config;
    var round = App.Session.getCurrentRound();
    var total = cfg.get('rounds');
    var roundText = round > 0 ? ('Round ' + round + ' / ' + total) : '';

    e.circleWrapper.classList.remove('hold-target-reached');
    e.circleGlow.classList.remove('glow-pause');
    e.circleGlow.classList.remove('glow-complete');

    /* Favorite chips & Quick Reset bar only in IDLE */
    if(App.Favorites && App.Favorites.renderBar) App.Favorites.renderBar();
    var qrBar = document.getElementById('quick-reset-bar');
    if(qrBar) qrBar.classList.toggle('hidden', state !== STATES.IDLE);
    var btnResetEl = document.getElementById('btn-reset');
    if(btnResetEl) btnResetEl.classList.toggle('hidden', state === STATES.IDLE);

    /* Visual Time-Timer visibility */
    if(e.timeTimerWrap) {
      var showTT = (App.Config.get('timeTimer') === 'on') &&
                   state !== STATES.IDLE && state !== STATES.SESSION_COMPLETE &&
                   state !== STATES.SLEEPING && state !== STATES.FOCUSING &&
                   state !== STATES.BOLT_PREP && state !== STATES.BOLT_HOLD;
      if(!showTT) e.timeTimerWrap.classList.add('hidden');
    }

    syncGuideStyle(state);
    updateGroundingCue(state, App.Session.getBreathCount());

    /* Routine stage pill */
    var stagePill = document.getElementById('routine-stage-pill');
    if(stagePill) {
      var rp = (App.Session.getRoutineProgress && App.Session.isActive()) ? App.Session.getRoutineProgress() : null;
      if(rp) {
        stagePill.textContent = 'Stage ' + (rp.stageIndex + 1) + '/' + rp.totalStages + ' · ' + rp.stageLabel;
        stagePill.classList.remove('hidden');
      } else {
        stagePill.classList.add('hidden');
      }
    }

    /* Zen mode: hide chrome while actively practicing */
    var zen = state !== STATES.IDLE && state !== STATES.SESSION_COMPLETE
           && state !== STATES.PAUSED;
    document.body.classList.toggle('zen', zen);
    if(!zen) document.body.classList.remove('zen-peek');

    /* Feeling rating only on the session-complete screen */
    var feelingRow = document.getElementById('feeling-row');
    if(feelingRow) {
      feelingRow.classList.toggle('hidden', state !== STATES.SESSION_COMPLETE);
      if(state !== STATES.SESSION_COMPLETE) {
        feelingRow.classList.remove('rated');
        feelingRow.querySelectorAll('.feeling-btn').forEach(function(b) {
          b.classList.remove('selected');
        });
      }
    }

    /* HOLD NOW button: visible during active breathing phases when holdTarget > 0 */
    var holdNowBtn = document.getElementById('hold-now-btn');
    if(holdNowBtn) {
      var canHoldNow = (state === STATES.BREATHING_IN || state === STATES.BREATHING_OUT ||
                        state === STATES.PAUSE_AFTER_INHALE || state === STATES.PAUSE_AFTER_EXHALE) &&
                       App.Session.getHoldTarget() > 0;
      holdNowBtn.classList.toggle('hidden', !canHoldNow);
    }

    /* FINISH & SAVE button: guarded by App.Session.canFinish() (B5) */
    var finishBtn = document.getElementById('btn-finish');
    if(finishBtn) {
      var canFin = App.Session.canFinish ? App.Session.canFinish() : false;
      finishBtn.classList.toggle('hidden', !canFin);
    }

    /* Urge-to-breathe button only during retention holds; preserve marked state on resume (B3) */
    var urgeBtn = document.getElementById('urge-btn');
    if(urgeBtn) {
      urgeBtn.classList.toggle('hidden', state !== STATES.HOLD);
      if(state === STATES.HOLD) {
        if(opts.resuming && App.Session.isUrgeMarked && App.Session.isUrgeMarked()) {
          showUrgeMarked(App.Session.getUrgeTime());
        } else {
          urgeBtn.textContent = 'FIRST URGE? TAP';
          urgeBtn.classList.remove('marked');
          urgeBtn.disabled = false;
        }
      }
    }

    /* [BLE_HR_DISABLED] if(App.Biofeedback && App.Biofeedback.updateUI) App.Biofeedback.updateUI(); */
    updateNostrilUI(state);

    /* Auto-dim: fade to black during long retention holds */
    cancelDim();
    if(state === STATES.HOLD) scheduleDim();

    switch(state) {

      case STATES.IDLE:
        setPhaseColor( COLORS.IDLE);
        css('--phase-duration', '3s');
        setScale('scale-idle');
        showOnly(['idle-title','idle-subtitle','quick-summary-pill']);
        e.roundIndicator.textContent = '';
        e.idleTitle.textContent    = App.Presets.getCurrentLabel();
        e.idleSubtitle.textContent = estimateText();
        setRingProgress(0);
        makeTappable(false);
        App.Liquid.set(COLORS.IDLE, {mode:'drift', scale:0.45, amp:0.05, speed:0.15, agitation:0.3});
        announce(e.idleTitle.textContent + ' ready. Configure settings and press Start.');
        break;

      case STATES.GET_READY:
        setPhaseColor( COLORS.GET_READY);
        css('--phase-duration', '0.5s');
        setScale('scale-idle');
        showOnly(['phase-label','pause-countdown']);
        e.phaseLabel.textContent = 'GET READY';
        var grRem = opts.resuming
          ? Math.max(1, GET_READY_DUR - Math.floor(App.Timer.getElapsed() / 1000))
          : GET_READY_DUR;
        e.pauseCountdown.textContent = grRem;
        e.roundIndicator.textContent = roundText;
        setRingProgress(0);
        makeTappable(false);
        App.Liquid.set(COLORS.GET_READY, {mode:'drift', scale:0.5, amp:0.04, speed:0.3, agitation:0.45});
        if(!opts.resuming) announce('Get ready. Starting in ' + GET_READY_DUR + ' seconds.');
        break;

      case STATES.STAGE_TRANSITION:
        setPhaseColor(COLORS.STAGE_TRANSITION);
        css('--phase-duration', '1.2s');
        setScale('scale-idle');
        showOnly(['phase-label','pause-countdown','idle-subtitle']);
        e.phaseLabel.textContent = 'NEXT STAGE';
        e.roundIndicator.textContent = '';
        setRingProgress(0);
        makeTappable(false);
        App.Liquid.set(COLORS.STAGE_TRANSITION, {mode:'drift', scale:0.52, amp:0.05, speed:0.2, agitation:0.35});
        break;

      case STATES.BOLT_PREP:
        setPhaseColor(COLORS.BOLT_PREP);
        css('--phase-duration', '4s');
        setScale('scale-inhale');
        showOnly(['phase-label','idle-subtitle','breath-time-remaining']);
        e.phaseLabel.textContent = 'NORMAL INHALE';
        e.idleSubtitle.textContent = 'Gentle nasal breath before BOLT hold';
        e.roundIndicator.textContent = 'BOLT CO₂ Baseline Test';
        setRingProgress(0);
        makeTappable(false);
        App.Liquid.set(COLORS.BOLT_PREP, {mode:'breath', agitation:0.45});
        announce('BOLT test preparation. Take a normal breath in, then exhale gently.');
        break;

      case STATES.BOLT_HOLD:
        setPhaseColor(COLORS.BOLT_HOLD);
        css('--phase-duration', '1.0s');
        setScale('scale-hold');
        showOnly(['phase-label','hold-timer','hold-target-display','tap-prompt']);
        e.phaseLabel.textContent = 'BOLT HOLD';
        e.holdTimer.textContent = '0';
        e.holdTargetDisplay.textContent = 'Stop at FIRST definite urge to breathe';
        e.tapPrompt.textContent = 'TAP ON FIRST URGE';
        e.roundIndicator.textContent = 'BOLT CO₂ Baseline Test';
        setRingProgress(0);
        makeTappable(true, 'Tap to record BOLT score');
        App.Liquid.set(COLORS.BOLT_HOLD, {mode:'fixed', scale:0.15, agitation:0.15});
        announce('BOLT hold started. Tap or press Space at the first definite urge to breathe.');
        break;

      case STATES.PAUSED:
        setPhaseColor( COLORS.PAUSED);
        css('--phase-duration', '0.5s');
        setScale('scale-idle');
        showOnly(['phase-label','idle-subtitle']);
        e.phaseLabel.textContent = 'PAUSED';
        e.idleSubtitle.textContent = 'Press RESUME, Space, or tap to continue';
        e.roundIndicator.textContent = roundText;
        makeTappable(true, 'Resume session');
        e.circleGlow.classList.add('glow-pause');
        App.Liquid.set(COLORS.PAUSED, {mode:'fixed', agitation:0.06});
        announce('Paused. Press resume, space, or tap the circle to continue.');
        break;

      case STATES.BREATHING_IN:
        var breath1 = App.Session.getBreathCount();
        var max1    = cfg.getBreathsForRound(round);
        var bStyle1 = cfg.get('breathStyle');
        var isDoubleIn = bStyle1 === 'doubleInhale';
        setPhaseColor( COLORS.BREATHING_IN);
        css('--phase-duration', (cfg.get('inhaleDuration') * cfg.getRampFactor(round)) + 's');
        setScale('scale-inhale');
        showOnly(['phase-label','breath-counter','breath-time-remaining']);
        e.phaseLabel.textContent    = isDoubleIn ? 'INHALE 1/2' : (bStyle1 === 'kapalabhati' ? 'PASSIVE IN' : 'INHALE');
        e.breathCounter.textContent = breath1 + ' / ' + max1;
        e.roundIndicator.textContent = roundText;
        if(opts.resuming) {
          var dInMs = cfg.get('inhaleDuration') * cfg.getRampFactor(round) * 1000;
          updateBreathingProgress(App.Timer.getElapsed(), dInMs, true);
        } else {
          setRingProgress(0);
        }
        makeTappable(false);
        App.Liquid.set(COLORS.BREATHING_IN, {mode:'breath', agitation:0.85});
        if(!opts.resuming && (breath1 === 1 || breath1 % 10 === 0)) {
          announce('Inhale. Breath ' + breath1 + ' of ' + max1);
        }
        break;

      case STATES.BREATHING_OUT:
        var breath2 = App.Session.getBreathCount();
        var max2    = cfg.getBreathsForRound(round);
        var bStyle2 = cfg.get('breathStyle');
        setPhaseColor( COLORS.BREATHING_OUT);
        css('--phase-duration', (cfg.get('exhaleDuration') * cfg.getRampFactor(round)) + 's');
        setScale('scale-exhale');
        showOnly(['phase-label','breath-counter','breath-time-remaining']);
        e.phaseLabel.textContent    = bStyle2 === 'bhramari' ? 'HUM OUT' : (bStyle2 === 'kapalabhati' ? 'PUMP OUT' : 'EXHALE');
        e.breathCounter.textContent = breath2 + ' / ' + max2;
        e.roundIndicator.textContent = roundText;
        if(opts.resuming) {
          var dOutMs = cfg.get('exhaleDuration') * cfg.getRampFactor(round) * 1000;
          updateBreathingProgress(App.Timer.getElapsed(), dOutMs, false);
        } else {
          setRingProgress(1);
        }
        makeTappable(false);
        App.Liquid.set(COLORS.BREATHING_OUT, {mode:'breath', agitation: bStyle2 === 'kapalabhati' ? 0.95 : 0.75});
        break;

      case STATES.PAUSE_AFTER_INHALE:
        setPhaseColor( COLORS.PAUSE_AFTER_INHALE);
        css('--phase-duration', '0.3s');
        setScale('scale-pause-inhale');
        showOnly(['phase-label','pause-countdown']);
        e.phaseLabel.innerHTML = 'PAUSE<br><span style="font-size:0.5em;letter-spacing:0.1em">LUNGS FULL</span>';
        var piDurMs = cfg.get('pauseAfterInhale') * 1000;
        if(opts.resuming) updatePauseCountdown(App.Timer.getElapsed(), piDurMs);
        else { e.pauseCountdown.textContent = cfg.get('pauseAfterInhale').toFixed(1) + 's'; setRingProgress(0); }
        e.roundIndicator.textContent = roundText;
        makeTappable(false);
        e.circleGlow.classList.add('glow-pause');
        App.Liquid.set(COLORS.PAUSE_AFTER_INHALE, {mode:'fixed', scale:1, agitation:0.2});
        if(!opts.resuming) announce('Pause. Hold with lungs full.');
        break;

      case STATES.PAUSE_AFTER_EXHALE:
        setPhaseColor( COLORS.PAUSE_AFTER_EXHALE);
        css('--phase-duration', '0.3s');
        setScale('scale-pause-exhale');
        showOnly(['phase-label','pause-countdown']);
        e.phaseLabel.innerHTML = 'PAUSE<br><span style="font-size:0.5em;letter-spacing:0.1em">LUNGS EMPTY</span>';
        var peDurMs = cfg.get('pauseAfterExhale') * 1000;
        if(opts.resuming) updatePauseCountdown(App.Timer.getElapsed(), peDurMs);
        else { e.pauseCountdown.textContent = cfg.get('pauseAfterExhale').toFixed(1) + 's'; setRingProgress(0); }
        e.roundIndicator.textContent = roundText;
        makeTappable(false);
        e.circleGlow.classList.add('glow-pause');
        App.Liquid.set(COLORS.PAUSE_AFTER_EXHALE, {mode:'fixed', scale:0, agitation:0.2});
        if(!opts.resuming) announce('Pause. Hold with lungs empty.');
        break;

      case STATES.HOLD:
        var target = App.Session.getHoldTarget() || cfg.getHoldTarget(round);
        setPhaseColor( COLORS.HOLD);
        css('--phase-duration', '1.2s');
        setScale('scale-hold');
        showOnly(['phase-label','hold-timer','hold-target-display','tap-prompt']);
        e.phaseLabel.textContent       = 'HOLD';
        if(opts.resuming) {
          var curHoldSec = Math.floor(App.Timer.getElapsed() / 1000);
          updateHoldTimer(curHoldSec, target);
          var gSec = App.Session.getGhostSec ? App.Session.getGhostSec() : 0;
          setupGhostTarget(gSec, target);
          if(App.Session.isRoundGhostOvertaken && App.Session.isRoundGhostOvertaken()) {
            showGhostOvertaken(gSec);
          }
        } else {
          e.holdTimer.textContent = '0';
          e.holdTimer.classList.remove('hold-bloom');
          void e.holdTimer.offsetWidth;
          e.holdTimer.classList.add('hold-bloom');
          setRingProgress(0);
        }
        e.holdTargetDisplay.textContent = 'Target: ' + target + 's';
        e.tapPrompt.textContent        = 'TAP TO BREATHE';
        e.roundIndicator.textContent    = roundText;
        makeTappable(true);
        App.Liquid.set(COLORS.HOLD, {mode:'fixed', scale:0.12, agitation:0.12});
        if(!opts.resuming) announce('Hold your breath. Tap or press Space to breathe. Target: ' + target + ' seconds.');
        break;

      case STATES.RECOVERY_IN:
        setPhaseColor( COLORS.RECOVERY_IN);
        css('--phase-duration', RECOVERY_BREATH_DUR + 's');
        setScale('scale-recovery-in');
        showOnly(['phase-label']);
        e.phaseLabel.innerHTML = 'RECOVERY<br><span style="font-size:0.62em;letter-spacing:0.1em">INHALE</span>';
        e.roundIndicator.textContent = roundText;
        if(opts.resuming) updateBreathingProgress(App.Timer.getElapsed(), RECOVERY_BREATH_DUR * 1000, true);
        else setRingProgress(0);
        makeTappable(false);
        App.Liquid.set(COLORS.RECOVERY_IN, {mode:'breath', agitation:0.5});
        if(!opts.resuming) announce('Recovery inhale. Breathe in deeply.');
        break;

      case STATES.RECOVERY_HOLD:
        setPhaseColor( COLORS.RECOVERY_HOLD);
        css('--phase-duration', '0.5s');
        setScale('scale-recovery-hold');
        showOnly(['phase-label','recovery-countdown']);
        e.phaseLabel.textContent = 'HOLD';
        var rhSec = cfg.get('recoveryHold');
        if(opts.resuming) {
          var rhEl = App.Timer.getElapsed();
          updateRecoveryCountdown(Math.max(0, rhSec - Math.floor(rhEl/1000)), rhEl, rhSec * 1000);
        } else {
          e.recoveryCountdown.textContent = rhSec;
          setRingProgress(1);
        }
        e.roundIndicator.textContent    = roundText;
        makeTappable(false);
        App.Liquid.set(COLORS.RECOVERY_HOLD, {mode:'fixed', scale:1, agitation:0.15});
        if(!opts.resuming) announce('Hold your breath for ' + rhSec + ' seconds.');
        break;

      case STATES.RECOVERY_OUT:
        setPhaseColor( COLORS.RECOVERY_OUT);
        css('--phase-duration', RECOVERY_BREATH_DUR + 's');
        setScale('scale-recovery-out');
        showOnly(['phase-label']);
        e.phaseLabel.innerHTML = 'RECOVERY<br><span style="font-size:0.62em;letter-spacing:0.1em">EXHALE</span>';
        e.roundIndicator.textContent = roundText;
        if(opts.resuming) updateBreathingProgress(App.Timer.getElapsed(), RECOVERY_BREATH_DUR * 1000, false);
        makeTappable(false);
        App.Liquid.set(COLORS.RECOVERY_OUT, {mode:'breath', agitation:0.4});
        if(!opts.resuming) announce('Recovery exhale. Breathe out slowly.');
        break;

      case STATES.ROUND_COMPLETE:
        setPhaseColor( COLORS.ROUND_COMPLETE);
        css('--phase-duration', '0.5s');
        setScale('scale-complete');
        showOnly(['round-summary']);
        if(opts.resuming && App.Session.getLastRoundSummary && App.Session.getLastRoundSummary()) {
          showRoundSummary(App.Session.getLastRoundSummary());
          var rcRem = Math.max(0, ROUND_SUMMARY_DUR - Math.floor(App.Timer.getElapsed() / 1000));
          updateSummaryCountdown(rcRem, round, total);
        }
        e.roundIndicator.textContent = '';
        makeTappable(false);
        App.Liquid.set(COLORS.ROUND_COMPLETE, {mode:'drift', scale:0.55, amp:0.05, speed:0.15, agitation:0.35});
        break;

      case STATES.SLEEPING:
        setPhaseColor( COLORS.SLEEPING);
        css('--phase-duration', '4s');
        setScale('scale-idle');
        showOnly([]);
        e.roundIndicator.textContent = '';
        setRingProgress(0);
        makeTappable(false);
        App.Liquid.set(COLORS.SLEEPING, {mode:'drift', scale:0.4, amp:0.03, speed:0.08, agitation:0.1});
        announce('Sleep mode. Tap the screen to show the end sleep button.');
        break;

      case STATES.FOCUSING:
        setPhaseColor(COLORS.FOCUSING);
        css('--phase-duration', '2s');
        setScale('scale-idle');
        showOnly([]);
        e.roundIndicator.textContent = '';
        setRingProgress(0);
        makeTappable(false);
        App.Liquid.set(COLORS.FOCUSING, {mode:'drift', scale:0.4, amp:0.02, speed:0.06, agitation:0.08});
        break;

      case STATES.SESSION_COMPLETE:
        setPhaseColor( COLORS.SESSION_COMPLETE);
        css('--phase-duration', '2s');
        setScale('scale-complete');
        e.circleGlow.classList.add('glow-complete');
        showOnly(['phase-label','idle-subtitle']);
        e.phaseLabel.textContent    = 'COMPLETE';
        var holds = App.Session.getRoundHolds();
        if(holds.length) {
          var best = Math.max.apply(null, holds);
          var line = 'Holds: '
            + holds.map(function(h) { return Math.round(h) + 's'; }).join(' · ')
            + '  ·  Best ' + Math.round(best) + 's';
          var prevB = App.Session.getPrevSessionBest();
          if(prevB > 0) {
            var delta = best - prevB;
            line += '  ·  ' + (delta >= 0 ? '+' : '−') + Math.abs(delta).toFixed(0)
                  + 's vs last session';
          }
          var slept = App.Session.getLastSleepSec();
          if(slept > 60) line += '  ·  Slept ' + fmtSleep(slept);
          e.idleSubtitle.textContent = line;
        } else {
          var slept2 = App.Session.getLastSleepSec();
          e.idleSubtitle.textContent = slept2 > 60
            ? 'Session finished. Slept ' + fmtSleep(slept2) + '.'
            : 'Session finished. Well done!';
        }
        e.roundIndicator.textContent = '';
        setRingProgress(1);
        makeTappable(false);
        if(App.Session.isNewRecord()) {
          e.phaseLabel.textContent = '★ NEW RECORD ★';
          setPhaseColor( '#FFD700');
          App.Liquid.set('#FFD700', {mode:'drift', scale:0.6, amp:0.08, speed:0.25, agitation:0.6});
          App.Liquid.burst();
          announce('Session complete. New record!');
        } else {
          App.Liquid.set(COLORS.SESSION_COMPLETE, {mode:'drift', scale:0.55, amp:0.06, speed:0.12, agitation:0.35});
          announce('Session complete. Well done!');
        }
        break;
    }

    /* animate the phase label when its text changes */
    var lblText = e.phaseLabel.textContent;
    if(!e.phaseLabel.classList.contains('hidden') && lblText && lblText !== lastLabel) {
      lastLabel = lblText;
      e.phaseLabel.classList.remove('label-swap');
      void e.phaseLabel.offsetWidth;
      e.phaseLabel.classList.add('label-swap');
    }
  }
  var lastLabel = '';

  function setRingProgress(fraction) {
    /* fraction: 0 = empty, 1 = full ring */
    if(!e.circleRing) return;
    var offset = e.CIRCUMFERENCE * (1 - Math.min(1, Math.max(0, fraction)));
    e.circleRing.style.strokeDashoffset = offset;
    if(e.circleRingGlow) e.circleRingGlow.style.strokeDashoffset = offset;
  }

  function updateBreathingProgress(elapsed, durationMs, isInhale) {
    var rawP = Math.min(1, Math.max(0, elapsed / durationMs));
    var progress = rawP;
    if(isInhale && App.Config.get('breathStyle') === 'doubleInhale') {
      if(rawP < 0.68) {
        progress = (rawP / 0.68) * 0.76;
        if(e.phaseLabel && e.phaseLabel.textContent !== 'INHALE 1/2') {
          e.phaseLabel.textContent = 'INHALE 1/2';
        }
      } else {
        progress = 0.76 + ((rawP - 0.68) / 0.32) * 0.24;
        if(e.phaseLabel && e.phaseLabel.textContent !== 'SIP IN 2/2') {
          e.phaseLabel.textContent = 'SIP IN 2/2';
          e.phaseLabel.classList.remove('label-swap');
          void e.phaseLabel.offsetWidth;
          e.phaseLabel.classList.add('label-swap');
        }
      }
    }
    /* Inhale: ring fills 0→1; Exhale: ring empties 1→0 */
    setRingProgress(isInhale ? progress : 1 - progress);
    updateGeometricGuide(isInhale ? STATES.BREATHING_IN : STATES.BREATHING_OUT, rawP);
    /* Liquid blob + ambience track the same progress (frame-locked to the timer) */
    App.Liquid.setBreath(isInhale ? progress : 1 - progress);
    App.Ambience.setBreath(isInhale ? progress : 1 - progress);
    /* Update time remaining */
    var remaining = Math.max(0, (durationMs - elapsed) / 1000);
    if(e.breathTimeRemaining) {
      e.breathTimeRemaining.textContent = remaining.toFixed(1) + 's';
    }
  }

  function setBoltPrepPhase(isInhale) {
    if(!e.phaseLabel) return;
    if(isInhale) {
      setPhaseColor(COLORS.BOLT_PREP);
      setScale('scale-inhale');
      e.phaseLabel.textContent = 'NORMAL INHALE';
    } else {
      setPhaseColor(COLORS.BREATHING_OUT);
      setScale('scale-exhale');
      e.phaseLabel.textContent = 'GENTLE EXHALE';
      if(e.idleSubtitle) e.idleSubtitle.textContent = 'Exhale normally through nose, then hold';
    }
  }

  function updateBoltPrepProgress(elapsed, durMs) {
    var half = durMs / 2;
    var p = elapsed < half ? (elapsed / half) : (1 - (elapsed - half) / half);
    p = Math.min(1, Math.max(0, p));
    setRingProgress(p);
    App.Liquid.setBreath(p);
    var rem = Math.max(0, (durMs - elapsed) / 1000);
    if(e.breathTimeRemaining) e.breathTimeRemaining.textContent = rem.toFixed(1) + 's';
  }

  function updateBoltTimer(secs) {
    if(e.holdTimer) e.holdTimer.textContent = secs;
    setRingProgress(Math.min(1, secs / 40));
    App.Liquid.setPressure(Math.min(1.2, secs / 40));
  }

  function showBoltModal(res) {
    var ov = document.getElementById('bolt-overlay');
    if(!ov || !res) return;
    var scoreEl = document.getElementById('bolt-val-score');
    var badgeEl = document.getElementById('bolt-badge');
    var subEl   = document.getElementById('bolt-sub');
    var advEl   = document.getElementById('bolt-advice');
    if(scoreEl) scoreEl.textContent = res.score + 's';
    if(badgeEl && res.tierInfo) badgeEl.textContent = res.tierInfo.tier;
    if(subEl) {
      var deltaTxt = res.delta !== 0 ? (' · ' + (res.delta > 0 ? '+' : '') + res.delta + 's vs last') : '';
      subEl.textContent = (res.isNewBest ? '🔥 New Personal Best! ' : ('Personal Best: ' + res.best + 's')) + deltaTxt;
    }
    if(advEl && res.tierInfo) {
      advEl.innerHTML = '<strong>' + res.tierInfo.summary + '</strong><br>' + res.tierInfo.advice;
    }
    ov.classList.remove('hidden');
    if(App.ModalFocus) App.ModalFocus.trap(ov);
  }

  function hideBoltModal() {
    var ov = document.getElementById('bolt-overlay');
    if(ov && !ov.classList.contains('hidden')) {
      ov.classList.add('hidden');
      if(App.ModalFocus) App.ModalFocus.release(ov);
    }
  }

  function updateHoldTimer(secs, target) {
    if(e.holdTimer) e.holdTimer.textContent = String(secs);
    App.Liquid.setPressure(target > 0 ? Math.min(1.2, secs / Math.max(1, target)) : 0.35);
    /* Fill ring toward target (guard: target can be 0 for no-hold presets) */
    if(target > 0) {
      setRingProgress(Math.min(1, secs / target));
      if(secs >= target && !e.circleWrapper.classList.contains('hold-target-reached')) {
        e.circleWrapper.classList.add('hold-target-reached');
        setPhaseColor(COLORS.SESSION_COMPLETE);
      }
    } else {
      setRingProgress(0);
    }
  }

  function updateGetReadyCountdown(secs) {
    if(e.pauseCountdown) e.pauseCountdown.textContent = secs;
  }

  function updateRecoveryCountdown(rem, elapsed, durMs) {
    if(e.recoveryCountdown) e.recoveryCountdown.textContent = rem;
    if(durMs && durMs > 0) setRingProgress(1 - Math.min(1, Math.max(0, (elapsed || 0) / durMs)));
  }

  function updateStageTransitionCountdown(rem, nextLabel) {
    if(e.pauseCountdown) e.pauseCountdown.textContent = rem;
    if(e.idleSubtitle) e.idleSubtitle.textContent = 'Up next: ' + (nextLabel || 'Next Stage');
  }

  function updatePauseCountdown(elapsed, durationMs) {
    var remaining = Math.max(0, (durationMs - elapsed) / 1000);
    if(e.pauseCountdown) e.pauseCountdown.textContent = remaining.toFixed(1) + 's';
    var p = durationMs > 0 ? Math.min(1, elapsed / durationMs) : 0;
    setRingProgress(p);
    var curSt = App.Session ? App.Session.getState() : '';
    if(curSt === STATES.PAUSE_AFTER_INHALE || curSt === STATES.PAUSE_AFTER_EXHALE) {
      updateGeometricGuide(curSt, p);
    }
  }

  function showRoundSummary(s) {
    e.summaryTitle.textContent = 'ROUND ' + s.roundNumber + ' COMPLETE';
    if(s.holdTarget > 0) {
      var ach  = s.holdAchieved.toFixed(1);
      var diff = s.holdAchieved - s.holdTarget;
      var dTxt = diff >= 0
        ? '+' + diff.toFixed(1) + 's above target'
        : Math.abs(diff).toFixed(1) + 's below target';
      e.summaryHold.textContent    = ach + 's';
      var details = 'Target: ' + s.holdTarget + 's  \u2022  ' + dTxt;
      if(s.urge != null) details += '  \u2022  Urge at ' + Math.round(s.urge) + 's';
      e.summaryDetails.textContent = details;
      announce('Round ' + s.roundNumber + ' complete. Hold: ' + ach + ' seconds.');
    } else {
      e.summaryHold.textContent    = '';
      e.summaryDetails.textContent = '';
      announce('Round ' + s.roundNumber + ' complete.');
    }
    e.summaryNext.textContent = s.roundNumber < s.totalRounds
      ? 'Next round in ' + ROUND_SUMMARY_DUR + '...'
      : '';
  }

  function updateSummaryCountdown(secs, nextRound, totalRounds) {
    if(e.summaryNext && nextRound <= totalRounds)
      e.summaryNext.textContent = 'Next round in ' + secs + '...';
  }

  function estimateText() {
    var actR = (App.Routines && App.Routines.getActive) ? App.Routines.getActive() : null;
    var secs = actR ? App.Routines.estimateSeconds(actR) : App.Config.estimateSeconds();
    var mins = Math.round(secs / 60);
    if(mins < 1) return 'Est. ~<1 min · press START';
    if(mins >= 60) {
      var h = Math.floor(mins / 60);
      var rm = mins % 60;
      return 'Est. ~' + h + 'h' + (rm > 0 ? (' ' + rm + 'm') : '') + ' · press START';
    }
    return 'Est. ~' + mins + ' min · press START';
  }

  /* AUTO-DIM plumbing */
  var dimTimer = null;
  function scheduleDim() {
    if(App.Config.get('autoDim') !== 'on') return;
    dimTimer = setTimeout(function() {
      document.body.classList.add('dimmed');
    }, 8000);
  }
  function cancelDim() {
    if(dimTimer) { clearTimeout(dimTimer); dimTimer = null; }
    document.body.classList.remove('dimmed');
  }
  /* called on pointer activity: wake the screen, re-arm while still holding */
  function pokeDim() {
    if(!document.body.classList.contains('dimmed') && !dimTimer) return;
    cancelDim();
    if(App.Session.getState() === STATES.HOLD) scheduleDim();
  }

  /* SLEEP MODE plumbing */
  function fmtSleep(s) {
    var h = Math.floor(s/3600), m = Math.floor(s%3600/60);
    return h ? h + 'h ' + m + 'm' : m + 'm';
  }
  var sleepPeekTimer = null, sleepTickTimer = null;
  function updateSleepElapsed() {
    var s = App.Session.getSleepElapsedSec();
    var h = Math.floor(s/3600), m = Math.floor(s%3600/60), sec = s%60;
    var mm = h ? String(m).padStart(2,'0') : String(m);
    document.getElementById('sleep-elapsed').textContent =
      (h ? h + ':' + mm + ':' : mm + ':') + String(sec).padStart(2,'0');
  }
  function enterSleep() {
    var ov = document.getElementById('sleep-overlay');
    ov.classList.remove('hidden');
    void ov.offsetWidth;   /* flush display change so the 4s opacity fade runs */
    document.getElementById('sleep-hint').textContent =
      (App.Config.get('ambience') === 'off' && App.Config.get('ambience2') === 'off')
        ? 'SLEEPING — SILENT — TAP END TO FINISH'
        : 'SLEEPING — TAP END TO FINISH';
    document.body.classList.add('sleeping');
    cancelDim();
  }
  function peekSleep() {
    if(!document.body.classList.contains('sleeping')) return;
    updateSleepElapsed();
    document.body.classList.add('sleep-peek');
    if(!sleepTickTimer) sleepTickTimer = setInterval(updateSleepElapsed, 1000);
    clearTimeout(sleepPeekTimer);
    sleepPeekTimer = setTimeout(function() {
      document.body.classList.remove('sleep-peek');
      clearInterval(sleepTickTimer); sleepTickTimer = null;
    }, 5000);
  }
  function exitSleep() {
    clearTimeout(sleepPeekTimer); sleepPeekTimer = null;
    clearInterval(sleepTickTimer); sleepTickTimer = null;
    document.body.classList.remove('sleeping');
    document.body.classList.remove('sleep-peek');
    document.getElementById('sleep-overlay').classList.add('hidden');
  }

  function showUrgeMarked(t) {
    var btn = document.getElementById('urge-btn');
    if(!btn) return;
    btn.textContent = 'URGE AT ' + Math.round(t) + 'S';
    btn.classList.add('marked');
    btn.disabled = true;
    announce('Urge marked at ' + Math.round(t) + ' seconds.');
  }

  function refreshIdleTitle() {
    var curLabel = App.Presets.getCurrentLabel();
    var curId = App.Presets.detectPreset ? App.Presets.detectPreset() : '';
    var pillLbl = document.getElementById('browse-pill-label');
    var pillIcon = document.getElementById('browse-pill-icon');
    if(pillLbl) pillLbl.textContent = curLabel;
    if(pillIcon && App.Presets.getMeta) {
      var m = App.Presets.getMeta(curId);
      pillIcon.textContent = (m && m.icon) ? m.icon : '🌬️';
    }
    if(!e.idleTitle) return;
    if(e.idleTitle.classList.contains('hidden')) return;
    e.idleTitle.textContent = curLabel;
    if(e.idleSubtitle && !e.idleSubtitle.classList.contains('hidden')
        && App.Session.getState() === STATES.IDLE) {
      e.idleSubtitle.textContent = estimateText();
    }
  }

  function setupGhostTarget(ghostSec, holdTarget) {
    var pip = document.getElementById('ghost-pip');
    var lbl = document.getElementById('ghost-label');
    if(!pip || !lbl) return;
    if(ghostSec <= 0 || holdTarget <= 0) {
      pip.classList.add('hidden');
      lbl.classList.add('hidden');
      return;
    }
    var frac = Math.min(1.0, ghostSec / holdTarget);
    var angle = -Math.PI / 2 + frac * 2 * Math.PI;
    var cx = 100 + 88 * Math.cos(angle);
    var cy = 100 + 88 * Math.sin(angle);
    pip.setAttribute('cx', cx.toFixed(2));
    pip.setAttribute('cy', cy.toFixed(2));
    pip.classList.remove('hidden', 'ghost-overtaken');

    var m = Math.floor(ghostSec / 60);
    var s = Math.floor(ghostSec % 60);
    var timeStr = m > 0 ? (m + ':' + (s < 10 ? '0' : '') + s) : (s + 's');
    lbl.textContent = '🎯 Target PB: ' + timeStr;
    lbl.classList.remove('hidden');
  }

  function showGhostOvertaken(ghostSec) {
    var pip = document.getElementById('ghost-pip');
    var lbl = document.getElementById('ghost-label');
    if(pip) pip.classList.add('ghost-overtaken');
    if(lbl) {
      lbl.textContent = '🔥 PB OVERTAKEN!';
      lbl.classList.remove('hidden');
    }
  }

  function hideGhostTarget() {
    var pip = document.getElementById('ghost-pip');
    var lbl = document.getElementById('ghost-label');
    if(pip) pip.classList.add('hidden');
    if(lbl) lbl.classList.add('hidden');
  }

  var milestoneTimer = null;
  function showHoldMilestone(secs) {
    var banner = document.getElementById('hold-milestone-banner');
    if(!banner) return;
    var m = Math.floor(secs / 60);
    var s = secs % 60;
    var str = m > 0 ? (m + 'm' + (s > 0 ? (' ' + s + 's') : '')) : (s + 's');
    banner.textContent = '✨ ' + str + ' MILESTONE';
    banner.classList.remove('hidden');
    banner.classList.add('active');
    if(milestoneTimer) clearTimeout(milestoneTimer);
    milestoneTimer = setTimeout(function() {
      if(banner) {
        banner.classList.remove('active');
        banner.classList.add('hidden');
      }
    }, 2500);
  }

  function hideHoldMilestone() {
    if(milestoneTimer) clearTimeout(milestoneTimer);
    var banner = document.getElementById('hold-milestone-banner');
    if(banner) {
      banner.classList.remove('active');
      banner.classList.add('hidden');
    }
  }

  function updateFlowIndicator(inSync, hasTouched) {
    var el = document.getElementById('flow-indicator');
    if(!el) return;
    el.classList.remove('hidden', 'flow-perfect', 'flow-good', 'flow-sync');
    if(!hasTouched) {
      el.textContent = '⚡ HOLD = IN · RELEASE = OUT';
      el.classList.add('flow-sync');
    } else if(inSync) {
      el.textContent = '⚡ IN FLOW';
      el.classList.add('flow-perfect');
    } else {
      el.textContent = '⚡ HOLD = IN · RELEASE = OUT';
      el.classList.add('flow-sync');
    }
  }

  function hideFlowIndicator() {
    var el = document.getElementById('flow-indicator');
    if(el) el.classList.add('hidden');
  }

  /* FOCUS MODE plumbing */
  var focusSighTimer = null;
  function enterFocus(opts) {
    opts = opts || {};
    var ov = document.getElementById('focus-overlay');
    if(!ov) return;
    var stepWrap = document.getElementById('focus-step-wrap');
    var stepTextEl = document.getElementById('focus-step-text');
    var stepDoneEl = document.getElementById('focus-step-done');
    if(stepDoneEl) stepDoneEl.checked = false;
    if(stepWrap && stepTextEl) {
      if(opts.stepText) {
        stepTextEl.textContent = opts.stepText;
        stepWrap.classList.remove('hidden');
      } else {
        stepTextEl.textContent = '';
        stepWrap.classList.add('hidden');
      }
    }
    var sighEl = document.getElementById('focus-sigh-banner');
    if(sighEl) sighEl.classList.add('hidden');
    var soundBtn = document.getElementById('btn-focus-sound');
    if(soundBtn) {
      var muted = App.Audio && App.Audio.isMasterMuted && App.Audio.isMasterMuted();
      var hasAmb = App.Config && (App.Config.get('ambience') !== 'off' || App.Config.get('ambience2') !== 'off');
      soundBtn.textContent = muted ? 'Sound Off' : (hasAmb ? 'Brown / Ambience' : 'Sound On');
    }
    updateFocusTimer(opts.durationSec || 1500, opts.durationSec || 1500, false);
    ov.classList.remove('hidden');
    document.body.classList.add('focusing');
    announce('Focus timer started.');
  }

  function updateFocusTimer(remSec, totalSec, isPaused) {
    var disp = document.getElementById('focus-timer-display');
    var lbl  = document.getElementById('focus-status-label');
    var ring = document.getElementById('focus-ring-fill');
    var pBtn = document.getElementById('btn-focus-pause');
    if(disp) disp.textContent = formatTimeMinSec(Math.max(0, remSec));
    if(lbl)  lbl.textContent = isPaused ? 'PAUSED' : 'FOCUSING';
    if(pBtn) pBtn.textContent = isPaused ? 'Resume' : 'Pause';
    if(ring && totalSec > 0) {
      var frac = Math.max(0, Math.min(1, remSec / totalSec));
      ring.style.strokeDashoffset = (e.CIRCUMFERENCE || 552.92) * (1 - frac);
    }
  }

  function showFocusSigh() {
    var sighEl = document.getElementById('focus-sigh-banner');
    if(!sighEl) return;
    sighEl.classList.remove('hidden');
    clearTimeout(focusSighTimer);
    focusSighTimer = setTimeout(function() {
      if(sighEl) sighEl.classList.add('hidden');
    }, 10000);
  }

  function exitFocus() {
    clearTimeout(focusSighTimer);
    focusSighTimer = null;
    document.body.classList.remove('focusing');
    var ov = document.getElementById('focus-overlay');
    if(ov) ov.classList.add('hidden');
  }

  function updateStreakBadge() {
    var mode = (App.Config && App.Config.get) ? (App.Config.get('momentumMode') || 'grace') : 'grace';
    var info = (App.History && App.History.getMomentumInfo) ? App.History.getMomentumInfo() : { classicStreak: 0, graceStreak: 0, graceUsed: false, weeklyDays: 0, weeklyGoal: 4 };
    var countEl = document.getElementById('streak-badge-val') || document.getElementById('streak-count');
    var btn = document.getElementById('streak-badge-btn');
    var flameEl = btn ? btn.querySelector('.streak-flame') : null;
    if(!btn) return;
    if(mode === 'hidden') {
      btn.classList.add('hidden');
      return;
    }
    btn.classList.remove('hidden');
    if(mode === 'weekly') {
      if(flameEl) flameEl.textContent = '🌿';
      if(countEl) countEl.textContent = info.weeklyDays + '/' + info.weeklyGoal + ' wk';
      btn.title = 'Weekly Rhythm: ' + info.weeklyDays + ' of ' + info.weeklyGoal + ' days this week - Click for Stats';
      btn.setAttribute('aria-label', info.weeklyDays + ' of ' + info.weeklyGoal + ' days practiced this week');
      btn.classList.toggle('active-streak', info.weeklyDays > 0);
      btn.classList.toggle('streak-active', info.weeklyDays > 0);
      return;
    }
    var val = mode === 'classic' ? info.classicStreak : info.graceStreak;
    if(flameEl) flameEl.textContent = (mode === 'grace' && val === 0) ? '🌱' : '🔥';
    if(countEl) countEl.textContent = val;
    var shieldNote = (mode === 'grace' && info.graceUsed) ? ' (🛡️ 1-Day Grace Shield active)' : '';
    btn.title = (val > 0 ? val + ' Day Streak' : 'Ready to Begin') + shieldNote + ' - Click for Stats';
    btn.setAttribute('aria-label', val > 0 ? (val + ' day streak' + shieldNote) : 'Start your rhythm');
    btn.classList.toggle('active-streak', val > 0);
    btn.classList.toggle('streak-active', val > 0);
  }

  function formatTimeMinSec(sec) {
    var s = Math.max(0, Math.round(sec));
    if(s >= 3600) {
      var h = Math.floor(s / 3600);
      var m = Math.floor((s % 3600) / 60);
      var rem = s % 60;
      return h + ':' + (m < 10 ? '0' : '') + m + ':' + (rem < 10 ? '0' : '') + rem;
    }
    var m2 = Math.floor(s / 60);
    var rem2 = s % 60;
    return m2 + ':' + (rem2 < 10 ? '0' : '') + rem2;
  }

  function showVictoryModal(data) {
    var overlay = document.getElementById('victory-overlay');
    if(!overlay) return;

    var sessionBest = data.sessionBest || 0;
    var totalHoldSec = (data.holds || []).reduce(function(a, b) { return a + b; }, 0);
    var totalBreaths = data.totalBreaths || ((data.rounds || 0) * (data.breaths || 0));

    var vFeelRow = document.getElementById('v-feeling-row');
    if(vFeelRow) {
      vFeelRow.querySelectorAll('.feeling-btn').forEach(function(b) {
        b.classList.remove('selected');
      });
    }

    var archetype = 'MINDFUL BREATH';
    if(sessionBest >= 180) archetype = 'TRANCE MASTER';
    else if(sessionBest >= 120) archetype = 'DEEP DIVER';
    else if(data.flowScore && data.flowScore >= 85) archetype = 'FLOW RESONATOR';
    else if(data.newRecord) archetype = 'RECORD BREAKER';
    else if(data.rounds >= 4) archetype = 'ENDURANCE YOGI';
    else if(data.isSleep !== undefined ? data.isSleep : (App.Config.get('sleepMode') === 'on')) archetype = 'ZEN SLUMBERER';

    var archEl = document.getElementById('victory-archetype');
    if(archEl) {
      archEl.textContent = archetype;
      archEl.classList.toggle('gold', !!data.newRecord);
    }

    var titleEl = document.getElementById('victory-title');
    if(titleEl) titleEl.textContent = data.newRecord ? 'NEW PERSONAL RECORD!' : 'SESSION COMPLETE';

    var subEl = document.getElementById('victory-subtitle');
    if(subEl) {
      subEl.textContent = data.newRecord
        ? 'Outstanding progress! You conquered a new peak threshold.'
        : 'Harmonious session completed. Soak in the stillness.';
    }

    var hasHolds = sessionBest > 0 || totalHoldSec > 0 || (Array.isArray(data.holds) && data.holds.some(function(h) { return h > 0; }));
    var hasHoldTargets = Array.isArray(data.targets) && data.targets.some(function(t) { return t > 0; });
    var isSleepSession = data.isSleep !== undefined ? !!data.isSleep : (App.Config.get('sleepMode') === 'on');
    var activePresetId = data.presetId || (App.Presets && App.Presets.detectPreset ? App.Presets.detectPreset() : '');
    var activeMeta = (App.Presets && App.Presets.getMeta) ? App.Presets.getMeta(activePresetId) : null;
    var isCalmPreset = !!(activeMeta && activeMeta.cat === 'calm');

    var lblBestEl = document.getElementById('v-lbl-best');
    var bestEl = document.getElementById('v-val-best');
    var subBestEl = document.getElementById('v-sub-best');
    var lblRetEl = document.getElementById('v-lbl-retention');
    var retEl = document.getElementById('v-val-retention');
    var subBreathsEl = document.getElementById('v-sub-breaths');
    var lblCo2El = document.getElementById('v-lbl-co2');
    var co2El = document.getElementById('v-val-co2');
    var subCo2El = document.getElementById('v-sub-co2');

    if(hasHolds) {
      if(lblBestEl) lblBestEl.textContent = 'Best Hold';
      if(bestEl) bestEl.textContent = sessionBest >= 60 ? formatTimeMinSec(sessionBest) : (Math.round(sessionBest) + 's');
      if(subBestEl) subBestEl.textContent = data.newRecord ? '🔥 New Best!' : 'Session Peak';
      if(lblRetEl) lblRetEl.textContent = 'Total Retention';
      if(retEl) retEl.textContent = formatTimeMinSec(totalHoldSec);
      if(subBreathsEl) subBreathsEl.textContent = totalBreaths + ' Breaths';
      if(lblCo2El) lblCo2El.textContent = 'CO2 Tolerance';
    } else {
      var durSec = data.durationSec || (App.Config && App.Config.estimateSeconds ? App.Config.estimateSeconds() : 0);
      if(lblBestEl) lblBestEl.textContent = 'Duration';
      if(bestEl) bestEl.textContent = durSec >= 60 ? formatTimeMinSec(durSec) : (Math.round(durSec) + 's');
      if(subBestEl) subBestEl.textContent = 'Session Time';
      if(lblRetEl) lblRetEl.textContent = 'Total Breaths';
      if(retEl) retEl.textContent = String(totalBreaths);
      var rCnt = data.rounds || 1;
      if(subBreathsEl) subBreathsEl.textContent = rCnt + (rCnt === 1 ? ' Round' : ' Rounds');
      if(lblCo2El) lblCo2El.textContent = 'Breath Pace';
    }

    var momMode = (App.Config && App.Config.get) ? (App.Config.get('momentumMode') || 'grace') : 'grace';
    var momInfo = (App.History && App.History.getMomentumInfo) ? App.History.getMomentumInfo() : { weeklyDays: 1, weeklyGoal: 4, graceUsed: false };
    var streakEl = document.getElementById('v-val-streak');
    var subStreakEl = document.getElementById('v-sub-streak');
    if(momMode === 'weekly') {
      if(streakEl) streakEl.textContent = '🌿 ' + momInfo.weeklyDays + '/' + momInfo.weeklyGoal;
      if(subStreakEl) subStreakEl.textContent = 'Days this week';
    } else {
      var stVal = data.streak || 1;
      if(streakEl) streakEl.textContent = '🔥 ' + stVal;
      if(subStreakEl) {
        subStreakEl.textContent = (stVal > 1 ? (stVal + ' Days' + (momInfo.graceUsed ? ' · 🛡️ Grace' : ' in a row')) : 'Session logged!');
      }
    }

    var focusStepInput = document.getElementById('v-focus-step-input');
    if(focusStepInput) {
      var storedStep = '';
      try { storedStep = localStorage.getItem('whm_next_step') || ''; } catch(err) {}
      focusStepInput.value = data.nextStep || storedStep || '';
    }
    var focusWrap = document.getElementById('victory-focus-wrap');
    if(focusWrap) focusWrap.classList.toggle('focus-suggested', !!data.focusSuggested);
    var focusDetails = document.getElementById('victory-focus-details');
    if(focusDetails) {
      var curLens = (App.Lens && App.Lens.get) ? App.Lens.get() : 'all';
      var shouldCollapseFocus = isSleepSession || (isCalmPreset && !data.focusSuggested && curLens !== 'adhd');
      focusDetails.open = !shouldCollapseFocus;
    }
    var fBrownBtn = document.getElementById('v-focus-brown');
    if(fBrownBtn && App.Config) {
      var curA = App.Config.get('ambience');
      var wantBrown = (curA === 'off' || curA === 'brown');
      fBrownBtn.classList.toggle('active', wantBrown);
      fBrownBtn.setAttribute('aria-pressed', wantBrown ? 'true' : 'false');
    }

    var validUrges = (data.urges || []).filter(function(u) { return typeof u === 'number' && u > 0; });
    if(hasHolds) {
      if(validUrges.length > 0) {
        var avgUrge = validUrges.reduce(function(a,b){return a+b;}, 0) / validUrges.length;
        var tier = 'Building';
        if(avgUrge >= 40) tier = 'Elite';
        else if(avgUrge >= 28) tier = 'Advanced';
        else if(avgUrge >= 18) tier = 'Balanced';
        if(co2El) co2El.textContent = Math.round(avgUrge) + 's';
        if(subCo2El) subCo2El.textContent = 'Grade: ' + tier;
      } else {
        var boltLatest = (App.Bolt && App.Bolt.getLatest) ? App.Bolt.getLatest() : 0;
        if(boltLatest > 0) {
          if(co2El) co2El.textContent = boltLatest + 's';
          if(subCo2El) subCo2El.textContent = 'BOLT Baseline';
        } else {
          if(co2El) co2El.textContent = '–';
          if(subCo2El) subCo2El.textContent = 'Tap Urge to grade';
        }
      }
    } else {
      var inh = App.Config.get('inhaleDuration'), pi = App.Config.get('pauseAfterInhale');
      var exh = App.Config.get('exhaleDuration'), pe = App.Config.get('pauseAfterExhale');
      var paceTxt = inh + (pi > 0 ? '-' + pi : '') + '-' + exh + (pe > 0 ? '-' + pe : '') + 's';
      if(co2El) co2El.textContent = paceTxt;
      if(subCo2El) subCo2El.textContent = App.Presets.getCurrentLabel();
    }

    var progWrap = document.querySelector('.victory-progression-wrap');
    if(progWrap) {
      progWrap.classList.toggle('hidden', !!((data.isRoutine && (!data.holds || !data.holds.length)) || (!hasHolds && !hasHoldTargets)));
    }
    var barsEl = document.getElementById('victory-rounds-bars');
    var urgeLegendEl = document.getElementById('v-urge-legend');
    var anyUrgeRendered = false;
    if(barsEl) {
      barsEl.innerHTML = '';
      var totalRounds = data.rounds || (data.holds ? data.holds.length : 1);
      for(var r = 1; r <= totalRounds; r++) {
        var actual = (data.holds && data.holds[r-1]) ? data.holds[r-1] : 0;
        var target = (data.targets && data.targets[r-1] !== undefined)
          ? data.targets[r-1]
          : App.Config.getHoldTarget(r);
        var denom = Math.max(target, actual, 1);
        var pct = target > 0 ? Math.min(100, Math.round((actual / denom) * 100)) : 100;
        var urgeVal = (data.urges && typeof data.urges[r-1] === 'number' && data.urges[r-1] > 0) ? data.urges[r-1] : null;
        var urgeHtml = '';
        if(urgeVal !== null && denom > 0) {
          var urgePct = Math.min(98, Math.max(2, Math.round((urgeVal / denom) * 100)));
          urgeHtml = '<div class="v-round-bar-urge" title="First urge at ' + Math.round(urgeVal) + 's" style="left:' + urgePct + '%"></div>';
          anyUrgeRendered = true;
        }
        var row = document.createElement('div');
        row.className = 'v-round-bar-row';
        var colorCls = actual >= target ? 'bar-success' : (actual >= target * 0.75 ? 'bar-good' : 'bar-mid');
        var valTxt = target > 0
          ? ((actual >= 60 ? formatTimeMinSec(actual) : (Math.round(actual) + 's')) + ' / ' + (target >= 60 ? formatTimeMinSec(target) : (target + 's')))
          : (((data.roundBreaths && data.roundBreaths[r-1] !== undefined) ? data.roundBreaths[r-1] : App.Config.getBreathsForRound(r)) + ' breaths');
        row.innerHTML =
          '<span class="v-round-bar-lbl">R' + r + '</span>' +
          '<div class="v-round-bar-track">' +
            '<div class="v-round-bar-fill ' + colorCls + '" style="width:' + pct + '%"></div>' +
            urgeHtml +
          '</div>' +
          '<span class="v-round-bar-val">' + valTxt + '</span>';
        barsEl.appendChild(row);
      }
    }
    if(urgeLegendEl) {
      urgeLegendEl.classList.toggle('hidden', !anyUrgeRendered);
    }

    var journeyWrap = document.getElementById('victory-journey-wrap');
    var journeyText = document.getElementById('victory-journey-text');
    var journeyBtn = document.getElementById('btn-victory-next-day');
    if(journeyWrap && journeyBtn) {
      if(data.journeyDay && data.journeyDay >= 1 && data.journeyDay < 7) {
        var nextDay = data.journeyDay + 1;
        if(journeyText) journeyText.textContent = '✨ Day ' + data.journeyDay + ' Complete!';
        journeyBtn.textContent = '🌱 Load Day ' + nextDay + ' of 7-Day Journey →';
        journeyBtn.setAttribute('data-next-preset', 'journey_d' + nextDay);
        journeyWrap.classList.remove('hidden');
      } else if(data.journeyDay === 7) {
        if(journeyText) journeyText.textContent = '🏆 All 7 Days Complete!';
        journeyBtn.textContent = '🎓 7-Day Journey Complete! View Stats';
        journeyBtn.setAttribute('data-next-preset', 'stats');
        journeyWrap.classList.remove('hidden');
      } else {
        journeyWrap.classList.add('hidden');
      }
    }

    var flowWrap = document.getElementById('victory-flow-wrap');
    var flowText = document.getElementById('victory-flow-text');
    if(flowWrap && flowText) {
      if(data.flowScore !== null && data.flowScore !== undefined) {
        flowText.textContent = 'Cadence Flow: ' + data.flowScore + '% synchronized';
        flowWrap.classList.remove('hidden');
      } else {
        flowWrap.classList.add('hidden');
      }
    }

    var stagesWrap = document.getElementById('victory-stages-wrap');
    var stagesList = document.getElementById('victory-stages-list');
    if(stagesWrap && stagesList) {
      if(data.isRoutine && data.stages && data.stages.length) {
        stagesList.textContent = data.stages.map(function(st, i) {
          return (i + 1) + '. ' + st.label + ' (' + st.breaths + ' br' + (st.bestHold > 0 ? (', ' + Math.round(st.bestHold) + 's best') : '') + ')';
        }).join(' · ');
        stagesWrap.classList.remove('hidden');
      } else {
        stagesWrap.classList.add('hidden');
      }
    }

    /* [BLE_HR_DISABLED] Victory HR summary temporarily commented out
    var hrWrap = document.getElementById('victory-hr-wrap');
    var hrText = document.getElementById('victory-hr-text');
    if(hrWrap && hrText) {
      if(data.hr && data.hr.samples > 0) {
        var parts = ['Avg ' + data.hr.avgBpm + ' BPM', 'Min ' + data.hr.minBpm + ' BPM'];
        if(data.hr.maxHoldDrop > 0) parts.push('Diving Reflex −' + data.hr.maxHoldDrop + ' BPM');
        if(data.hr.rmssd > 0) parts.push('HRV RMSSD ' + data.hr.rmssd + 'ms');
        if(data.hr.coherence > 0) parts.push('Coherence ' + data.hr.coherence + '%');
        hrText.textContent = parts.join(' · ');
        hrWrap.classList.remove('hidden');
      } else {
        hrWrap.classList.add('hidden');
      }
    }
    */

    overlay._shareData = {
      archetype: archetype,
      sessionBest: sessionBest,
      totalRetention: totalHoldSec,
      streak: data.streak,
      flowScore: data.flowScore,
      newRecord: data.newRecord
    };

    overlay.classList.remove('hidden');
    if(App.ModalFocus) App.ModalFocus.trap(overlay);
  }

  function hideVictoryModal() {
    var overlay = document.getElementById('victory-overlay');
    if(overlay && !overlay.classList.contains('hidden')) {
      overlay.classList.add('hidden');
      if(App.ModalFocus) App.ModalFocus.release(overlay);
    }
  }

  return { init:init, render:render, updateHoldTimer:updateHoldTimer,
           updateBreathingProgress:updateBreathingProgress,
           updateRecoveryCountdown:updateRecoveryCountdown,
           updateStageTransitionCountdown:updateStageTransitionCountdown,
           updatePauseCountdown:updatePauseCountdown,
           updateGetReadyCountdown:updateGetReadyCountdown,
           showRoundSummary:showRoundSummary, updateSummaryCountdown:updateSummaryCountdown,
           refreshIdleTitle:refreshIdleTitle, setStartButton:setStartButton,
           showUrgeMarked:showUrgeMarked, pokeDim:pokeDim,
           enterSleep:enterSleep, exitSleep:exitSleep, peekSleep:peekSleep,
           enterFocus:enterFocus, updateFocusTimer:updateFocusTimer,
           showFocusSigh:showFocusSigh, exitFocus:exitFocus,
           syncGuideStyle:syncGuideStyle, updateGeometricGuide:updateGeometricGuide,
           updateGroundingCue:updateGroundingCue, updateSessionTimeTimer:updateSessionTimeTimer,
           showTimeTimerMilestone:showTimeTimerMilestone, showMicroCheckin:showMicroCheckin,
           setFlowPressing:setFlowPressing, triggerFlowRipple:triggerFlowRipple,
           computeGeoPoint:computeGeoPoint,
           setupGhostTarget:setupGhostTarget, showGhostOvertaken:showGhostOvertaken,
           hideGhostTarget:hideGhostTarget, showHoldMilestone:showHoldMilestone,
           hideHoldMilestone:hideHoldMilestone, updateFlowIndicator:updateFlowIndicator,
           hideFlowIndicator:hideFlowIndicator, updateStreakBadge:updateStreakBadge,
           setBoltPrepPhase:setBoltPrepPhase, updateBoltPrepProgress:updateBoltPrepProgress,
           updateBoltTimer:updateBoltTimer, showBoltModal:showBoltModal, hideBoltModal:hideBoltModal,
           showVictoryModal:showVictoryModal, hideVictoryModal:hideVictoryModal };
})();

/* ======== DISCLAIMER ======== */
function initDisclaimer() {
  var SK      = 'whm_disclaimer_seen';
  var overlay = document.getElementById('disclaimer-overlay');
  var btn     = document.getElementById('dismiss-disclaimer');
  var timerEl = document.getElementById('disclaimer-timer');

  function hasSeen() {
    try { return localStorage.getItem(SK) === '1'; } catch(e) { return false; }
  }
  function markSeen() {
    try { localStorage.setItem(SK, '1'); } catch(e) {}
  }

  if(hasSeen()) { overlay.classList.add('hidden'); return; }

  if(App.ModalFocus) App.ModalFocus.trap(overlay);
  var remaining = 3;
  btn.disabled = true;
  var iv = setInterval(function() {
    remaining--;
    if(timerEl) timerEl.textContent = remaining;
    if(remaining <= 0) {
      clearInterval(iv);
      btn.disabled = false;
      btn.textContent = 'I Understand \u2014 Continue';
      if(btn.focus) { try { btn.focus({ preventScroll: true }); } catch(e) { btn.focus(); } }
    }
  }, 1000);

  btn.addEventListener('click', function() {
    markSeen();
    overlay.classList.add('hidden');
    if(App.ModalFocus) App.ModalFocus.release(overlay);
    if(App.Guide && App.Guide.offerIntro) App.Guide.offerIntro();
  });
}

/* ======== STATS OVERLAY ======== */
var Stats = (function() {
  var overlay, body;
  var SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, cls, text) {
    var d = document.createElement(tag);
    if(cls) d.className = cls;
    if(text !== undefined) d.textContent = text;
    return d;
  }
  function svgEl(tag, attrs) {
    var s = document.createElementNS(SVG_NS, tag);
    for(var k in attrs) s.setAttribute(k, attrs[k]);
    return s;
  }
  function fmtDate(ts) {
    try { return new Date(ts).toLocaleDateString(undefined, {day:'2-digit', month:'2-digit'}); }
    catch(e) { return ''; }
  }

  /* expandable per-session detail row in the history table */
  function toggleDetail(tr, s) {
    var next = tr.nextElementSibling;
    if(next && next.classList.contains('detail-row')) { next.remove(); return; }
    var tbody = tr.parentNode;
    var old = tbody.querySelector('.detail-row');
    if(old) old.remove();

    var dtr = document.createElement('tr');
    dtr.className = 'detail-row';
    var td = document.createElement('td');
    td.colSpan = tr.children.length;

    var when = '';
    try {
      when = new Date(s.ts).toLocaleString(undefined,
        {day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit'});
    } catch(e) {}
    var durTxt = s.durationSec
      ? Math.floor(s.durationSec/60) + ':' + String(s.durationSec%60).padStart(2,'0') + ' min' : '–';
    var lines = [];
    var PRE_LBL = { overwhelmed:'Overwhelmed', stuck:"Can't Start", racing:'Racing Mind', scattered:'Scattered', foggy:'Brain Fog', wired:'Wired' };
    var FEEL_LBL = { 1:'Calm 😌', 2:'Euphoric ✨', 3:'Energized ⚡', 4:'Focused 🎯', 5:'Dizzy 😵', 6:'Steady ⚓', 7:'Clear 🌤️' };
    lines.push(when + '  ·  ' + (s.preset || 'Custom') + '  ·  '
      + (s.rounds || '–') + ' rounds × ' + (s.breaths || '–') + ' breaths'
      + (s.totalBreaths ? (' (' + s.totalBreaths + ' total)') : '') + '  ·  ' + durTxt);
    if(s.preState || s.feeling) {
      var shiftTxt = (s.preState ? (PRE_LBL[s.preState] || s.preState) : 'Session') + ' → ' + (FEEL_LBL[s.feeling] || 'Completed');
      lines.push('Shift: ' + shiftTxt);
    }
    if(s.isRoutine && s.stages && s.stages.length) {
      lines.push('Stages: ' + s.stages.map(function(st) {
        return st.label + ' (' + st.breaths + ' br' + (st.bestHold > 0 ? ', ' + Math.round(st.bestHold) + 's' : '') + ')';
      }).join(' → '));
    }
    if(s.hr && s.hr.samples > 0) {
      lines.push('Heart Rate: Avg ' + s.hr.avgBpm + ' BPM · Min ' + s.hr.minBpm + ' BPM'
        + (s.hr.maxHoldDrop > 0 ? (' · Diving Reflex −' + s.hr.maxHoldDrop + ' BPM') : '')
        + (s.hr.rmssd > 0 ? (' · RMSSD ' + s.hr.rmssd + 'ms') : ''));
    }
    if(s.urges && s.urges.some(function(u) { return u > 0; })) {
      lines.push('First urge: ' + s.urges.map(function(u) {
        return u > 0 ? Math.round(u) + 's' : '–';
      }).join(' · '));
    }
    if(s.sleepSec > 60) {
      var sh = Math.floor(s.sleepSec/3600), sm = Math.floor(s.sleepSec%3600/60);
      lines.push('Slept: ' + (sh ? sh + 'h ' + sm + 'm' : sm + 'm'));
    }
    if(s.focusSec >= 60) {
      var fm = Math.round(s.focusSec / 60);
      lines.push('Focus block: ' + fm + 'm' + (s.focusStepDone ? ' (Step ✓)' : ''));
    }
    lines.forEach(function(l) { td.appendChild(el('div', '', l)); });

    if(s.holds && s.holds.length) {
      td.appendChild(el('div', '', 'Holds per round:'));
      var bars = el('div', 'detail-holds');
      var maxH = Math.max(1, Math.max.apply(null, s.holds));
      s.holds.forEach(function(h) {
        var b = document.createElement('div');
        b.className = 'hbar';
        b.style.height = Math.max(6, Math.round(h / maxH * 32)) + 'px';
        var v = document.createElement('span');
        v.textContent = Math.round(h);
        b.appendChild(v);
        bars.appendChild(b);
      });
      td.appendChild(bars);
    }

    dtr.appendChild(td);
    tbody.insertBefore(dtr, tr.nextSibling);
  }

  function buildChart(series) {
    /* series: [{ts, best, urge}] — best hold & avg first urge per session, oldest → newest */
    var W = 520, H = 130, padL = 34, padR = 16, padT = 14, padB = 18;
    var wrap = el('div'); wrap.id = 'stats-chart-wrap';
    var svg = svgEl('svg', { 'class':'stats-chart', viewBox:'0 0 ' + W + ' ' + H,
                             role:'img', 'aria-label':'Best breath hold and first urge per session' });
    var tip = el('div'); tip.id = 'chart-tooltip';
    var maxV = 0;
    series.forEach(function(s) { maxV = Math.max(maxV, s.best, s.urge || 0); });
    var yMax = Math.max(30, Math.ceil(maxV * 1.1 / 15) * 15);
    function x(i) { return padL + (W - padL - padR) * (series.length === 1 ? 0.5 : i / (series.length - 1)); }
    function y(v) { return H - padB - (H - padT - padB) * (v / yMax); }

    /* recessive grid: 0, mid, max */
    [0, yMax/2, yMax].forEach(function(v) {
      svg.appendChild(svgEl('line', {class:'chart-grid', x1:padL, x2:W-padR, y1:y(v), y2:y(v)}));
      var lbl = svgEl('text', {class:'chart-label', x:padL-5, y:y(v)+3, 'text-anchor':'end'});
      lbl.textContent = Math.round(v) + 's';
      svg.appendChild(lbl);
    });
    /* x labels: first and last date */
    var first = svgEl('text', {class:'chart-label', x:padL, y:H-4});
    first.textContent = fmtDate(series[0].ts);
    svg.appendChild(first);
    if(series.length > 1) {
      var lastL = svgEl('text', {class:'chart-label', x:W-padR, y:H-4, 'text-anchor':'end'});
      lastL.textContent = fmtDate(series[series.length-1].ts);
      svg.appendChild(lastL);
    }
    /* First Urge (CO2 tolerance) secondary line */
    var urgePts = [];
    series.forEach(function(s, i) {
      if(s.urge && s.urge > 0) urgePts.push({ x: x(i), y: y(s.urge), val: s.urge });
    });
    if(urgePts.length >= 2) {
      svg.appendChild(svgEl('polyline', {
        class:'chart-line-urge',
        points: urgePts.map(function(p) { return p.x + ',' + p.y; }).join(' ')
      }));
    }
    urgePts.forEach(function(p) {
      svg.appendChild(svgEl('circle', { class:'chart-dot-urge', cx:p.x, cy:p.y, r:2.5 }));
    });
    /* Best hold line */
    var pts = series.map(function(s, i) { return x(i) + ',' + y(s.best); }).join(' ');
    svg.appendChild(svgEl('polyline', {class:'chart-line', points:pts}));
    /* dots + hover hit targets */
    series.forEach(function(s, i) {
      var isLast = i === series.length - 1;
      svg.appendChild(svgEl('circle', {
        class: isLast ? 'chart-dot-ring' : 'chart-dot',
        cx:x(i), cy:y(s.best), r: isLast ? 4.5 : 3
      }));
      if(isLast) {
        var vl = svgEl('text', {class:'chart-label', x:x(i), y:y(s.best)-9, 'text-anchor':'end'});
        vl.textContent = Math.round(s.best) + 's';
        svg.appendChild(vl);
      }
      var hit = svgEl('circle', {class:'chart-hit', cx:x(i), cy:y(s.best), r:12});
      function show(ev) {
        var r = hit.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
        tip.style.left = (r.left + r.width/2 - wr.left) + 'px';
        tip.style.top  = (r.top - wr.top) + 'px';
        var txt = fmtDate(s.ts) + ' — ' + Math.round(s.best) + 's';
        if(s.urge && s.urge > 0) txt += ' (urge ' + Math.round(s.urge) + 's)';
        tip.textContent = txt;
        tip.style.display = 'block';
      }
      function hide() { tip.style.display = 'none'; }
      hit.addEventListener('mouseenter', show);
      hit.addEventListener('mouseleave', hide);
      hit.addEventListener('touchstart', show, {passive:true});
      hit.addEventListener('touchend', hide);
      svg.appendChild(hit);
    });
    wrap.appendChild(svg);
    if(urgePts.length > 0) {
      var leg = el('div', 'chart-legend');
      var i1 = el('span', 'chart-legend-item');
      i1.innerHTML = '<span class="chart-legend-swatch" style="background:var(--chart-line)"></span>Peak Hold';
      var i2 = el('span', 'chart-legend-item');
      i2.innerHTML = '<span class="chart-legend-swatch" style="background:#F59E0B"></span>First Urge (CO₂)';
      leg.appendChild(i1);
      leg.appendChild(i2);
      wrap.appendChild(leg);
    }
    wrap.appendChild(tip);
    return wrap;
  }

  function buildBoltChart(boltSeries) {
    var W = 520, H = 110, padL = 34, padR = 16, padT = 14, padB = 18;
    var wrap = el('div');
    var svg = svgEl('svg', { 'class':'stats-chart', viewBox:'0 0 ' + W + ' ' + H,
                             role:'img', 'aria-label':'BOLT CO2 tolerance progression' });
    var maxV = 40;
    boltSeries.forEach(function(b) { maxV = Math.max(maxV, b.score || 0); });
    var yMax = Math.max(45, Math.ceil(maxV * 1.15 / 15) * 15);
    function x(i) { return padL + (W - padL - padR) * (boltSeries.length === 1 ? 0.5 : i / (boltSeries.length - 1)); }
    function y(v) { return H - padB - (H - padT - padB) * (v / yMax); }
    [0, 25, 40].forEach(function(v) {
      if(v > yMax) return;
      svg.appendChild(svgEl('line', {class:'chart-grid', x1:padL, x2:W-padR, y1:y(v), y2:y(v)}));
      var lbl = svgEl('text', {class:'chart-label', x:padL-5, y:y(v)+3, 'text-anchor':'end'});
      lbl.textContent = v + 's';
      svg.appendChild(lbl);
    });
    var pts = boltSeries.map(function(b, i) { return x(i) + ',' + y(b.score); }).join(' ');
    svg.appendChild(svgEl('polyline', {class:'chart-line-urge', points:pts, style:'stroke-dasharray:none;stroke-width:2'}));
    boltSeries.forEach(function(b, i) {
      svg.appendChild(svgEl('circle', {class:'chart-dot-urge', cx:x(i), cy:y(b.score), r: i === boltSeries.length - 1 ? 4 : 2.8}));
      if(i === boltSeries.length - 1) {
        var vl = svgEl('text', {class:'chart-label', x:x(i), y:y(b.score)-7, 'text-anchor':'end'});
        vl.textContent = b.score + 's';
        svg.appendChild(vl);
      }
    });
    wrap.appendChild(svg);
    return wrap;
  }

  /* single-series bar chart: average hold per round */
  function buildRoundChart(avgs) {
    var W = 520, H = 110, padL = 34, padR = 16, padT = 16, padB = 18;
    var wrap = el('div');
    var svg = svgEl('svg', { 'class':'stats-chart', viewBox:'0 0 ' + W + ' ' + H,
                             role:'img', 'aria-label':'Average hold per round' });
    var maxV = 0;
    avgs.forEach(function(a) { maxV = Math.max(maxV, a.avg); });
    var yMax = Math.max(30, Math.ceil(maxV * 1.15 / 15) * 15);
    var innerW = W - padL - padR;
    var slot = innerW / avgs.length;
    var barW = Math.min(46, slot * 0.5);
    function y(v) { return H - padB - (H - padT - padB) * (v / yMax); }
    /* baseline */
    svg.appendChild(svgEl('line', {class:'chart-grid', x1:padL, x2:W-padR, y1:y(0), y2:y(0)}));
    avgs.forEach(function(a, i) {
      var cx = padL + slot*i + slot/2;
      var top = y(a.avg);
      svg.appendChild(svgEl('rect', {
        class:'chart-dot', x:cx - barW/2, y:top,
        width:barW, height:Math.max(2, y(0) - top), rx:4
      }));
      var vl = svgEl('text', {class:'chart-label', x:cx, y:top - 5, 'text-anchor':'middle'});
      vl.textContent = Math.round(a.avg) + 's';
      svg.appendChild(vl);
      var xl = svgEl('text', {class:'chart-label', x:cx, y:H - 4, 'text-anchor':'middle'});
      xl.textContent = 'R' + a.round;
      svg.appendChild(xl);
    });
    wrap.appendChild(svg);
    return wrap;
  }

  function buildHeatmap(allSessions) {
    var wrap = el('div', 'heatmap-wrap');
    var W = 532, H = 90, padL = 22, padT = 14, cell = 7.5, gap = 2;
    var step = cell + gap;
    var dayTotals = {};
    var dayCounts = {};
    (allSessions || []).forEach(function(s) {
      if(!s || !s.ts) return;
      var d = new Date(s.ts);
      var key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      dayTotals[key] = (dayTotals[key] || 0) + (s.durationSec || 60);
      dayCounts[key] = (dayCounts[key] || 0) + 1;
    });
    var svg = svgEl('svg', { 'class':'heatmap-svg', viewBox:'0 0 ' + W + ' ' + H, role:'img', 'aria-label':'52-week practice consistency heatmap' });
    var tip = el('div'); tip.id = 'heatmap-tooltip';
    tip.style.cssText = 'position:absolute;pointer-events:none;display:none;background:var(--color-surface-raised);border:1px solid var(--color-border);border-radius:6px;padding:3px 8px;font-size:0.7rem;color:var(--color-text-primary);white-space:nowrap;z-index:10;transform:translate(-50%,-120%);';

    var today = new Date();
    today.setHours(12, 0, 0, 0);
    var todayDow = today.getDay(); /* 0=Sun */
    var endSunday = new Date(today.getTime());
    endSunday.setDate(today.getDate() - todayDow);
    var startDate = new Date(endSunday.getTime());
    startDate.setDate(endSunday.getDate() - 51 * 7);

    var MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    var lastMonth = -1;
    ['M','W','F'].forEach(function(lblTxt, idx) {
      var rowIdx = idx * 2 + 1;
      var dl = svgEl('text', { class:'chart-label', x:padL - 4, y:padT + rowIdx * step + 6.5, 'text-anchor':'end', style:'font-size:8px;' });
      dl.textContent = lblTxt;
      svg.appendChild(dl);
    });

    for(var w = 0; w < 52; w++) {
      var colDate = new Date(startDate.getTime());
      colDate.setDate(startDate.getDate() + w * 7);
      if(colDate.getMonth() !== lastMonth) {
        lastMonth = colDate.getMonth();
        var ml = svgEl('text', { class:'chart-label', x:padL + w * step, y:10, style:'font-size:8px;' });
        ml.textContent = MONTHS[lastMonth];
        svg.appendChild(ml);
      }
      for(var dIdx = 0; dIdx < 7; dIdx++) {
        var cur = new Date(colDate.getTime());
        cur.setDate(colDate.getDate() + dIdx);
        if(cur > today) continue;
        var key = cur.getFullYear() + '-' + String(cur.getMonth() + 1).padStart(2, '0') + '-' + String(cur.getDate()).padStart(2, '0');
        var sec = dayTotals[key] || 0;
        var cnt = dayCounts[key] || 0;
        var mins = Math.round(sec / 60);
        var lvl = sec === 0 ? 0 : (mins < 5 ? 1 : (mins < 15 ? 2 : (mins < 30 ? 3 : 4)));
        var rect = svgEl('rect', {
          class: 'hm-cell hm-lvl-' + lvl,
          x: padL + w * step, y: padT + dIdx * step,
          width: cell, height: cell
        });
        (function(k, c, m, rEl) {
          function showTip() {
            var rr = rEl.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
            tip.style.left = (rr.left + rr.width/2 - wr.left) + 'px';
            tip.style.top = (rr.top - wr.top) + 'px';
            tip.textContent = k + ': ' + c + (c === 1 ? ' session' : ' sessions') + (m > 0 ? (' · ' + m + 'm') : '');
            tip.style.display = 'block';
          }
          function hideTip() { tip.style.display = 'none'; }
          rEl.addEventListener('mouseenter', showTip);
          rEl.addEventListener('mouseleave', hideTip);
          rEl.addEventListener('touchstart', showTip, { passive: true });
          rEl.addEventListener('touchend', hideTip);
        })(key, cnt, mins, rect);
        svg.appendChild(rect);
      }
    }
    wrap.appendChild(svg);
    var leg = el('div', 'heatmap-legend');
    leg.innerHTML = '<span>Less</span>' +
      '<span class="hm-swatch hm-lvl-0"></span>' +
      '<span class="hm-swatch hm-lvl-1"></span>' +
      '<span class="hm-swatch hm-lvl-2"></span>' +
      '<span class="hm-swatch hm-lvl-3"></span>' +
      '<span class="hm-swatch hm-lvl-4"></span>' +
      '<span>More</span>';
    wrap.appendChild(leg);
    wrap.appendChild(tip);
    return wrap;
  }

  function buildStateInsights(allSessions) {
    var PRE_LBL = { overwhelmed:'Overwhelmed', stuck:"Can't Start", racing:'Racing Mind', scattered:'Scattered', foggy:'Brain Fog', wired:'Wired' };
    var FEEL_LBL = { 1:'Calm 😌', 2:'Euphoric ✨', 3:'Energized ⚡', 4:'Focused 🎯', 6:'Steady ⚓', 7:'Clear 🌤️' };
    var rated = (allSessions || []).filter(function(s) { return s && s.feeling && FEEL_LBL[s.feeling]; });
    var withPre = rated.filter(function(s) { return !!s.preState; });
    if(!withPre.length && rated.length < 3) return null;

    var counts = {};
    var source = withPre.length ? withPre : rated;
    source.forEach(function(s) {
      var key = (s.preState || 'any') + '|' + (s.preset || 'Custom') + '|' + s.feeling;
      if(!counts[key]) counts[key] = { pre: s.preState, preset: s.preset || 'Custom', feel: s.feeling, n: 0 };
      counts[key].n++;
    });
    var top = Object.keys(counts).map(function(k) { return counts[k]; }).sort(function(a, b) {
      return b.n - a.n;
    }).slice(0, 3);
    if(!top.length) return null;

    var card = el('div', 'stats-insights-card');
    card.appendChild(el('div', 'stats-chart-title', 'What Shifts You Fastest'));
    top.forEach(function(item) {
      var row = el('div', 'insight-row');
      var shift = (item.pre ? (PRE_LBL[item.pre] || item.pre) + ' → ' : 'Result: ') + FEEL_LBL[item.feel];
      row.appendChild(el('span', 'insight-shift', shift));
      row.appendChild(el('span', 'insight-meta', item.preset + ' (' + item.n + '×)'));
      card.appendChild(row);
    });
    return card;
  }

  var historyFilter = 'all';
  var historyLimit = 15;
  var achieveBranchFilter = 'all';
  var activeStatsTab = 'overview';
  var statsTabIds = ['overview', 'holds', 'journey'];
  var statsPanelRefs = {};
  var statsTabRefs = {};

  function selectStatsTab(tabName) {
    activeStatsTab = statsTabIds.indexOf(tabName) >= 0 ? tabName : 'overview';
    statsTabIds.forEach(function(id) {
      var tBtn = statsTabRefs[id] || document.getElementById('stats-tab-' + id);
      var pEl = statsPanelRefs[id] || document.getElementById('stats-panel-' + id);
      var active = (id === activeStatsTab);
      if(tBtn) {
        tBtn.classList.toggle('active', active);
        tBtn.setAttribute('aria-selected', active ? 'true' : 'false');
        tBtn.setAttribute('tabindex', active ? '0' : '-1');
      }
      if(pEl) {
        pEl.classList.toggle('hidden', !active);
        if(active) pEl.removeAttribute('hidden');
        else pEl.setAttribute('hidden', '');
      }
    });
  }

  function build() {
    body.innerHTML = '';
    statsPanelRefs = {};
    statsTabRefs = {};

    /* 3-Tab Navigation Bar inside Stats */
    var statsTabsBar = el('nav', 'stats-tabs-bar');
    statsTabsBar.setAttribute('role', 'tablist');
    statsTabsBar.setAttribute('aria-label', 'Progress views');
    [
      ['overview', 'Overview'],
      ['holds', 'Holds & History'],
      ['journey', 'Journey & Badges']
    ].forEach(function(pair, idx) {
      var tBtn = document.createElement('button');
      tBtn.type = 'button';
      tBtn.id = 'stats-tab-' + pair[0];
      tBtn.className = 'stats-tab-btn';
      tBtn.classList.toggle('active', activeStatsTab === pair[0]);
      tBtn.setAttribute('role', 'tab');
      tBtn.setAttribute('aria-selected', activeStatsTab === pair[0] ? 'true' : 'false');
      tBtn.setAttribute('tabindex', activeStatsTab === pair[0] ? '0' : '-1');
      tBtn.textContent = pair[1];
      tBtn.addEventListener('click', function() { selectStatsTab(pair[0]); });
      tBtn.addEventListener('keydown', function(ev) {
        var nextIdx = -1;
        if(ev.key === 'ArrowRight') nextIdx = (idx + 1) % statsTabIds.length;
        else if(ev.key === 'ArrowLeft') nextIdx = (idx - 1 + statsTabIds.length) % statsTabIds.length;
        else return;
        ev.preventDefault();
        selectStatsTab(statsTabIds[nextIdx]);
        var nb = statsTabRefs[statsTabIds[nextIdx]] || document.getElementById('stats-tab-' + statsTabIds[nextIdx]);
        if(nb && nb.focus) nb.focus();
      });
      statsTabRefs[pair[0]] = tBtn;
      statsTabsBar.appendChild(tBtn);
    });
    body.appendChild(statsTabsBar);

    var overviewPanel = el('section', 'stats-panel');
    overviewPanel.id = 'stats-panel-overview';
    overviewPanel.setAttribute('role', 'tabpanel');
    overviewPanel.setAttribute('aria-labelledby', 'stats-tab-overview');
    overviewPanel.classList.toggle('hidden', activeStatsTab !== 'overview');
    if(activeStatsTab !== 'overview') overviewPanel.setAttribute('hidden', '');

    var holdsPanel = el('section', 'stats-panel');
    holdsPanel.id = 'stats-panel-holds';
    holdsPanel.setAttribute('role', 'tabpanel');
    holdsPanel.setAttribute('aria-labelledby', 'stats-tab-holds');
    holdsPanel.classList.toggle('hidden', activeStatsTab !== 'holds');
    if(activeStatsTab !== 'holds') holdsPanel.setAttribute('hidden', '');

    var journeyPanel = el('section', 'stats-panel');
    journeyPanel.id = 'stats-panel-journey';
    journeyPanel.setAttribute('role', 'tabpanel');
    journeyPanel.setAttribute('aria-labelledby', 'stats-tab-journey');
    journeyPanel.classList.toggle('hidden', activeStatsTab !== 'journey');
    if(activeStatsTab !== 'journey') journeyPanel.setAttribute('hidden', '');

    statsPanelRefs.overview = overviewPanel;
    statsPanelRefs.holds = holdsPanel;
    statsPanelRefs.journey = journeyPanel;

    body.appendChild(overviewPanel);
    body.appendChild(holdsPanel);
    body.appendChild(journeyPanel);

    /* BOLT Score (CO2 Tolerance Baseline) Card -> Holds Panel */
    var boltLatest = (App.Bolt && App.Bolt.getLatest) ? App.Bolt.getLatest() : 0;
    var boltBest   = (App.Bolt && App.Bolt.getBest) ? App.Bolt.getBest() : 0;
    var boltHist   = (App.Bolt && App.Bolt.getHistory) ? App.Bolt.getHistory() : [];
    var boltBanner = el('div', 'bolt-stats-banner');
    var boltInfo   = el('div', 'bolt-stats-info');
    boltInfo.appendChild(el('div', 'bolt-stats-title', '🫁 BOLT Score (CO₂ Baseline)'));
    if(boltLatest > 0) {
      var tierObj = App.Bolt.getTier(boltLatest);
      boltInfo.appendChild(el('div', 'bolt-stats-sub',
        'Latest: ' + boltLatest + 's · Best: ' + boltBest + 's · ' + tierObj.tier));
    } else {
      boltInfo.appendChild(el('div', 'bolt-stats-sub',
        'Measure resting breath-hold to first urge to calibrate Adaptive Holds'));
    }
    var boltBtn = document.createElement('button');
    boltBtn.type = 'button';
    boltBtn.id = 'btn-start-bolt-stats';
    boltBtn.className = 'bolt-trigger-btn';
    boltBtn.style.width = 'auto';
    boltBtn.textContent = boltLatest > 0 ? 'Retest BOLT' : 'Measure BOLT';
    boltBtn.addEventListener('click', function() {
      if(App.Session && App.Session.isActive()) return;
      close();
      App.Session.startBolt();
    });
    boltBanner.appendChild(boltInfo);
    boltBanner.appendChild(boltBtn);
    holdsPanel.appendChild(boltBanner);

    if(boltHist.length >= 2) {
      holdsPanel.appendChild(el('div', 'stats-chart-title', 'BOLT Score Progression (CO₂ Tolerance)'));
      holdsPanel.appendChild(buildBoltChart(boltHist.slice(-20)));
    }

    var st = App.History.stats();
    if(!st.sessions) {
      overviewPanel.appendChild(el('div', 'stats-empty',
        'No sessions yet. Complete a session to see your progress here.'));
    } else {
      var tiles = el('div', 'stats-summary');
      function tile(val, label) {
        var t = el('div', 'stat-tile');
        t.appendChild(el('div', 'stat-value', val));
        t.appendChild(el('div', 'stat-label', label));
        return t;
      }
      tiles.appendChild(tile(String(st.sessions), 'Sessions'));
      tiles.appendChild(tile(st.best ? Math.round(st.best) + 's' : '–', 'Best hold'));
      tiles.appendChild(tile(st.avgBest ? Math.round(st.avgBest) + 's' : '–', 'Avg best hold'));
      overviewPanel.appendChild(tiles);

      /* streak / momentum / practice totals */
      var momInfo = App.History.getMomentumInfo ? App.History.getMomentumInfo() : { classicStreak: 0, graceStreak: 0, graceUsed: false, weeklyDays: 0, weeklyGoal: 4 };
      var streak = App.History.getStreak();
      var totalSec = st.all.reduce(function(a, s) { return a + (s.durationSec || 0); }, 0);
      var totalTxt = totalSec >= 3600
        ? Math.floor(totalSec/3600) + 'h ' + Math.round(totalSec%3600/60) + 'm'
        : Math.round(totalSec/60) + 'm';
      var weekAgo = Date.now() - 7*864e5;
      var thisWeek = st.all.filter(function(s) { return s.ts >= weekAgo; }).length;
      var tiles2 = el('div', 'stats-summary');
      tiles2.appendChild(tile(streak + (streak === 1 ? ' day' : ' days') + (momInfo.graceUsed ? ' 🛡️' : ''), 'Momentum'));
      tiles2.appendChild(tile(totalTxt, 'Total practice'));
      tiles2.appendChild(tile(momInfo.weeklyDays + '/' + momInfo.weeklyGoal + ' d', 'Weekly rhythm (' + thisWeek + '×)'));
      overviewPanel.appendChild(tiles2);

      var rBar = el('div', 'weekly-rhythm-bar');
      var rPct = Math.min(100, Math.round((momInfo.weeklyDays / Math.max(1, momInfo.weeklyGoal)) * 100));
      var rFill = el('div', 'weekly-rhythm-fill');
      rFill.style.width = rPct + '%';
      rBar.appendChild(rFill);
      overviewPanel.appendChild(rBar);

      var focusSecTotal = st.all.reduce(function(a, s) { return a + (s.focusSec || 0); }, 0);
      var sleepSec = st.all.reduce(function(a, s) { return a + (s.sleepSec || 0); }, 0);
      if(sleepSec > 0 || focusSecTotal > 0) {
        var tiles3 = el('div', 'stats-summary');
        if(focusSecTotal > 0) {
          var fTxt = focusSecTotal >= 3600
            ? Math.floor(focusSecTotal/3600) + 'h ' + Math.round(focusSecTotal%3600/60) + 'm'
            : Math.round(focusSecTotal/60) + 'm';
          var fCount = st.all.filter(function(s) { return (s.focusSec || 0) >= 60; }).length;
          tiles3.appendChild(tile(fTxt, 'Focus time'));
          tiles3.appendChild(tile(String(fCount), 'Focus blocks'));
        }
        if(sleepSec > 0) {
          var sleepTxt = sleepSec >= 3600
            ? Math.floor(sleepSec/3600) + 'h ' + Math.round(sleepSec%3600/60) + 'm'
            : Math.round(sleepSec/60) + 'm';
          var sleepCount = st.all.filter(function(s) { return (s.sleepSec || 0) > 0; }).length;
          tiles3.appendChild(tile(sleepTxt, 'Slept'));
          tiles3.appendChild(tile(String(sleepCount), 'Sleep sessions'));
        }
        overviewPanel.appendChild(tiles3);
      }

      var insightsCard = buildStateInsights(st.all);
      if(insightsCard) overviewPanel.appendChild(insightsCard);

      /* 52-Week Consistency Heatmap (F3) */
      overviewPanel.appendChild(el('div', 'stats-chart-title', '52-Week Practice Consistency'));
      overviewPanel.appendChild(buildHeatmap(st.all));

      var series = st.all
        .filter(function(s) { return App.History.bestHold(s) > 0; })
        .slice(-30)
        .map(function(s) {
          var validU = (s.urges || []).filter(function(u) { return typeof u === 'number' && u > 0; });
          var avgU = validU.length ? (validU.reduce(function(a,b){return a+b;}, 0) / validU.length) : 0;
          return { ts: s.ts, best: App.History.bestHold(s), urge: avgU };
        });
      if(series.length >= 2) {
        holdsPanel.appendChild(el('div', 'stats-chart-title', 'Best hold & CO₂ urge threshold per session'));
        holdsPanel.appendChild(buildChart(series));
      }

      /* average hold per round (last 10 sessions) — do later rounds improve? */
      var roundAgg = [];
      st.all.slice(-10).forEach(function(s) {
        (s.holds || []).forEach(function(h, i) {
          if(h > 0) {
            roundAgg[i] = roundAgg[i] || { sum:0, n:0 };
            roundAgg[i].sum += h; roundAgg[i].n++;
          }
        });
      });
      var roundAvgs = roundAgg.map(function(a, i) {
        return a ? { round: i+1, avg: a.sum/a.n } : null;
      }).filter(Boolean);
      if(roundAvgs.length >= 2) {
        holdsPanel.appendChild(el('div', 'stats-chart-title', 'Average hold by round (last 10 sessions)'));
        holdsPanel.appendChild(buildRoundChart(roundAvgs));
      }

      /* Filter & Responsive History Table (E4) */
      var histCtrl = el('div', 'stats-history-controls');
      histCtrl.appendChild(el('div', 'stats-chart-title', 'Session History'));
      var filterSel = document.createElement('select');
      filterSel.id = 'stats-filter';
      filterSel.setAttribute('aria-label', 'Filter sessions by protocol type');
      [['all','All Sessions'],['retention','Retention Holds'],['cadence','Cadence / Breath'],['routine','Routines']].forEach(function(opt) {
        var o = document.createElement('option');
        o.value = opt[0]; o.textContent = opt[1];
        filterSel.appendChild(o);
      });
      filterSel.value = historyFilter;
      filterSel.addEventListener('change', function() {
        historyFilter = filterSel.value;
        historyLimit = 15;
        build();
      });
      histCtrl.appendChild(filterSel);
      holdsPanel.appendChild(histCtrl);

      var filtered = st.all.slice().reverse().filter(function(s) {
        var hasHolds = App.History.bestHold(s) > 0;
        if(historyFilter === 'retention') return hasHolds;
        if(historyFilter === 'cadence') return !hasHolds && !s.isRoutine;
        if(historyFilter === 'routine') return !!s.isRoutine;
        return true;
      });

      var listWrap = el('div', 'stats-list');
      var tblWrap = el('div', 'table-wrapper');
      tblWrap.setAttribute('tabindex', '0');
      tblWrap.setAttribute('role', 'region');
      tblWrap.setAttribute('aria-label', 'Session history');
      var table = document.createElement('table');
      var thead = document.createElement('thead');
      var hr = document.createElement('tr');
      ['Date','Preset','Rnds','Feel','Peak / Dur',''].forEach(function(h) {
        var th = document.createElement('th'); th.textContent = h; hr.appendChild(th);
      });
      thead.appendChild(hr); table.appendChild(thead);
      var FEELS = {1:'😌', 2:'✨', 3:'⚡', 4:'🎯', 5:'😵', 6:'⚓', 7:'🌤️'};
      var tbody = document.createElement('tbody');
      filtered.slice(0, historyLimit).forEach(function(s) {
        var tr = document.createElement('tr');
        tr.className = 'session-row';
        var best = App.History.bestHold(s);
        var metricTxt = best > 0
          ? (Math.round(best) + 's')
          : (s.durationSec ? (Math.floor(s.durationSec/60) + ':' + String(s.durationSec%60).padStart(2,'0')) : ((s.totalBreaths || s.breaths || '–') + ' br'));
        [fmtDate(s.ts), s.preset || 'Custom', String(s.rounds || '–'),
         FEELS[s.feeling] || '–', metricTxt].forEach(function(c) {
          var td = document.createElement('td'); td.textContent = c; tr.appendChild(td);
        });
        var delTd = document.createElement('td');
        var delBtn = document.createElement('button');
        delBtn.type = 'button'; delBtn.className = 'btn-del-session';
        delBtn.textContent = '🗑'; delBtn.title = 'Delete session';
        delBtn.setAttribute('aria-label', 'Delete session from ' + fmtDate(s.ts));
        delBtn.addEventListener('click', function(ev) {
          ev.stopPropagation();
          App.ConfirmDialog.open({
            title: 'Delete Session',
            message: 'Delete "' + (s.preset || 'Custom') + '" session from ' + fmtDate(s.ts) + '?',
            okLabel: 'Delete',
            onResult: function(res) {
              if(res === 'confirm') {
                App.History.deleteSession(s.ts);
                build();
                App.UI.updateStreakBadge();
              }
            }
          });
        });
        delTd.appendChild(delBtn);
        tr.appendChild(delTd);
        tr.addEventListener('click', function() { toggleDetail(tr, s); });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      tblWrap.appendChild(table);
      listWrap.appendChild(tblWrap);
      if(filtered.length > historyLimit) {
        var moreBtn = document.createElement('button');
        moreBtn.type = 'button'; moreBtn.className = 'stats-more-btn';
        moreBtn.textContent = 'Show more (' + (filtered.length - historyLimit) + ' remaining)';
        moreBtn.addEventListener('click', function() {
          historyLimit += 15;
          build();
        });
        listWrap.appendChild(moreBtn);
      }
      holdsPanel.appendChild(listWrap);
    }

    /* 7-Day Guided Intro Journey Tracker -> Journey Panel */
    var jDone = (App.Presets && App.Presets.getJourneyDone) ? App.Presets.getJourneyDone() : {};
    var jDoneCount = Object.keys(jDone).filter(function(k) { return jDone[k]; }).length;
    var activeJDay = (App.Presets && App.Presets.getActiveJourneyDay) ? App.Presets.getActiveJourneyDay() : 0;
    journeyPanel.appendChild(el('div', 'stats-chart-title', '7-Day Intro Journey (' + jDoneCount + ' / 7 Completed — Tap to Load)'));
    var jTrack = el('div', 'journey-tracker');
    for(var jd = 1; jd <= 7; jd++) {
      (function(dayNum) {
        var isDone = !!jDone[dayNum];
        var isCur = activeJDay === dayNum;
        var step = el('div', 'journey-step' + (isDone ? ' done' : '') + (isCur ? ' active' : ''));
        step.setAttribute('role', 'button');
        step.setAttribute('tabindex', '0');
        step.setAttribute('title', 'Load Day ' + dayNum + ' preset');
        step.appendChild(el('div', 'journey-step-day', 'D' + dayNum));
        step.appendChild(el('div', 'journey-step-icon', isDone ? '✓' : '○'));
        step.addEventListener('click', function() {
          if(App.Session && App.Session.isActive()) return;
          if(App.Presets && App.Presets.apply) {
            App.Presets.apply('journey_d' + dayNum);
            App.Presets.updateSelect();
            close();
          }
        });
        jTrack.appendChild(step);
      })(jd);
    }
    journeyPanel.appendChild(jTrack);

    /* Achievements / Skill Trees -> Journey Panel */
    var treeData = App.Achievements.getTrees ? App.Achievements.getTrees() : null;
    if(treeData) {
      journeyPanel.appendChild(el('div', 'stats-chart-title', 'Achievement Trees (' + treeData.totalUnlocked + ' / ' + treeData.totalBadges + ')'));

      if(treeData.root) {
        var rootWrap = el('div', 'achieve-root-wrap');
        var rootCard = el('div', 'achieve-root-card ' + (treeData.root.unlocked ? 'unlocked' : 'locked'));
        rootCard.appendChild(el('div', 'achieve-node-icon', treeData.root.icon));
        var rootInfo = el('div', 'achieve-root-info');
        var rootHead = el('div', 'achieve-node-head');
        rootHead.appendChild(el('span', 'achieve-node-name', treeData.root.title));
        if(treeData.root.unlocked) rootHead.appendChild(el('span', 'achieve-node-badge done', 'Root Unlocked'));
        else rootHead.appendChild(el('span', 'achieve-node-badge next', 'Start Here'));
        rootInfo.appendChild(rootHead);
        rootInfo.appendChild(el('div', 'achieve-node-desc', treeData.root.desc));
        rootCard.appendChild(rootInfo);
        rootWrap.appendChild(rootCard);
        journeyPanel.appendChild(rootWrap);
      }

      var filterBar = el('div', 'achieve-branch-filters');
      var filterItems = [{ id: 'all', label: 'All Paths' }].concat(treeData.branches.map(function(br) {
        return { id: br.id, label: br.icon + ' ' + br.name.split(' ')[0] };
      }));
      filterItems.forEach(function(fi) {
        var fBtn = document.createElement('button');
        fBtn.type = 'button';
        fBtn.className = 'achieve-filter-btn' + (achieveBranchFilter === fi.id ? ' active' : '');
        fBtn.textContent = fi.label;
        fBtn.addEventListener('click', function() {
          achieveBranchFilter = fi.id;
          build();
        });
        filterBar.appendChild(fBtn);
      });
      journeyPanel.appendChild(filterBar);

      var treesWrap = el('div', 'achieve-trees-wrap');
      treeData.branches.forEach(function(br) {
        if(achieveBranchFilter !== 'all' && achieveBranchFilter !== br.id) return;
        var brCard = el('div', 'achieve-tree-branch');
        brCard.setAttribute('data-branch', br.id);
        var bHead = el('div', 'achieve-branch-head');
        var bTitleWrap = el('div', 'achieve-branch-title-wrap');
        bTitleWrap.appendChild(el('div', 'achieve-branch-title', br.icon + ' ' + br.name));
        bTitleWrap.appendChild(el('div', 'achieve-branch-sub', br.subtitle));
        bHead.appendChild(bTitleWrap);
        bHead.appendChild(el('span', 'achieve-branch-count', br.unlockedCount + ' / ' + br.totalCount));
        brCard.appendChild(bHead);

        var bBar = el('div', 'achieve-branch-bar');
        var bFill = el('div', 'achieve-branch-fill');
        bFill.style.width = Math.round((br.unlockedCount / Math.max(1, br.totalCount)) * 100) + '%';
        bBar.appendChild(bFill);
        brCard.appendChild(bBar);

        var nodesWrap = el('div', 'achieve-tree-nodes');
        br.nodes.forEach(function(n) {
          var cls = 'achieve-tree-node ' + (n.unlocked ? 'unlocked' : (n.available ? 'available' : 'locked')) + (n.side ? ' is-side' : '');
          var nodeEl = el('div', cls);
          nodeEl.appendChild(el('div', 'achieve-node-icon', n.icon));
          var nBody = el('div', 'achieve-node-body');
          var nHead = el('div', 'achieve-node-head');
          nHead.appendChild(el('span', 'achieve-node-name', n.title));
          if(n.unlocked) nHead.appendChild(el('span', 'achieve-node-badge done', 'Unlocked'));
          else if(n.available) nHead.appendChild(el('span', 'achieve-node-badge next', 'Next Up'));
          nBody.appendChild(nHead);
          nBody.appendChild(el('div', 'achieve-node-desc', n.desc));
          if(!n.unlocked && n.progressText) {
            var pWrap = el('div', 'achieve-node-prog-wrap');
            var pBar = el('div', 'achieve-node-prog-bar');
            var pFill = el('div', 'achieve-node-prog-fill');
            pFill.style.width = n.progressPct + '%';
            pBar.appendChild(pFill);
            pWrap.appendChild(pBar);
            pWrap.appendChild(el('span', 'achieve-node-prog-txt', n.progressText));
            nBody.appendChild(pWrap);
          }
          nodeEl.appendChild(nBody);
          nodesWrap.appendChild(nodeEl);
        });
        brCard.appendChild(nodesWrap);
        treesWrap.appendChild(brCard);
      });
      journeyPanel.appendChild(treesWrap);
    }

    /* Backup & Data Actions -> Overview Panel */
    overviewPanel.appendChild(el('div', 'stats-chart-title', 'Data Backup & Portability'));
    var dataActions = el('div', 'stats-data-actions');
    var btnExport = document.createElement('button');
    btnExport.className = 'btn btn-secondary';
    btnExport.textContent = 'Export Backup (.json)';
    btnExport.addEventListener('click', function() {
      App.History.exportData();
    });
    var btnImport = document.createElement('button');
    btnImport.className = 'btn btn-secondary';
    btnImport.textContent = 'Import Backup';
    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', function(ev) {
      var file = ev.target.files && ev.target.files[0];
      if(!file) return;
      var reader = new FileReader();
      reader.onload = function(e2) {
        var rawJson = e2.target.result;
        function applyImport(mode) {
          var res = App.History.importData(rawJson, mode);
          if(res.success) {
            build();
            App.UI.updateStreakBadge();
            var toast = document.getElementById('copy-toast');
            if(toast) {
              toast.textContent = 'Backup restored (' + res.count + ' sessions)!';
              toast.classList.remove('hidden');
              setTimeout(function() { toast.classList.add('hidden'); toast.textContent = 'Copied summary to clipboard!'; }, 2400);
            }
          } else if(typeof alert === 'function') {
            alert('Import failed: ' + res.error);
          }
        }
        if(App.History.stats().sessions > 0 && App.ConfirmDialog) {
          App.ConfirmDialog.open({
            title: 'Import Backup',
            message: 'You already have saved sessions. Merge new entries with existing data, or replace all data?',
            buttons: [
              { label: 'Cancel', value: 'cancel', cls: 'btn btn-secondary', autofocus: true },
              { label: 'Replace All', value: 'replace', cls: 'btn btn-secondary' },
              { label: 'Merge (Keep Both)', value: 'merge', cls: 'btn btn-primary' }
            ],
            onResult: function(mode) {
              if(mode === 'merge' || mode === 'replace') applyImport(mode);
            }
          });
        } else {
          applyImport('replace');
        }
      };
      reader.readAsText(file);
    });
    btnImport.addEventListener('click', function() {
      fileInput.click();
    });
    dataActions.appendChild(btnExport);
    dataActions.appendChild(btnImport);
    dataActions.appendChild(fileInput);
    if(st.sessions > 0) {
      var btnClear = document.createElement('button');
      btnClear.type = 'button';
      btnClear.className = 'btn btn-reset';
      btnClear.textContent = 'Clear History';
      btnClear.addEventListener('click', function() {
        App.ConfirmDialog.open({
          title: 'Clear All History',
          message: 'Permanently delete all ' + st.sessions + ' recorded sessions?',
          okLabel: 'Clear All',
          onResult: function(res) {
            if(res === 'confirm') {
              App.History.clearAll();
              build();
              App.UI.updateStreakBadge();
            }
          }
        });
      });
      dataActions.appendChild(btnClear);
    }
    overviewPanel.appendChild(dataActions);
  }

  function open(tabName) {
    if(tabName) activeStatsTab = statsTabIds.indexOf(tabName) >= 0 ? tabName : 'overview';
    build();
    overlay.classList.remove('hidden');
    if(App.ModalFocus) App.ModalFocus.trap(overlay);
  }
  function close() { if(!overlay.classList.contains('hidden')) { overlay.classList.add('hidden'); if(App.ModalFocus) App.ModalFocus.release(overlay); } }
  function isOpen() { return !overlay.classList.contains('hidden'); }

  function init() {
    overlay = document.getElementById('stats-overlay');
    body    = document.getElementById('stats-body');
    document.getElementById('stats-toggle').addEventListener('click', function() {
      isOpen() ? close() : open();
    });
    document.getElementById('stats-close').addEventListener('click', close);
    overlay.addEventListener('click', function(ev) {
      if(ev.target === overlay) close();
    });
  }
  return { init:init, open:open, close:close, isOpen:isOpen, selectTab:selectStatsTab, getActiveTab:function(){ return activeStatsTab; } };
})();

/* ======== App.SettingsDrawer ======== */
App.SettingsDrawer = (function() {
  var drawer, backdrop, closeBtn, doneBtn, badge, summaryPill;
  var tabBar, tabScrollPrev, tabScrollNext;
  var tabBtns = [], tabPanels = [];
  var activeTab = 'session';
  var TAB_ALIASES = {
    pattern: 'session', holds: 'session',
    routine: 'routines',
    audio: 'sound', ambience: 'sound',
    visuals: 'experience'
  };
  var TAB_IDS = ['session', 'routines', 'sound', 'experience'];

  function syncDisclosures() {
    if(!App.Config) return;
    var rCount = App.Config.get('rounds') || 1;
    var t1 = App.Config.getHoldTarget ? App.Config.getHoldTarget(1) : (App.Config.get('holdStartTime') || 0);
    var holdMode = App.Config.get('holdMode');
    var hasHolds = holdMode === 'adaptive' || (App.Config.get('holdStartTime') || 0) > 0 || (App.Config.get('holdIncrement') || 0) > 0;
    var lens = (App.Lens && App.Lens.get) ? App.Lens.get() : 'all';

    var secHolds = document.getElementById('sec-holds');
    var badgeHolds = document.getElementById('badge-holds-state');
    if(badgeHolds) {
      badgeHolds.textContent = holdMode === 'adaptive' ? 'Adaptive' : (hasHolds ? (t1 + 's') : 'Off');
    }
    if(secHolds) secHolds.open = !!(hasHolds || lens === 'athletic');

    var bStyle = App.Config.get('breathStyle') || 'standard';
    var bStep = App.Config.get('breathStep') || 0;
    var ramp = App.Config.get('ramp') || 'off';
    var flow = App.Config.get('flowMode') || 'off';
    var advActive = (bStyle !== 'standard' || bStep !== 0 || ramp !== 'off' || flow === 'on');
    var secAdv = document.getElementById('sec-advanced-pattern');
    var badgeAdv = document.getElementById('badge-adv-pattern');
    if(badgeAdv) {
      var advParts = [];
      if(bStyle !== 'standard') advParts.push(bStyle === 'doubleInhale' ? 'Double In' : (bStyle === 'alternateNostril' ? 'Nostril' : bStyle));
      if(bStep !== 0) advParts.push((bStep > 0 ? '+' : '') + bStep + '/rnd');
      if(ramp !== 'off') advParts.push(ramp);
      if(flow === 'on') advParts.push('Flow');
      badgeAdv.textContent = advParts.length ? advParts.join(' · ') : 'Standard';
    }
    if(secAdv) secAdv.open = advActive;

    var amb2 = App.Config.get('ambience2') || 'off';
    var bi = App.Config.get('bilateralAudio') || 'off';
    var fp = App.Config.get('focusPulse') || 'off';
    var mixActive = (amb2 !== 'off' || bi !== 'off' || fp !== 'off');
    var secMix = document.getElementById('sec-sound-mix');
    var badgeMix = document.getElementById('badge-sound-mix');
    if(badgeMix) {
      var mixParts = [];
      if(amb2 !== 'off') mixParts.push(amb2);
      if(bi !== 'off') mixParts.push('Bilateral');
      if(fp !== 'off') mixParts.push(fp === 'alpha' ? '10Hz' : '16Hz');
      badgeMix.textContent = mixParts.length ? mixParts.join(' · ') : 'Off';
    }
    if(secMix) secMix.open = mixActive;

    var slp = App.Config.get('sleepMode') === 'on';
    var noled = App.Config.get('nightOled') === 'on';
    var fs = App.Config.get('fullscreen') === 'on';
    var secSleep = document.getElementById('sec-sleep-habits');
    var badgeSleep = document.getElementById('badge-sleep-habits');
    if(badgeSleep) {
      var lensLbl = (App.Lens && App.Lens.getDef) ? App.Lens.getDef(lens).label : 'All-in-One';
      badgeSleep.textContent = lensLbl + (slp ? ' · Sleep' : '');
    }
    if(secSleep) secSleep.open = !!(slp || noled || fs);

    var cardMat = document.getElementById('card-material');
    if(cardMat) {
      var dimMat = (App.Config.get('lowStim') === 'on') || ((App.Config.get('guideStyle') || 'orb') !== 'orb');
      cardMat.classList.toggle('dimmed-card', dimMat);
    }
  }

  function updateTabScrollState() {
    if(!tabBar) return;
    var maxScroll = Math.max(0, (tabBar.scrollWidth || 0) - (tabBar.clientWidth || 0));
    var canScroll = maxScroll > 2;
    var cur = tabBar.scrollLeft || 0;
    var atStart = cur <= 1;
    var atEnd = cur >= maxScroll - 1;
    if(tabScrollPrev) {
      tabScrollPrev.hidden = !canScroll;
      tabScrollPrev.disabled = !canScroll || atStart;
    }
    if(tabScrollNext) {
      tabScrollNext.hidden = !canScroll;
      tabScrollNext.disabled = !canScroll || atEnd;
    }
    if(tabBar.classList) {
      tabBar.classList.toggle('more-start', canScroll && !atStart);
      tabBar.classList.toggle('more-end', canScroll && !atEnd);
    }
  }

  function scrollTabsBy(direction) {
    if(!tabBar) return;
    var maxScroll = Math.max(0, (tabBar.scrollWidth || 0) - (tabBar.clientWidth || 0));
    var step = Math.max(120, Math.round((tabBar.clientWidth || 300) * 0.65));
    var reducedMotion = false;
    if(typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      try { reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch(e) {}
    }
    if(typeof tabBar.scrollBy === 'function') {
      try {
        tabBar.scrollBy({ left: direction * step, behavior: reducedMotion ? 'auto' : 'smooth' });
      } catch(e) {
        tabBar.scrollLeft = Math.max(0, Math.min(maxScroll, (tabBar.scrollLeft || 0) + direction * step));
      }
    } else {
      tabBar.scrollLeft = Math.max(0, Math.min(maxScroll, (tabBar.scrollLeft || 0) + direction * step));
    }
    updateTabScrollState();
  }

  function updateSummaryPill() {
    if(!App.Config) return;
    var breathsEl = document.getElementById('pill-breaths');
    var holdEl    = document.getElementById('pill-hold');
    var roundsEl  = document.getElementById('pill-rounds');
    var actR = (App.Routines && App.Routines.getActive) ? App.Routines.getActive() : null;
    if(actR) {
      var mins = Math.max(1, Math.round(App.Routines.estimateSeconds(actR) / 60));
      if(breathsEl) breathsEl.textContent = actR.stages.length + ' stages';
      if(holdEl)    holdEl.textContent = '~' + mins + ' min';
      if(roundsEl)  roundsEl.textContent = 'Routine';
      return;
    }
    var bStart    = App.Config.get('breathsPerRound');
    var bStep     = App.Config.get('breathStep');
    var rCount    = App.Config.get('rounds');
    if(breathsEl) {
      if(bStep !== 0 && rCount > 1) {
        breathsEl.textContent = bStart + '→' + App.Config.getBreathsForRound(rCount) + ' breaths';
      } else {
        breathsEl.textContent = bStart + ' breaths';
      }
    }
    if(holdEl) {
      var t1 = App.Config.getHoldTarget(1);
      var tN = App.Config.getHoldTarget(rCount);
      if(App.Config.get('holdMode') === 'adaptive') {
        holdEl.textContent = (rCount > 1 && t1 !== tN) ? ('Adaptive ' + t1 + '→' + tN + 's') : ('Adaptive ' + t1 + 's');
      } else if(t1 === 0 && tN === 0) {
        var inh = App.Config.get('inhaleDuration'), pi = App.Config.get('pauseAfterInhale');
        var exh = App.Config.get('exhaleDuration'), pe = App.Config.get('pauseAfterExhale');
        holdEl.textContent = inh + (pi > 0 ? '-' + pi : '') + '-' + exh + (pe > 0 ? '-' + pe : '') + 's pace';
      } else {
        holdEl.textContent = t1 + 's hold';
      }
    }
    if(roundsEl) roundsEl.textContent = rCount + (rCount === 1 ? ' round' : ' rounds');
    if(App.Config.updateAdaptiveUI) App.Config.updateAdaptiveUI();
  }

  function updatePresetBadge() {
    var label = App.Presets ? App.Presets.getCurrentLabel() : 'Custom';
    if(badge) badge.textContent = label;
    var pillLbl = document.getElementById('browse-pill-label');
    var pillIcon = document.getElementById('browse-pill-icon');
    if(pillLbl) pillLbl.textContent = label;
    if(pillIcon && App.Presets && App.Presets.getMeta) {
      var cid = App.Presets.detectPreset ? App.Presets.detectPreset() : '';
      var meta = App.Presets.getMeta(cid);
      pillIcon.textContent = (meta && meta.icon) ? meta.icon : '🌬️';
    }
  }

  function selectTab(tabName) {
    var resolved = TAB_ALIASES[tabName] || tabName;
    if(TAB_IDS.indexOf(resolved) === -1) resolved = 'session';
    activeTab = resolved;
    TAB_IDS.forEach(function(id) {
      var btn = document.getElementById('tab-' + id);
      var panel = document.getElementById('panel-' + id);
      var isMatch = (id === resolved);
      if(btn) {
        btn.classList.toggle('active', isMatch);
        btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
        btn.setAttribute('tabindex', isMatch ? '0' : '-1');
        if(isMatch && btn.scrollIntoView) {
          try { btn.scrollIntoView({ block: 'nearest', inline: 'nearest', container: 'nearest' }); }
          catch(e) {
            try { btn.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch(e2) {}
          }
        }
      }
      if(panel) {
        panel.classList.toggle('active', isMatch);
        if(isMatch) panel.removeAttribute('hidden');
        else panel.setAttribute('hidden', '');
      }
    });
    updateTabScrollState();
  }

  function open(tabName) {
    if(tabName) selectTab(tabName);
    updatePresetBadge();
    updateSummaryPill();
    syncDisclosures();
    if(App.Audio) { App.Audio.init(); App.Audio.resume(); }
    if(App.Ambience && App.Ambience.earlyFetch) App.Ambience.earlyFetch();
    if(backdrop) backdrop.classList.remove('hidden');
    if(drawer)   drawer.classList.remove('hidden');
    if(drawer)   drawer.offsetHeight; /* trigger reflow */
    if(backdrop) backdrop.classList.add('open');
    if(drawer)   drawer.classList.add('open');
    document.body.classList.add('drawer-open');
    updateTabScrollState();
    if(typeof requestAnimationFrame === 'function') requestAnimationFrame(updateTabScrollState);
    if(drawer && App.ModalFocus) App.ModalFocus.trap(drawer);
  }

  function close() {
    if(App.Ambience && App.Ambience.stopPreview) App.Ambience.stopPreview();
    if(backdrop) backdrop.classList.remove('open');
    if(drawer)   drawer.classList.remove('open');
    document.body.classList.remove('drawer-open');
    if(drawer && App.ModalFocus) App.ModalFocus.release(drawer);
    setTimeout(function() {
      if(backdrop && !backdrop.classList.contains('open')) backdrop.classList.add('hidden');
      if(drawer && !drawer.classList.contains('open'))     drawer.classList.add('hidden');
    }, 320);
    var toggleBtn = document.getElementById('settings-toggle');
    if(toggleBtn) toggleBtn.focus();
  }

  function isOpen() {
    return drawer && drawer.classList.contains('open');
  }

  function init() {
    drawer      = document.getElementById('settings-drawer');
    backdrop    = document.getElementById('settings-backdrop');
    closeBtn    = document.getElementById('settings-close');
    doneBtn     = document.getElementById('btn-done-settings');
    badge       = document.getElementById('drawer-preset-badge');
    summaryPill = document.getElementById('quick-summary-pill');

    var toggleBtn = document.getElementById('settings-toggle');
    if(toggleBtn) {
      toggleBtn.addEventListener('click', function() {
        isOpen() ? close() : open();
      });
    }
    if(closeBtn) closeBtn.addEventListener('click', close);
    if(doneBtn)  doneBtn.addEventListener('click', close);
    if(backdrop) backdrop.addEventListener('click', close);

    if(summaryPill) {
      summaryPill.addEventListener('click', function() {
        open('session');
      });
    }
    var browseDrawerBtn = document.getElementById('btn-drawer-browse');
    if(browseDrawerBtn) {
      browseDrawerBtn.addEventListener('click', function() {
        close();
        if(App.Library && App.Library.open) App.Library.open();
      });
    }

    tabBar        = document.getElementById('settings-tab-bar') || document.querySelector('.settings-tab-bar');
    tabScrollPrev = document.getElementById('tab-scroll-prev');
    tabScrollNext = document.getElementById('tab-scroll-next');
    tabBtns       = TAB_IDS.map(function(id) { return document.getElementById('tab-' + id); }).filter(Boolean);
    tabPanels     = TAB_IDS.map(function(id) { return document.getElementById('panel-' + id); }).filter(Boolean);

    if(tabScrollPrev) tabScrollPrev.addEventListener('click', function() { scrollTabsBy(-1); });
    if(tabScrollNext) tabScrollNext.addEventListener('click', function() { scrollTabsBy(1); });

    if(tabBar) {
      tabBar.addEventListener('wheel', function(ev) {
        var maxScroll = Math.max(0, (tabBar.scrollWidth || 0) - (tabBar.clientWidth || 0));
        if(maxScroll <= 2 || ev.ctrlKey) return;
        if(Math.abs(ev.deltaY) > Math.abs(ev.deltaX) && ev.deltaY !== 0) {
          var dy = ev.deltaY;
          if(ev.deltaMode === 1) dy *= 24;
          else if(ev.deltaMode === 2) dy *= (tabBar.clientWidth || 300);
          ev.preventDefault();
          tabBar.scrollLeft = Math.max(0, Math.min(maxScroll, (tabBar.scrollLeft || 0) + dy));
          updateTabScrollState();
        }
      }, { passive: false });
      tabBar.addEventListener('scroll', updateTabScrollState, { passive: true });
      if(typeof ResizeObserver === 'function') {
        try { new ResizeObserver(updateTabScrollState).observe(tabBar); } catch(e) {}
      }
    }
    if(typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', updateTabScrollState);
    }

    tabBtns.forEach(function(btn, idx) {
      btn.setAttribute('tabindex', btn.classList.contains('active') ? '0' : '-1');
      btn.addEventListener('click', function() {
        selectTab(btn.getAttribute('data-tab'));
      });
      btn.addEventListener('keydown', function(ev) {
        var nextIdx = -1;
        if(ev.key === 'ArrowRight') nextIdx = (idx + 1) % tabBtns.length;
        else if(ev.key === 'ArrowLeft') nextIdx = (idx - 1 + tabBtns.length) % tabBtns.length;
        else if(ev.key === 'Home') nextIdx = 0;
        else if(ev.key === 'End') nextIdx = tabBtns.length - 1;
        else return;
        ev.preventDefault();
        var nextBtn = tabBtns[nextIdx];
        if(nextBtn) {
          selectTab(nextBtn.getAttribute('data-tab'));
          if(nextBtn.focus) nextBtn.focus();
        }
      });
    });

    updateTabScrollState();
    updateSummaryPill();
    updatePresetBadge();
    syncDisclosures();
  }

  return {
    init: init,
    open: open,
    close: close,
    isOpen: isOpen,
    selectTab: selectTab,
    getActiveTab: function() { return activeTab; },
    syncDisclosures: syncDisclosures,
    updateSummaryPill: updateSummaryPill,
    updatePresetBadge: updatePresetBadge,
    updateTabScrollState: updateTabScrollState
  };
})();

/* ======== App.Steppers ======== */
App.Steppers = (function() {
  var holdTimer = null, accelTimer = null;

  function stepOnce(btn) {
    var targetId = btn.getAttribute('data-target');
    var input = document.getElementById(targetId);
    if(!input || input.disabled) return;

    var isInc = btn.classList.contains('btn-inc');
    var min = input.min !== '' ? parseFloat(input.min) : -Infinity;
    var max = input.max !== '' ? parseFloat(input.max) : Infinity;
    var cur = parseFloat(input.value);
    if(isNaN(cur)) cur = min !== -Infinity ? min : 0;

    var step = input.step !== '' && input.step !== 'any' ? parseFloat(input.step) : 1;
    if(targetId === 'cfg-inhale' || targetId === 'cfg-exhale') {
      step = (cur < 1.0 || (!isInc && cur <= 1.0)) ? 0.1 : 0.5;
    }
    var next = isInc ? (cur + step) : (cur - step);
    var stepDecimals = (step.toString().split('.')[1] || '').length;
    next = parseFloat(next.toFixed(stepDecimals || 1));
    next = Math.max(min, Math.min(max, next));

    input.value = next;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function clearHold() {
    if(holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    if(accelTimer) { clearInterval(accelTimer); accelTimer = null; }
  }

  function init() {
    /* Long-press auto-repeat acceleration */
    document.addEventListener('pointerdown', function(ev) {
      var btn = ev.target.closest ? ev.target.closest('.stepper-btn') : null;
      if(!btn || ev.button !== 0) return;
      clearHold();
      stepOnce(btn);
      holdTimer = setTimeout(function() {
        accelTimer = setInterval(function() {
          stepOnce(btn);
        }, 85);
      }, 350);
    });

    document.addEventListener('pointerup', clearHold);
    document.addEventListener('pointercancel', clearHold);
    document.addEventListener('pointerleave', clearHold);

    /* Quick selection chip buttons */
    document.addEventListener('click', function(ev) {
      var chip = ev.target.closest ? ev.target.closest('.chip-btn') : null;
      if(!chip) return;
      var targetId = chip.getAttribute('data-target');
      var val = chip.getAttribute('data-val');
      var input = document.getElementById(targetId);
      if(!input || input.disabled) return;
      input.value = val;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
  return { init: init };
})();

/* ======== App.QuickReset & App.Library (Unified Practice Library) ======== */
App.QuickReset = (function() {
  var STEP_SK = 'whm_next_step';
  var selectedDur = 'auto';
  var activeLibTab = 'quick';
  var LIB_TABS = ['quick', 'calm', 'energy', 'athletic', 'saved'];
  var STATE_SPECS = {
    overwhelmed: { preset: 'adhd_sos', groundingCues: 'somatic', preState: 'overwhelmed' },
    stuck:       { routineId: 'r:adhd_ignition', preset: 'adhd_fog_lift', preState: 'stuck', focusSuggested: true },
    racing:      { routineId: 'r:adhd_rumination', preset: 'bhramari', preState: 'racing' },
    scattered:   { preset: 'adhd_micro_box', guideStyle: 'box', preState: 'scattered', focusSuggested: true },
    foggy:       { preset: 'adhd_fog_lift', preState: 'foggy', focusSuggested: true },
    wired:       { preset: 'sleep_winddown', sleepMode: 'on', preState: 'wired' }
  };

  function syncLowStimPill() {
    var btn = document.getElementById('qr-low-stim-toggle');
    if(!btn || !App.Config) return;
    var on = App.Config.get('lowStim') === 'on';
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  var LONG_DURS = ['900', '1800', '3600'];
  function setDuration(dur) {
    selectedDur = String(dur || 'auto');
    var isLong = LONG_DURS.indexOf(selectedDur) !== -1;
    document.querySelectorAll('.qr-dur-btn').forEach(function(b) {
      b.classList.toggle('active', !isLong && b.getAttribute('data-qr-dur') === selectedDur);
    });
    var moreSel = document.getElementById('qr-dur-more');
    if(moreSel) {
      moreSel.value = isLong ? selectedDur : '';
      moreSel.classList.toggle('active', isLong);
    }
  }

  function clearSearchUI() {
    var sInp = document.getElementById('lib-search');
    var sClear = document.getElementById('lib-search-clear');
    var sRes = document.getElementById('lib-search-results');
    if(sInp) sInp.value = '';
    if(sClear) sClear.classList.add('hidden');
    if(sRes) {
      sRes.innerHTML = '';
      sRes.classList.add('hidden');
    }
  }

  function selectTab(tabName) {
    var target = LIB_TABS.indexOf(tabName) >= 0 ? tabName : 'quick';
    activeLibTab = target;
    var sRes = document.getElementById('lib-search-results');
    var searching = !!(sRes && !sRes.classList.contains('hidden'));
    LIB_TABS.forEach(function(id) {
      var tBtn = document.getElementById('lib-tab-' + id);
      var pEl = document.getElementById('lib-panel-' + id);
      var isMatch = (id === target);
      if(tBtn) {
        tBtn.classList.toggle('active', isMatch);
        tBtn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
        tBtn.setAttribute('tabindex', isMatch ? '0' : '-1');
      }
      if(pEl) {
        var show = isMatch && !searching;
        pEl.classList.toggle('hidden', !show);
        if(show) pEl.removeAttribute('hidden');
        else pEl.setAttribute('hidden', '');
      }
    });
  }

  function estLabelForId(id) {
    if(id.indexOf('r:') === 0 && App.Routines && App.Routines.get) {
      var r = App.Routines.get(id);
      if(!r) return '';
      var mins = Math.max(1, Math.round(App.Routines.estimateSeconds(r) / 60));
      return '~' + mins + 'm · ' + r.stages.length + ' stages';
    }
    var p = (App.Presets && App.Presets.getPreset) ? App.Presets.getPreset(id) : null;
    if(!p) return '';
    var total = 0;
    for(var rn = 1; rn <= (p.rounds || 1); rn++) {
      var bCount = Math.max(1, (p.breathsPerRound || 20) + (rn - 1) * (p.breathStep || 0));
      total += bCount * ((p.inhaleDuration || 1.5) + (p.exhaleDuration || 1.5) + (p.pauseAfterInhale || 0) + (p.pauseAfterExhale || 0));
      if((p.holdStartTime || 0) > 0) total += p.holdStartTime + (rn - 1) * (p.holdIncrement || 0) + 6 + (p.recoveryHold || 15);
    }
    var m = Math.round(total / 60);
    return m >= 1 ? ('~' + m + 'm') : ('~' + Math.max(15, Math.round(total)) + 's');
  }

  function applyPracticeFromCard(id, autoStart) {
    if(!id) return;
    if(App.Session && App.Session.isActive && App.Session.isActive()) return;
    if(selectedDur === 'just5') {
      close();
      if(autoStart && App.Session && App.Session.startQuickReset) {
        App.Session.startQuickReset({ preset: id.indexOf('r:') === 0 ? 'adhd_just_five' : id, microCheckin: true });
      } else {
        if(App.Presets) { App.Presets.apply(id); App.Presets.updateSelect(); }
        App.Config.set('breathsPerRound', 5);
        App.Config.populateInputs();
        App.Config.save();
        if(App.UI && App.UI.render) App.UI.render(STATES.IDLE);
      }
      return;
    }
    if(LONG_DURS.indexOf(selectedDur) !== -1 || ['60', '180', '300'].indexOf(selectedDur) !== -1) {
      var durNum = Number(selectedDur);
      close();
      if(autoStart && App.Session && App.Session.startQuickReset) {
        App.Session.startQuickReset({
          routineId: id.indexOf('r:') === 0 ? id : null,
          preset: id.indexOf('r:') === 0 ? 'coherent' : id,
          durationSec: durNum
        });
      } else {
        if(App.Presets) { App.Presets.apply(id); }
        if(id.indexOf('r:') !== 0 && App.Config.applyTimeBudget) {
          App.Config.applyTimeBudget(durNum);
        }
        if(App.Presets) App.Presets.updateSelect();
        if(App.UI && App.UI.render) App.UI.render(STATES.IDLE);
      }
      return;
    }
    if(App.Presets) {
      App.Presets.apply(id);
      App.Presets.updateSelect();
    }
    close();
    if(autoStart && App.Session && App.Session.start) {
      App.Session.start();
    } else if(App.UI && App.UI.render) {
      App.UI.render(STATES.IDLE);
    }
  }

  function buildPracticeCard(id) {
    var meta = (App.Presets && App.Presets.getMeta) ? App.Presets.getMeta(id) : { id: id, title: id, sub: '', desc: '', badge: '', icon: '🌬️' };
    var activeId = (App.Presets && App.Presets.detectPreset) ? App.Presets.detectPreset() : '';
    var isCurrent = (activeId === id);
    var isPinned = (App.Favorites && App.Favorites.isPinned) ? App.Favorites.isPinned(id) : false;

    var card = document.createElement('div');
    card.className = 'lib-practice-card' + (isCurrent ? ' is-active' : '');
    card.setAttribute('data-lib-id', id);

    var mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = 'lib-card-main';
    var topRow = document.createElement('div');
    topRow.className = 'lib-card-top';
    var iconSp = document.createElement('span');
    iconSp.className = 'lib-card-icon';
    iconSp.textContent = meta.icon || '🌬️';
    var titleWrap = document.createElement('div');
    titleWrap.className = 'lib-card-titles';
    var titleEl = document.createElement('div');
    titleEl.className = 'lib-card-title';
    titleEl.textContent = meta.title;
    var subEl = document.createElement('div');
    subEl.className = 'lib-card-sub';
    subEl.textContent = meta.sub || '';
    titleWrap.appendChild(titleEl);
    if(meta.sub) titleWrap.appendChild(subEl);
    topRow.appendChild(iconSp);
    topRow.appendChild(titleWrap);
    mainBtn.appendChild(topRow);

    if(meta.desc) {
      var descEl = document.createElement('div');
      descEl.className = 'lib-card-desc';
      descEl.textContent = meta.desc;
      mainBtn.appendChild(descEl);
    }

    var metaRow = document.createElement('div');
    metaRow.className = 'lib-card-meta';
    var est = estLabelForId(id);
    if(est) {
      var bEst = document.createElement('span');
      bEst.className = 'lib-badge';
      bEst.textContent = est;
      metaRow.appendChild(bEst);
    }
    if(meta.badge) {
      var bTag = document.createElement('span');
      bTag.className = 'lib-badge lib-badge-accent';
      bTag.textContent = meta.badge;
      metaRow.appendChild(bTag);
    }
    mainBtn.appendChild(metaRow);
    mainBtn.addEventListener('click', function() { applyPracticeFromCard(id, false); });
    card.appendChild(mainBtn);

    var actions = document.createElement('div');
    actions.className = 'lib-card-actions';
    var pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = 'lib-card-pin' + (isPinned ? ' pinned' : '');
    pinBtn.textContent = isPinned ? '★' : '☆';
    pinBtn.title = isPinned ? 'Unpin from home' : 'Pin to home (max 4)';
    pinBtn.setAttribute('aria-label', pinBtn.title);
    pinBtn.addEventListener('click', function(ev) {
      ev.stopPropagation();
      if(!App.Favorites) return;
      if(!isPinned && App.Favorites.load().length >= 4) {
        var toast = document.getElementById('copy-toast');
        if(toast) {
          toast.textContent = 'Max 4 favorites pinned — unpin one first';
          toast.classList.remove('hidden');
          setTimeout(function() { toast.classList.add('hidden'); toast.textContent = 'Copied summary to clipboard!'; }, 2200);
        }
        return;
      }
      App.Favorites.toggle(id);
      renderCards();
    });

    var playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'lib-card-play';
    playBtn.textContent = '▶';
    playBtn.title = 'Start ' + meta.title;
    playBtn.setAttribute('aria-label', 'Start ' + meta.title);
    playBtn.addEventListener('click', function(ev) {
      ev.stopPropagation();
      applyPracticeFromCard(id, true);
    });

    actions.appendChild(pinBtn);
    actions.appendChild(playBtn);
    card.appendChild(actions);
    return card;
  }

  function getAllSearchableIds() {
    var ids = [
      'adhd_sos','adhd_micro_box','adhd_fog_lift','adhd_just_five',
      'r:adhd_ignition','r:adhd_rumination','r:adhd_task_switch',
      'fourSevenEight','coherent','physio_sigh','box','a52','nadi_shodhana','bhramari','sleep_winddown',
      'r:deep_reset','r:evening_slumber',
      'pranayama','energize','kapalabhati','r:morning_charge',
      'journey_d1','journey_d2','journey_d3','journey_d4','journey_d5','journey_d6','journey_d7',
      'apnea_co2','apnea_o2'
    ];
    try {
      var cp = JSON.parse(localStorage.getItem('whm_custom_presets') || '{}');
      Object.keys(cp).sort().forEach(function(n) { ids.push('c:' + n); });
    } catch(e) {}
    if(App.Routines && App.Routines.getAll) {
      App.Routines.getAll().forEach(function(r) {
        if(!r.builtin && ids.indexOf(r.id) === -1) ids.push(r.id);
      });
    }
    return ids;
  }

  function renderCards() {
    var buckets = {
      quick: ['adhd_sos','adhd_micro_box','adhd_fog_lift','adhd_just_five','r:adhd_ignition','r:adhd_rumination','r:adhd_task_switch'],
      calm: ['fourSevenEight','coherent','physio_sigh','box','a52','nadi_shodhana','bhramari','sleep_winddown','r:deep_reset','r:evening_slumber'],
      energy: ['pranayama','energize','kapalabhati','r:morning_charge'],
      athletic: ['apnea_co2','apnea_o2'],
      saved: []
    };
    try {
      var cp = JSON.parse(localStorage.getItem('whm_custom_presets') || '{}');
      Object.keys(cp).sort().forEach(function(n) { buckets.saved.push('c:' + n); });
    } catch(e) {}
    if(App.Routines && App.Routines.getAll) {
      App.Routines.getAll().forEach(function(r) {
        buckets.saved.push(r.id);
      });
    }

    ['quick','calm','energy','athletic','saved'].forEach(function(cat) {
      var grid = document.getElementById('lib-cards-' + cat);
      if(!grid) return;
      grid.innerHTML = '';
      if(!buckets[cat].length) {
        var empty = document.createElement('div');
        empty.className = 'lib-empty';
        empty.textContent = 'No custom presets yet. Save your tweaks inside Settings to see them here.';
        grid.appendChild(empty);
        return;
      }
      buckets[cat].forEach(function(id) {
        grid.appendChild(buildPracticeCard(id));
      });
    });

    /* 7-Day Journey compact strip inside Energy tab */
    var jStrip = document.getElementById('lib-journey-strip');
    if(jStrip) {
      jStrip.innerHTML = '';
      var jDone = (App.Presets && App.Presets.getJourneyDone) ? App.Presets.getJourneyDone() : {};
      for(var d = 1; d <= 7; d++) {
        (function(dayNum) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'lib-journey-pill' + (jDone[dayNum] ? ' done' : '');
          b.textContent = (jDone[dayNum] ? '✓ ' : '') + 'D' + dayNum;
          b.title = 'Load Journey Day ' + dayNum;
          b.addEventListener('click', function() { applyPracticeFromCard('journey_d' + dayNum, false); });
          jStrip.appendChild(b);
        })(d);
      }
    }

    /* BOLT Score quick launcher inside Athletic tab */
    var boltCard = document.getElementById('lib-bolt-card');
    if(boltCard) {
      boltCard.innerHTML = '';
      var latest = (App.Bolt && App.Bolt.getLatest) ? App.Bolt.getLatest() : 0;
      var info = document.createElement('div');
      info.className = 'lib-bolt-info';
      var t = document.createElement('div');
      t.className = 'lib-card-title';
      t.textContent = '🫁 BOLT Score Baseline';
      var s = document.createElement('div');
      s.className = 'lib-card-sub';
      s.textContent = latest > 0 ? ('Latest: ' + latest + 's — calibrates Adaptive Holds') : 'Guided exhale hold test to calibrate Adaptive Holds';
      info.appendChild(t); info.appendChild(s);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-secondary';
      btn.style.minHeight = '36px';
      btn.style.fontSize = '0.78rem';
      btn.textContent = latest > 0 ? 'Retest' : 'Measure';
      btn.addEventListener('click', function() {
        if(App.Session && App.Session.isActive()) return;
        close();
        if(App.Session && App.Session.startBolt) App.Session.startBolt();
      });
      boltCard.appendChild(info);
      boltCard.appendChild(btn);
    }
  }

  function setSearch(query) {
    var q = String(query || '').trim().toLowerCase();
    var sInp = document.getElementById('lib-search');
    var sClear = document.getElementById('lib-search-clear');
    var sRes = document.getElementById('lib-search-results');
    if(sInp && sInp.value !== query) sInp.value = query;
    if(sClear) sClear.classList.toggle('hidden', !q);
    if(!sRes) return;
    if(!q) {
      sRes.innerHTML = '';
      sRes.classList.add('hidden');
      selectTab(activeLibTab);
      return;
    }
    var matches = getAllSearchableIds().filter(function(id) {
      var m = (App.Presets && App.Presets.getMeta) ? App.Presets.getMeta(id) : null;
      if(!m) return false;
      var hay = [m.title, m.sub, m.desc, m.badge, id, (m.tags || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    sRes.innerHTML = '';
    if(!matches.length) {
      var empty = document.createElement('div');
      empty.className = 'lib-empty';
      empty.textContent = 'No practices match "' + query.trim() + '". Try "sleep", "focus", "box", or "apnea".';
      sRes.appendChild(empty);
    } else {
      matches.forEach(function(id) {
        sRes.appendChild(buildPracticeCard(id));
      });
    }
    sRes.classList.remove('hidden');
    LIB_TABS.forEach(function(id) {
      var pEl = document.getElementById('lib-panel-' + id);
      if(pEl) { pEl.classList.add('hidden'); pEl.setAttribute('hidden', ''); }
    });
  }

  function openDialog(tabName) {
    var dlg = document.getElementById('quick-reset-dialog');
    if(!dlg) return;
    syncLowStimPill();
    if(App.Lens && App.Lens.syncUI) App.Lens.syncUI();
    var stepEl = document.getElementById('qr-next-step');
    if(stepEl) {
      try { stepEl.value = localStorage.getItem(STEP_SK) || ''; } catch(e) {}
    }
    clearSearchUI();
    renderCards();
    selectTab(tabName || 'quick');
    if(typeof dlg.showModal === 'function') {
      if(!dlg.open) dlg.showModal();
    } else {
      dlg.open = true;
    }
  }

  function openQuickReset() {
    openDialog('quick');
  }

  function openLibrary(tabName) {
    var defTab = (App.Lens && App.Lens.getDefaultLibTab) ? App.Lens.getDefaultLibTab() : 'quick';
    openDialog(tabName || defTab);
  }

  function close() {
    var dlg = document.getElementById('quick-reset-dialog');
    if(!dlg) return;
    clearSearchUI();
    if(typeof dlg.close === 'function') {
      if(dlg.open) dlg.close();
    } else {
      dlg.open = false;
    }
  }

  function launchState(stateKey, opts) {
    opts = opts || {};
    var base = STATE_SPECS[stateKey] || STATE_SPECS.overwhelmed;
    var spec = Object.assign({}, base);
    var dur = opts.duration || selectedDur;
    if(dur === 'just5') {
      spec.routineId = null;
      spec.microCheckin = true;
      if(!spec.preset) spec.preset = 'adhd_just_five';
    } else if(dur !== 'auto' && Number(dur) > 0) {
      spec.routineId = null;
      spec.durationSec = Number(dur);
    }
    var stepEl = document.getElementById('qr-next-step');
    var stepVal = (opts.nextStep !== undefined ? opts.nextStep : (stepEl ? stepEl.value : '')).trim();
    try {
      if(stepVal) localStorage.setItem(STEP_SK, stepVal);
      else localStorage.removeItem(STEP_SK);
    } catch(e) {}
    spec.nextStep = stepVal;
    close();
    if(App.Session && App.Session.startQuickReset) {
      App.Session.startQuickReset(spec);
    }
  }

  function launchInstantSOS() {
    launchState('overwhelmed', { duration: 'auto' });
  }

  function init() {
    var browseBtn = document.getElementById('btn-browse-practices');
    var openBtn = document.getElementById('btn-quick-reset');
    var sosBtn  = document.getElementById('btn-sos-instant');
    var closeBtn = document.getElementById('qr-close-btn');
    var lsBtn   = document.getElementById('qr-low-stim-toggle');
    var dlg     = document.getElementById('quick-reset-dialog');
    var sInp    = document.getElementById('lib-search');
    var sClear  = document.getElementById('lib-search-clear');
    var buildRBtn = document.getElementById('btn-lib-open-routines');

    if(browseBtn) browseBtn.addEventListener('click', function() { openLibrary(); });
    if(openBtn) openBtn.addEventListener('click', openQuickReset);
    if(sosBtn)  sosBtn.addEventListener('click', launchInstantSOS);
    if(closeBtn) closeBtn.addEventListener('click', close);
    if(buildRBtn) buildRBtn.addEventListener('click', function() {
      close();
      if(App.SettingsDrawer && App.SettingsDrawer.open) App.SettingsDrawer.open('routines');
    });

    if(sInp) sInp.addEventListener('input', function() { setSearch(sInp.value); });
    if(sClear) sClear.addEventListener('click', function() { setSearch(''); if(sInp && sInp.focus) sInp.focus(); });

    ['all', 'calm', 'athletic', 'adhd'].forEach(function(lensKey) {
      var lBtn = document.getElementById('lens-btn-' + lensKey);
      if(lBtn) lBtn.addEventListener('click', function() {
        if(App.Lens) App.Lens.set(lensKey);
        selectTab(App.Lens ? App.Lens.getDefaultLibTab() : 'quick');
        renderCards();
      });
    });

    LIB_TABS.forEach(function(tabKey, idx) {
      var tBtn = document.getElementById('lib-tab-' + tabKey);
      if(!tBtn) return;
      tBtn.addEventListener('click', function() {
        clearSearchUI();
        selectTab(tabKey);
      });
      tBtn.addEventListener('keydown', function(ev) {
        var nextIdx = -1;
        if(ev.key === 'ArrowRight') nextIdx = (idx + 1) % LIB_TABS.length;
        else if(ev.key === 'ArrowLeft') nextIdx = (idx - 1 + LIB_TABS.length) % LIB_TABS.length;
        else return;
        ev.preventDefault();
        clearSearchUI();
        selectTab(LIB_TABS[nextIdx]);
        var nb = document.getElementById('lib-tab-' + LIB_TABS[nextIdx]);
        if(nb && nb.focus) nb.focus();
      });
    });

    if(lsBtn) {
      lsBtn.addEventListener('click', function() {
        var next = App.Config.get('lowStim') === 'on' ? 'off' : 'on';
        App.Config.set('lowStim', next);
        App.Config.save();
        var sel = document.getElementById('cfg-low-stim');
        if(sel) sel.value = next;
        if(App.Theme && App.Theme.applyLowStim) App.Theme.applyLowStim(next);
        if(App.UI && App.UI.syncGuideStyle) App.UI.syncGuideStyle();
        if(App.SettingsDrawer && App.SettingsDrawer.syncDisclosures) App.SettingsDrawer.syncDisclosures();
        syncLowStimPill();
      });
    }
    document.querySelectorAll('.qr-dur-btn').forEach(function(b) {
      b.addEventListener('click', function() {
        setDuration(b.getAttribute('data-qr-dur'));
      });
    });
    var qrDurMore = document.getElementById('qr-dur-more');
    if(qrDurMore) {
      qrDurMore.addEventListener('change', function() {
        setDuration(qrDurMore.value || 'auto');
      });
    }
    document.querySelectorAll('.qr-state-card').forEach(function(card) {
      card.addEventListener('click', function() {
        launchState(card.getAttribute('data-qr-state'));
      });
    });
    if(dlg && typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      var pressedOutside = false;
      var outside = function(ev) {
        var r = dlg.getBoundingClientRect();
        return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
      };
      dlg.addEventListener('pointerdown', function(ev) { pressedOutside = outside(ev); });
      dlg.addEventListener('pointerup', function(ev) { if(pressedOutside && outside(ev)) close(); });
    }
  }

  return {
    init: init, open: openQuickReset, openLibrary: openLibrary, close: close,
    selectTab: selectTab, setSearch: setSearch, renderCards: renderCards,
    getActiveTab: function() { return activeLibTab; },
    launchState: launchState, launchInstantSOS: launchInstantSOS,
    setDuration: setDuration, getSelectedDuration: function() { return selectedDur; }
  };
})();
App.Library = {
  init: function() {},
  open: function(tabName) { return App.QuickReset.openLibrary(tabName); },
  close: function() { return App.QuickReset.close(); },
  selectTab: function(tabName) { return App.QuickReset.selectTab(tabName); },
  setSearch: function(q) { return App.QuickReset.setSearch(q); },
  renderCards: function() { return App.QuickReset.renderCards(); },
  getActiveTab: function() { return App.QuickReset.getActiveTab(); }
};

/* ======== App.Guide (Easy Guide / Interactive Tutorial Mode) ======== */
App.Guide = (function() {
  var SK = 'whm_guide_seen';
  var STEPS = [
    {
      target: null,
      title: 'Welcome to Breathe',
      body: 'Choose an optional Focus Lens to tailor defaults (you never lose any feature), or take a quick 30-second tour.',
      extra: 'lens'
    },
    {
      target: 'circle-wrapper',
      title: 'Breathing Circle & Controls',
      body: 'Follow the circle (or switch to Box, Triangle, or Infinity guides in Experience). Press START to begin, tap the circle to end a hold, and use Space, P, H, or F for quick keyboard control.'
    },
    {
      target: 'quick-reset-bar',
      title: 'Practice Library & Quick Reset',
      body: 'Tap the practice pill to browse every protocol by goal (Calm & Sleep, Energy, Athletic, Saved) or search by mood. Tap Quick Reset for instant state-first guidance or SOS 90s for immediate relief.'
    },
    {
      target: 'favorite-chips-bar',
      title: 'Pinned Favorites',
      body: 'Keep up to 4 favorite protocols or Multi-Phase Routines one tap away on the home screen. Star any practice in the Library or Settings to pin or unpin.'
    },
    {
      target: 'settings-toggle',
      title: 'Streamlined 4-Tab Settings',
      body: 'Customize inside 4 clean tabs: Session (tempo, Time Budgets & collapsible Holds/Advanced), Routines, Sound (voice, ambience & mix), and Experience (visual guides, Low-Stim, Sleep & Focus Lens).'
    },
    {
      target: 'quick-sound-btn',
      title: 'Quick Sound & OLED Theme',
      body: 'Tap the speaker icon anytime for live volume sliders and Master Mute — even mid-session. The moon/circle icon toggles between Dark and OLED true-black modes.'
    },
    {
      target: 'stats-toggle',
      title: '3-Tab Progress & Skill Trees',
      body: 'Open Stats to switch between Overview (52-week heatmap & insights), Holds & History (BOLT baseline & session log), and Journey & Badges (7-Day Journey & 4 Skill Trees).',
      extra: 'finish'
    }
  ];

  var overlay, spotlight, card, counterEl, titleEl, bodyEl, extraEl, dotsEl;
  var prevBtn, nextBtn, skipBtn, closeBtn;
  var stepIdx = 0;

  function hasSeen() {
    try { return localStorage.getItem(SK) === '1'; } catch(e) { return false; }
  }
  function markSeen() {
    try { localStorage.setItem(SK, '1'); } catch(e) {}
  }

  function renderDots() {
    if(!dotsEl) return;
    dotsEl.innerHTML = '';
    for(var i = 1; i < STEPS.length; i++) {
      var dot = document.createElement('span');
      dot.className = 'guide-dot' + (stepIdx === i ? ' active' : '');
      dotsEl.appendChild(dot);
    }
    dotsEl.style.display = stepIdx === 0 ? 'none' : 'flex';
  }

  function positionStep(targetId) {
    if(!spotlight || !card || !overlay) return;
    var el = targetId ? document.getElementById(targetId) : null;
    var rect = (el && el.getBoundingClientRect) ? el.getBoundingClientRect() : null;
    var validRect = rect && rect.width > 12 && rect.height > 12 &&
                    !(el.classList && el.classList.contains('hidden'));
    if(!validRect) {
      spotlight.classList.add('hidden');
      overlay.classList.remove('has-spotlight');
      card.classList.add('is-centered');
      card.style.top = '';
      card.style.left = '';
      return;
    }
    var pad = 6;
    var vw = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 1280;
    var vh = (typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : 800;
    var sTop = Math.max(4, rect.top - pad);
    var sLeft = Math.max(4, rect.left - pad);
    var sW = Math.min(vw - sLeft - 4, rect.width + pad * 2);
    var sH = Math.min(vh - sTop - 4, rect.height + pad * 2);

    spotlight.style.top = Math.round(sTop) + 'px';
    spotlight.style.left = Math.round(sLeft) + 'px';
    spotlight.style.width = Math.round(sW) + 'px';
    spotlight.style.height = Math.round(sH) + 'px';
    spotlight.classList.remove('hidden');
    overlay.classList.add('has-spotlight');
    card.classList.remove('is-centered');

    var cardW = Math.min(360, vw - 24);
    var estCardH = 220;
    var left = Math.max(12, Math.min(vw - cardW - 12, sLeft + (sW / 2) - (cardW / 2)));
    var belowSpace = vh - (sTop + sH + 14);
    var top;
    if(belowSpace >= estCardH) {
      top = sTop + sH + 14;
    } else if(sTop >= estCardH + 14) {
      top = sTop - estCardH - 14;
    } else {
      top = Math.max(12, Math.min(vh - estCardH - 12, (vh - estCardH) / 2));
    }
    card.style.top = Math.round(top) + 'px';
    card.style.left = Math.round(left) + 'px';
  }

  function renderExtra(step) {
    if(!extraEl) return;
    extraEl.innerHTML = '';
    if(!step.extra) {
      extraEl.classList.add('hidden');
      return;
    }
    extraEl.classList.remove('hidden');
    if(step.extra === 'lens') {
      var lGrid = document.createElement('div');
      lGrid.className = 'lib-lens-bar';
      var curLens = (App.Lens && App.Lens.get) ? App.Lens.get() : 'all';
      [
        ['all', '✨ All-in-One'],
        ['calm', '🌊 Calm & Sleep'],
        ['athletic', '🫁 Athletic'],
        ['adhd', '⚡ ADHD & Focus']
      ].forEach(function(pair) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'lens-pill-btn' + (curLens === pair[0] ? ' active' : '');
        b.setAttribute('data-lens', pair[0]);
        b.setAttribute('aria-pressed', curLens === pair[0] ? 'true' : 'false');
        b.textContent = pair[1];
        b.addEventListener('click', function() {
          if(App.Lens) App.Lens.set(pair[0]);
          renderExtra(step);
        });
        lGrid.appendChild(b);
      });
      extraEl.appendChild(lGrid);
      return;
    }
    var keysWrap = document.createElement('div');
    keysWrap.className = 'guide-keys-grid';
    [['Space','Start/Pause/End Hold'], ['P','Pause'], ['H','Hold Now'], ['F','Finish'], ['Esc','Close']].forEach(function(pair) {
      var pill = document.createElement('span');
      pill.className = 'guide-key-pill';
      var k = document.createElement('kbd');
      k.textContent = pair[0];
      pill.appendChild(k);
      pill.appendChild(document.createTextNode(' ' + pair[1]));
      keysWrap.appendChild(pill);
    });
    extraEl.appendChild(keysWrap);

    var ctaRow = document.createElement('div');
    ctaRow.className = 'guide-starter-row';
    var btn5 = document.createElement('button');
    btn5.type = 'button';
    btn5.className = 'btn btn-secondary';
    btn5.textContent = 'Try 5 Breaths';
    btn5.addEventListener('click', function() {
      close(true);
      if(App.QuickReset && App.QuickReset.launchState) {
        App.QuickReset.launchState('scattered', { duration: 'just5' });
      }
    });
    var btnD1 = document.createElement('button');
    btnD1.type = 'button';
    btnD1.className = 'btn btn-secondary';
    btnD1.textContent = 'Load Day 1 Journey';
    btnD1.addEventListener('click', function() {
      close(true);
      if(App.Presets && App.Presets.apply) {
        App.Presets.apply('journey_d1');
        App.Presets.updateSelect();
      }
    });
    ctaRow.appendChild(btn5);
    ctaRow.appendChild(btnD1);
    extraEl.appendChild(ctaRow);
  }

  function renderStep() {
    var step = STEPS[stepIdx] || STEPS[0];
    var isWelcome = stepIdx === 0;
    var isLast = stepIdx === STEPS.length - 1;
    if(counterEl) counterEl.textContent = isWelcome ? 'Welcome' : ('Step ' + stepIdx + ' / ' + (STEPS.length - 1));
    if(titleEl) titleEl.textContent = step.title;
    if(bodyEl) bodyEl.textContent = step.body;
    if(prevBtn) prevBtn.classList.toggle('hidden', stepIdx <= 1);
    if(skipBtn) skipBtn.classList.toggle('hidden', isLast);
    if(nextBtn) nextBtn.textContent = isWelcome ? 'Start Tour' : (isLast ? 'Done' : 'Next');
    renderExtra(step);
    renderDots();
    positionStep(step.target);
  }

  function isOpen() {
    return !!(overlay && !overlay.classList.contains('hidden'));
  }

  function open(startIdx) {
    if(!overlay) return;
    if(App.Session && App.Session.isActive && App.Session.isActive()) return;
    if(App.SettingsDrawer && App.SettingsDrawer.isOpen && App.SettingsDrawer.isOpen()) App.SettingsDrawer.close();
    if(typeof Stats !== 'undefined' && Stats.isOpen && Stats.isOpen()) Stats.close();
    stepIdx = Math.max(0, Math.min(STEPS.length - 1, startIdx !== undefined ? startIdx : 1));
    overlay.classList.remove('hidden');
    renderStep();
    if(App.ModalFocus) App.ModalFocus.trap(overlay);
  }

  function offerIntro() {
    if(hasSeen()) return;
    open(0);
  }

  function close(shouldMarkSeen) {
    if(!overlay || overlay.classList.contains('hidden')) return;
    if(shouldMarkSeen !== false) markSeen();
    overlay.classList.add('hidden');
    overlay.classList.remove('has-spotlight');
    if(spotlight) spotlight.classList.add('hidden');
    if(App.ModalFocus) App.ModalFocus.release(overlay);
  }

  function next() {
    if(!isOpen()) return;
    if(stepIdx >= STEPS.length - 1) { close(true); return; }
    stepIdx++;
    renderStep();
  }

  function prev() {
    if(!isOpen()) return;
    if(stepIdx <= 1) return;
    stepIdx--;
    renderStep();
  }

  function onResize() {
    if(!isOpen()) return;
    var step = STEPS[stepIdx];
    if(step) positionStep(step.target);
  }

  function init() {
    overlay   = document.getElementById('guide-overlay');
    spotlight = document.getElementById('guide-spotlight');
    card      = document.getElementById('guide-card');
    counterEl = document.getElementById('guide-step-counter');
    titleEl   = document.getElementById('guide-step-title');
    bodyEl    = document.getElementById('guide-step-body');
    extraEl   = document.getElementById('guide-step-extra');
    dotsEl    = document.getElementById('guide-dots');
    prevBtn   = document.getElementById('btn-guide-prev');
    nextBtn   = document.getElementById('btn-guide-next');
    skipBtn   = document.getElementById('btn-guide-skip');
    closeBtn  = document.getElementById('btn-guide-close');

    var toggleBtn = document.getElementById('guide-toggle-btn');
    if(toggleBtn) toggleBtn.addEventListener('click', function() { open(1); });
    if(nextBtn) nextBtn.addEventListener('click', next);
    if(prevBtn) prevBtn.addEventListener('click', prev);
    if(skipBtn) skipBtn.addEventListener('click', function() { close(true); });
    if(closeBtn) closeBtn.addEventListener('click', function() { close(true); });
    if(typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', onResize);
    }
  }

  return {
    init: init, open: open, offerIntro: offerIntro, next: next, prev: prev,
    close: close, isOpen: isOpen,
    getStepIndex: function() { return stepIdx; },
    getStepCount: function() { return STEPS.length - 1; }
  };
})();

/* ======== MAIN INIT ======== */
document.addEventListener('DOMContentLoaded', function() {
  App.Config.load();
  if(App.Ambience && App.Ambience.earlyFetch) App.Ambience.earlyFetch();
  App.Theme.init();
  App.UI.init();
  App.Config.populateInputs();
  if(App.Lens && App.Lens.init) App.Lens.init();
  if(App.Routines && App.Routines.init) App.Routines.init();
  App.Presets.init();
  if(App.Favorites && App.Favorites.init) App.Favorites.init();
  if(App.Bolt && App.Bolt.updateSettingsHint) App.Bolt.updateSettingsHint();
  /* [BLE_HR_DISABLED] if(App.Biofeedback && App.Biofeedback.updateUI) App.Biofeedback.updateUI(); */
  App.Liquid.init();
  App.Scene.init();
  Stats.init();
  App.SettingsDrawer.init();
  App.Steppers.init();
  if(App.QuickReset && App.QuickReset.init) App.QuickReset.init();
  if(App.Guide && App.Guide.init) App.Guide.init();
  initDisclaimer();

  /* Prime audio + decode voice clips on the first user gesture */
  function primeAudio() {
    App.Audio.init();
    App.Voice.init();
    if(App.Ambience && App.Ambience.preload) App.Ambience.preload();
    document.removeEventListener('pointerdown', primeAudio);
    document.removeEventListener('keydown', primeAudio);
  }
  document.addEventListener('pointerdown', primeAudio);
  document.addEventListener('keydown', primeAudio);

  /* Settings input listeners */
  ['cfg-breaths','cfg-breath-step','cfg-hold-start','cfg-hold-incr','cfg-rounds','cfg-inhale','cfg-exhale',
   'cfg-pause-inhale','cfg-pause-exhale','cfg-recovery-hold','cfg-ramp','cfg-hold-mode','cfg-breath-style',
   'cfg-voice','cfg-vibration','cfg-ambience','cfg-ambience2','cfg-pacer','cfg-material','cfg-palette',
   'cfg-fullscreen','cfg-autodim','cfg-sleep','cfg-night-oled','cfg-flow',
   'cfg-guide-style','cfg-low-stim','cfg-grounding','cfg-time-timer',
   'cfg-bilateral','cfg-focus-pulse','cfg-momentum-mode','cfg-weekly-goal','cfg-focus-lens']
    .forEach(function(id) {
      var el = document.getElementById(id);
      if(el) el.addEventListener('change', function() {
        var liveIds = ['cfg-palette','cfg-material','cfg-ambience','cfg-ambience2','cfg-voice','cfg-vibration',
                       'cfg-pacer','cfg-fullscreen','cfg-autodim','cfg-sleep','cfg-night-oled','cfg-flow',
                       'cfg-guide-style','cfg-low-stim','cfg-grounding','cfg-time-timer',
                       'cfg-bilateral','cfg-focus-pulse','cfg-momentum-mode','cfg-weekly-goal','cfg-focus-lens'];
        if(liveIds.indexOf(id) === -1) {
          if(App.Routines && App.Routines.clearActive) App.Routines.clearActive(true);
        }
        if(id === 'cfg-focus-lens' && App.Lens && App.Lens.set) {
          App.Lens.set(el.value, { applyFavorites: false });
          return;
        }
        App.Config.readFromInputs();
        App.Config.save();
        if(id === 'cfg-palette' && App.Theme && App.Theme.applyPalette) {
          App.Theme.applyPalette(App.Config.get('palette'));
        }
        if(id === 'cfg-low-stim' && App.Theme && App.Theme.applyLowStim) {
          App.Theme.applyLowStim(App.Config.get('lowStim'));
        }
        if(id === 'cfg-guide-style' || id === 'cfg-low-stim') {
          if(App.UI && App.UI.syncGuideStyle) App.UI.syncGuideStyle();
        }
        if(id === 'cfg-grounding' && App.UI && App.UI.updateGroundingCue) {
          App.UI.updateGroundingCue(App.Session.getState(), App.Session.getBreathCount());
        }
        if(id === 'cfg-momentum-mode' || id === 'cfg-weekly-goal') {
          if(App.UI && App.UI.updateStreakBadge) App.UI.updateStreakBadge();
        }
        App.Presets.updateSelect();
        App.Ambience.sync();
        if(App.Ambience && App.Ambience.preload) App.Ambience.preload();
        App.Theme.autoCheck();
        if(App.SettingsDrawer) {
          App.SettingsDrawer.updateSummaryPill();
          App.SettingsDrawer.updatePresetBadge();
          if(App.SettingsDrawer.syncDisclosures) App.SettingsDrawer.syncDisclosures();
        }
      });
    });

  /* Time-budget duration shortcut chips & longer dropdown in Pattern panel */
  function applyPatternTimeBudget(sec) {
    if(!sec || !App.Config.applyTimeBudget) return;
    if(App.Session && App.Session.isActive && App.Session.isActive()) return;
    if(App.Routines && App.Routines.clearActive) App.Routines.clearActive(true);
    App.Config.applyTimeBudget(sec);
    App.Presets.updateSelect();
    if(App.SettingsDrawer) {
      App.SettingsDrawer.updateSummaryPill();
      App.SettingsDrawer.updatePresetBadge();
    }
  }
  document.querySelectorAll('.duration-chip-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      if(btn.disabled) return;
      applyPatternTimeBudget(Number(btn.getAttribute('data-sec')));
    });
  });
  var durMoreSel = document.getElementById('cfg-duration-more');
  if(durMoreSel) {
    durMoreSel.addEventListener('change', function() {
      if(durMoreSel.disabled) return;
      var sec = Number(durMoreSel.value);
      if(sec > 0) {
        applyPatternTimeBudget(sec);
        durMoreSel.value = '';
      }
    });
  }

  /* 5-Breath Foot-in-the-Door Check-in Bar */
  var mcContinueBtn = document.getElementById('btn-mc-continue');
  var mcWinBtn = document.getElementById('btn-mc-win');
  if(mcContinueBtn) {
    mcContinueBtn.addEventListener('click', function() {
      App.Session.continueMicroCheckin();
    });
  }
  if(mcWinBtn) {
    mcWinBtn.addEventListener('click', function() {
      App.Session.finishAndSave();
    });
  }

  /* Victory Focus Bridge & Focus Timer Overlay controls */
  var selectedFocusMin = 25;
  document.querySelectorAll('.v-focus-dur-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      selectedFocusMin = Number(btn.getAttribute('data-fmin')) || 25;
      document.querySelectorAll('.v-focus-dur-btn').forEach(function(b) {
        b.classList.toggle('active', b === btn);
      });
    });
  });
  var vFocusBrownBtn = document.getElementById('v-focus-brown');
  if(vFocusBrownBtn) {
    vFocusBrownBtn.addEventListener('click', function() {
      var next = !vFocusBrownBtn.classList.contains('active');
      vFocusBrownBtn.classList.toggle('active', next);
      vFocusBrownBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
    });
  }
  var startFocusBtn = document.getElementById('btn-start-focus');
  if(startFocusBtn) {
    startFocusBtn.addEventListener('click', function() {
      var stepInp = document.getElementById('v-focus-step-input');
      var sighSel = document.getElementById('v-focus-sigh');
      var stepVal = stepInp ? stepInp.value.trim() : '';
      try {
        if(stepVal) localStorage.setItem('whm_next_step', stepVal);
        else localStorage.removeItem('whm_next_step');
      } catch(e) {}
      App.Session.startFocus({
        durationMin: selectedFocusMin,
        stepText: stepVal,
        sighIntervalMin: sighSel ? Number(sighSel.value) : 15,
        useBrownNoise: vFocusBrownBtn ? vFocusBrownBtn.classList.contains('active') : true
      });
    });
  }
  var fPauseBtn = document.getElementById('btn-focus-pause');
  if(fPauseBtn) {
    fPauseBtn.addEventListener('click', function() {
      if(App.Session.isFocusPaused()) App.Session.resumeFocus();
      else App.Session.pauseFocus();
    });
  }
  var fSoundBtn = document.getElementById('btn-focus-sound');
  if(fSoundBtn) {
    fSoundBtn.addEventListener('click', function() {
      var nextMute = !App.Audio.isMasterMuted();
      App.Audio.setMasterMute(nextMute);
      if(typeof syncQuickSoundUI === 'function') syncQuickSoundUI();
      fSoundBtn.textContent = nextMute ? 'Sound Off' : 'Brown / Ambience';
    });
  }
  var fExtendBtn = document.getElementById('btn-focus-extend');
  if(fExtendBtn) {
    fExtendBtn.addEventListener('click', function() {
      App.Session.extendFocus(300);
    });
  }
  var fEndBtn = document.getElementById('btn-focus-end');
  if(fEndBtn) {
    fEndBtn.addEventListener('click', function() {
      App.Session.endFocus(false);
    });
  }
  /* Volume sliders apply live while dragging */
  ['cfg-vol-voice','cfg-vol-cues','cfg-vol-amb','cfg-vol-amb2'].forEach(function(id) {
    var el = document.getElementById(id);
    if(el) el.addEventListener('input', function() {
      App.Config.readFromInputs();
      App.Config.save();
      App.Ambience.applyVolume();
      if(App.Voice && App.Voice.applyVolume) App.Voice.applyVolume();
      if(typeof syncQuickSoundUI === 'function') syncQuickSoundUI();
    });
  });

  /* Streak Badge & Trophy Shelf Quick-Access */
  App.UI.updateStreakBadge();
  var streakBadgeBtn = document.getElementById('streak-badge-btn');
  if(streakBadgeBtn) {
    streakBadgeBtn.addEventListener('click', function() {
      Stats.open();
    });
  }

  /* [BLE_HR_DISABLED] BLE Heart Rate Popover (F5) temporarily commented out
  var hrBtn = document.getElementById('hr-connect-btn');
  var hrPop = document.getElementById('hr-popover');
  var hrActBtn = document.getElementById('hr-action-btn');
  if(hrBtn && hrPop) {
    hrBtn.addEventListener('click', function(ev) {
      ev.stopPropagation();
      if(App.Biofeedback && App.Biofeedback.updateUI) App.Biofeedback.updateUI();
      hrPop.classList.toggle('hidden');
    });
    document.addEventListener('click', function(ev) {
      var wrap = ev.target && ev.target.closest ? ev.target.closest('.hr-wrap') : null;
      if(!hrPop.classList.contains('hidden') && !wrap) hrPop.classList.add('hidden');
    });
  }
  if(hrActBtn) {
    hrActBtn.addEventListener('click', function() {
      if(!App.Biofeedback) return;
      if(App.Biofeedback.isConnected()) App.Biofeedback.disconnect();
      else App.Biofeedback.connect();
    });
  }
  */

  /* Quick Sound HUD Popover */
  var qsBtn = document.getElementById('quick-sound-btn');
  var qsPopover = document.getElementById('quick-sound-popover');
  var qsMuteBtn = document.getElementById('qs-btn-mute');
  var qsVolVoice = document.getElementById('qs-vol-voice');
  var qsVolCues = document.getElementById('qs-vol-cues');
  var qsVolAmb = document.getElementById('qs-vol-amb');
  var qsVolAmb2 = document.getElementById('qs-vol-amb2');
  var soundIconOn = document.getElementById('sound-icon-on');
  var soundIconMute = document.getElementById('sound-icon-mute');

  function syncQuickSoundUI() {
    var muted = App.Audio.isMasterMuted();
    if(qsMuteBtn) {
      qsMuteBtn.textContent = muted ? 'Unmute' : 'Mute';
      qsMuteBtn.classList.toggle('muted', muted);
    }
    if(soundIconOn && soundIconMute) {
      soundIconOn.classList.toggle('hidden', muted);
      soundIconMute.classList.toggle('hidden', !muted);
    }
    if(qsVolVoice) qsVolVoice.value = App.Config.get('volVoice') !== undefined ? App.Config.get('volVoice') : 90;
    if(qsVolCues) qsVolCues.value = App.Config.get('volCues') !== undefined ? App.Config.get('volCues') : 70;
    if(qsVolAmb) qsVolAmb.value = App.Config.get('volAmbience') !== undefined ? App.Config.get('volAmbience') : 50;
    if(qsVolAmb2) qsVolAmb2.value = App.Config.get('volAmbience2') !== undefined ? App.Config.get('volAmbience2') : 50;
  }
  syncQuickSoundUI();

  if(qsBtn && qsPopover) {
    qsBtn.addEventListener('click', function(ev) {
      ev.stopPropagation();
      syncQuickSoundUI();
      qsPopover.classList.toggle('hidden');
    });
    document.addEventListener('click', function(ev) {
      if(!qsPopover.classList.contains('hidden') && !ev.target.closest('.quick-sound-wrap')) {
        qsPopover.classList.add('hidden');
      }
    });
  }

  if(qsMuteBtn) {
    qsMuteBtn.addEventListener('click', function() {
      var nowMuted = !App.Audio.isMasterMuted();
      App.Audio.setMasterMute(nowMuted);
      App.Config.set('masterMute', nowMuted ? 'on' : 'off');
      App.Config.save();
      syncQuickSoundUI();
    });
  }

  if(qsVolVoice) {
    qsVolVoice.addEventListener('input', function() {
      var val = Number(this.value);
      App.Config.set('volVoice', val);
      App.Config.save();
      if(App.Voice && App.Voice.applyVolume) App.Voice.applyVolume();
      var drawerSlider = document.getElementById('cfg-vol-voice');
      if(drawerSlider) drawerSlider.value = val;
    });
  }
  if(qsVolCues) {
    qsVolCues.addEventListener('input', function() {
      var val = Number(this.value);
      App.Config.set('volCues', val);
      App.Config.save();
      var drawerSlider = document.getElementById('cfg-vol-cues');
      if(drawerSlider) drawerSlider.value = val;
    });
  }
  if(qsVolAmb) {
    qsVolAmb.addEventListener('input', function() {
      var val = Number(this.value);
      App.Config.set('volAmbience', val);
      App.Config.save();
      App.Ambience.applyVolume();
      var drawerSlider = document.getElementById('cfg-vol-amb');
      if(drawerSlider) drawerSlider.value = val;
    });
  }
  if(qsVolAmb2) {
    qsVolAmb2.addEventListener('input', function() {
      var val = Number(this.value);
      App.Config.set('volAmbience2', val);
      App.Config.save();
      App.Ambience.applyVolume();
      var drawerSlider = document.getElementById('cfg-vol-amb2');
      if(drawerSlider) drawerSlider.value = val;
    });
  }

  /* Ambience preview buttons: hear the selected soundscape (or toggle off) */
  ['btn-amb-preview','btn-amb2-preview'].forEach(function(id) {
    var btn = document.getElementById(id);
    if(!btn) return;
    var isSlot2 = (id === 'btn-amb2-preview');
    var selectId = isSlot2 ? 'cfg-ambience2' : 'cfg-ambience';

    btn.addEventListener('click', function(ev) {
      ev.stopPropagation();
      App.Config.readFromInputs();
      App.Audio.init();
      App.Audio.resume();

      var sel = document.getElementById(selectId);
      var chosen = sel ? sel.value : (isSlot2 ? App.Config.get('ambience2') : App.Config.get('ambience'));
      if(!chosen || chosen === 'off') return;

      if(App.Ambience.isPreviewing && App.Ambience.isPreviewing(chosen)) {
        App.Ambience.stopPreview();
        return;
      }

      document.querySelectorAll('.amb-preview').forEach(function(b) { b.classList.remove('playing'); });
      var ok = App.Ambience.preview(chosen, isSlot2 ? 1 : 0);
      if(ok) {
        btn.classList.add('playing');
      }
    });
  });

  /* Feeling rating (session complete) */
  var feelingRow = document.getElementById('feeling-row');
  var vFeelingRow = document.getElementById('v-feeling-row');
  function selectFeelingValue(feelVal) {
    App.History.setLastFeeling(feelVal);
    if(feelingRow) {
      feelingRow.classList.add('rated');
      feelingRow.querySelectorAll('.feeling-btn').forEach(function(b) {
        b.classList.toggle('selected', Number(b.getAttribute('data-feel')) === feelVal);
      });
    }
    if(vFeelingRow) {
      vFeelingRow.querySelectorAll('.feeling-btn').forEach(function(b) {
        b.classList.toggle('selected', Number(b.getAttribute('data-feel')) === feelVal);
      });
    }
  }
  if(feelingRow) {
    feelingRow.addEventListener('click', function(ev) {
      var btn = ev.target.closest ? ev.target.closest('.feeling-btn') : null;
      if(!btn) return;
      if(App.Session.getState() !== STATES.SESSION_COMPLETE) return;
      selectFeelingValue(Number(btn.getAttribute('data-feel')));
    });
  }

  /* Victory Modal 2.0 Actions */
  var victoryOverlay = document.getElementById('victory-overlay');
  var victoryShareBtn = document.getElementById('btn-victory-share');
  var victoryCloseBtn = document.getElementById('btn-victory-close');
  var victoryStatsBtn = document.getElementById('btn-victory-stats');
  var victoryNextDayBtn = document.getElementById('btn-victory-next-day');
  var copyToast = document.getElementById('copy-toast');

  if(victoryCloseBtn) {
    victoryCloseBtn.addEventListener('click', function() {
      App.UI.hideVictoryModal();
    });
  }
  if(victoryStatsBtn) {
    victoryStatsBtn.addEventListener('click', function() {
      var jWrap = document.getElementById('victory-journey-wrap');
      var targetTab = (jWrap && !jWrap.classList.contains('hidden')) ? 'journey' : 'overview';
      App.UI.hideVictoryModal();
      Stats.open(targetTab);
    });
  }
  if(victoryNextDayBtn) {
    victoryNextDayBtn.addEventListener('click', function() {
      var target = victoryNextDayBtn.getAttribute('data-next-preset');
      App.UI.hideVictoryModal();
      if(target === 'stats') {
        Stats.open();
      } else if(target && App.Presets && App.Presets.apply) {
        App.Presets.apply(target);
        App.Presets.updateSelect();
        App.Session.reset();
      }
    });
  }

  /* BOLT Test Actions & Modal */
  var boltStartSettingsBtn = document.getElementById('btn-start-bolt-settings');
  if(boltStartSettingsBtn) {
    boltStartSettingsBtn.addEventListener('click', function() {
      if(App.Session.isActive()) return;
      App.Session.startBolt();
    });
  }
  var boltCalibrateBtn = document.getElementById('btn-bolt-calibrate');
  var boltStatsBtn     = document.getElementById('btn-bolt-stats');
  var boltCloseBtn     = document.getElementById('btn-bolt-close');
  if(boltCalibrateBtn) {
    boltCalibrateBtn.addEventListener('click', function() {
      if(App.Routines && App.Routines.clearActive) App.Routines.clearActive(true);
      if(App.Config.get('holdStartTime') === 0 && App.Config.get('holdIncrement') === 0) {
        App.Config.set('holdStartTime', 60);
        var hsEl = document.getElementById('cfg-hold-start');
        if(hsEl) hsEl.value = '60';
      }
      App.Config.set('holdMode', 'adaptive');
      var hmEl = document.getElementById('cfg-hold-mode');
      if(hmEl) hmEl.value = 'adaptive';
      App.Config.save();
      if(App.Config.updateAdaptiveUI) App.Config.updateAdaptiveUI();
      App.Presets.updateSelect();
      if(App.SettingsDrawer) App.SettingsDrawer.updateSummaryPill();
      App.UI.hideBoltModal();
      App.UI.render(STATES.IDLE);
    });
  }
  if(boltStatsBtn) {
    boltStatsBtn.addEventListener('click', function() {
      App.UI.hideBoltModal();
      Stats.open('holds');
    });
  }
  if(boltCloseBtn) {
    boltCloseBtn.addEventListener('click', function() {
      App.UI.hideBoltModal();
    });
  }

  if(vFeelingRow) {
    vFeelingRow.addEventListener('click', function(ev) {
      var btn = ev.target.closest ? ev.target.closest('.feeling-btn') : null;
      if(!btn) return;
      selectFeelingValue(Number(btn.getAttribute('data-feel')));
    });
  }

  if(victoryShareBtn && victoryOverlay) {
    victoryShareBtn.addEventListener('click', function() {
      var d = victoryOverlay._shareData || {};
      var bestSec = Math.round(d.sessionBest || 0);
      var bestStr = bestSec >= 60 ? (Math.floor(bestSec/60) + 'm ' + (bestSec%60) + 's') : (bestSec + 's');
      var retSec = Math.round(d.totalRetention || 0);
      var retStr = retSec >= 60 ? (Math.floor(retSec/60) + 'm ' + (retSec%60) + 's') : (retSec + 's');

      var text = '🌬️ Breathwork Session Completed!\n' +
                 '🏆 Archetype: ' + (d.archetype || 'Mindful Breath') + '\n' +
                 '⏱️ Peak Hold: ' + bestStr + (d.newRecord ? ' (🔥 New PB!)' : '') + '\n' +
                 '⌛ Total Retention: ' + retStr + '\n' +
                 '🔥 Streak: ' + (d.streak || 1) + ' Days\n' +
                 (d.flowScore ? ('⚡ Cadence Flow: ' + d.flowScore + '% Sync\n') : '') +
                 '\n#BreatheApp #Breathwork #Pranayama';

      if(navigator.share) {
        navigator.share({
          title: 'Breathe Session Recap',
          text: text
        }).catch(function() {});
      } else if(navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function() {
          if(copyToast) {
            copyToast.classList.remove('hidden');
            setTimeout(function() { copyToast.classList.add('hidden'); }, 2200);
          }
        });
      }
    });
  }

  /* Flow Cadence Touch / Pointer events */
  var circleWrap = document.getElementById('circle-wrapper');
  if(circleWrap) {
    circleWrap.addEventListener('pointerdown', function() {
      var st = App.Session.getState();
      if(st === STATES.BREATHING_IN || st === STATES.BREATHING_OUT) {
        App.Session.onFlowPointerDown();
      }
    });
    circleWrap.addEventListener('pointerup', function() {
      var st = App.Session.getState();
      if(st === STATES.BREATHING_IN || st === STATES.BREATHING_OUT) {
        App.Session.onFlowPointerUp();
      }
    });
    circleWrap.addEventListener('pointercancel', function() {
      var st = App.Session.getState();
      if(st === STATES.BREATHING_IN || st === STATES.BREATHING_OUT) {
        App.Session.onFlowPointerUp();
      }
    });
  }
  window.addEventListener('pointerup', function() {
    if(App.Session.isFlowTouchActive && App.Session.isFlowTouchActive()) {
      App.Session.onFlowPointerUp();
    }
  });
  window.addEventListener('pointercancel', function() {
    if(App.Session.isFlowTouchActive && App.Session.isFlowTouchActive()) {
      App.Session.onFlowPointerUp();
    }
  });
  window.addEventListener('blur', function() {
    if(App.Session.isFlowTouchActive && App.Session.isFlowTouchActive()) {
      App.Session.onFlowPointerUp();
    }
  });

  /* HOLD NOW & Urge-to-breathe buttons */
  var holdNowBtn = document.getElementById('hold-now-btn');
  if(holdNowBtn) {
    holdNowBtn.addEventListener('click', function() {
      App.Session.holdNow();
    });
  }
  document.getElementById('urge-btn').addEventListener('click', function() {
    App.Session.markUrge();
  });

  /* Auto-dim wake on any pointer activity */
  document.addEventListener('pointermove', function() { App.UI.pokeDim(); });
  document.addEventListener('pointerdown', function() { App.UI.pokeDim(); });

  /* Sleep mode: tap to peek elapsed time, button to end */
  document.getElementById('sleep-overlay').addEventListener('pointerdown', function() {
    App.UI.peekSleep();
  });
  document.getElementById('btn-end-sleep').addEventListener('click', function(ev) {
    ev.stopPropagation();
    App.Session.endSleep();
  });

  /* Zen mode peek handle */
  var zenTimeout = null;
  document.getElementById('zen-strip').addEventListener('click', function() {
    document.body.classList.add('zen-peek');
    clearTimeout(zenTimeout);
    zenTimeout = setTimeout(function() {
      document.body.classList.remove('zen-peek');
    }, 6000);
  });

  /* START / PAUSE / RESUME / END BOLT button */
  document.getElementById('btn-start').addEventListener('click', function() {
    if(App.SettingsDrawer && App.SettingsDrawer.isOpen()) App.SettingsDrawer.close();
    var st = App.Session.getState();
    if(st === STATES.IDLE || st === STATES.SESSION_COMPLETE) {
      App.Session.start();
    } else if(st === STATES.BOLT_HOLD) {
      App.Session.endBolt();
    } else if(st === STATES.PAUSED) {
      App.Session.resume();
    } else {
      App.Session.pause();
    }
  });

  /* FINISH & SAVE button */
  var finishBtn = document.getElementById('btn-finish');
  if(finishBtn) {
    finishBtn.addEventListener('click', function() {
      App.Session.finishAndSave();
    });
  }

  /* RESET button */
  document.getElementById('btn-reset').addEventListener('click', function() {
    App.Session.reset();
  });

  /* Circle tap — end hold / end BOLT / resume from pause */
  function circleActivate() {
    var st = App.Session.getState();
    if(st === STATES.HOLD) App.Session.endHold();
    else if(st === STATES.BOLT_HOLD) App.Session.endBolt();
    else if(st === STATES.PAUSED) App.Session.resume();
  }
  document.getElementById('circle-content').addEventListener('click', circleActivate);
  document.getElementById('circle-content').addEventListener('keydown', function(ev) {
    if(ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      ev.stopPropagation(); /* keep the global Space handler from double-acting */
      circleActivate();
    }
  });

  /* Global keyboard */
  function isAnyOverlayOpen() {
    var discOv = document.getElementById('disclaimer-overlay');
    if(discOv && !discOv.classList.contains('hidden')) return true;
    if(App.Guide && App.Guide.isOpen && App.Guide.isOpen()) return true;
    if(App.SettingsDrawer && App.SettingsDrawer.isOpen()) return true;
    if(Stats && Stats.isOpen()) return true;
    var boltOv = document.getElementById('bolt-overlay');
    if(boltOv && !boltOv.classList.contains('hidden')) return true;
    if(victoryOverlay && !victoryOverlay.classList.contains('hidden')) return true;
    var dlg = document.getElementById('app-confirm-dialog');
    if(dlg && dlg.open) return true;
    var qrDlg = document.getElementById('quick-reset-dialog');
    if(qrDlg && qrDlg.open) return true;
    return false;
  }

  document.addEventListener('keydown', function(ev) {
    var st = App.Session.getState();
    if(ev.key === 'Escape') {
      var dlg = document.getElementById('app-confirm-dialog');
      if(dlg && dlg.open) return;
      var qrDlg = document.getElementById('quick-reset-dialog');
      if(qrDlg && qrDlg.open) { App.QuickReset.close(); return; }
      var discOv = document.getElementById('disclaimer-overlay');
      if(discOv && !discOv.classList.contains('hidden')) {
        var discBtn = document.getElementById('dismiss-disclaimer');
        if(discBtn && !discBtn.disabled) discBtn.click();
        return;
      }
      if(App.Guide && App.Guide.isOpen && App.Guide.isOpen()) { App.Guide.close(true); return; }
      if(qsPopover && !qsPopover.classList.contains('hidden')) { qsPopover.classList.add('hidden'); return; }
      /* [BLE_HR_DISABLED] if(hrPop && !hrPop.classList.contains('hidden')) { hrPop.classList.add('hidden'); return; } */
      if(App.SettingsDrawer && App.SettingsDrawer.isOpen()) { App.SettingsDrawer.close(); return; }
      if(Stats.isOpen()) { Stats.close(); return; }
      var boltOv = document.getElementById('bolt-overlay');
      if(boltOv && !boltOv.classList.contains('hidden')) { App.UI.hideBoltModal(); return; }
      if(victoryOverlay && !victoryOverlay.classList.contains('hidden')) { App.UI.hideVictoryModal(); return; }
      if(st === STATES.FOCUSING) { App.Session.endFocus(false); return; }
      if(st !== STATES.IDLE) App.Session.reset();
      return;
    }
    if(App.Guide && App.Guide.isOpen && App.Guide.isOpen()) {
      if(ev.key === 'ArrowRight') { ev.preventDefault(); App.Guide.next(); }
      else if(ev.key === 'ArrowLeft') { ev.preventDefault(); App.Guide.prev(); }
      return;
    }
    if(isAnyOverlayOpen()) return;
    if(ev.target && (ev.target.id === 'dismiss-disclaimer' || ev.target.tagName === 'INPUT' ||
       ev.target.tagName === 'BUTTON' || ev.target.tagName === 'SELECT' ||
       ev.target.tagName === 'TEXTAREA' || ev.target.isContentEditable)) {
      return;
    }
    if(ev.key === ' ') {
      ev.preventDefault();
      if(st === STATES.IDLE || st === STATES.SESSION_COMPLETE) {
        if(!ev.repeat) App.Session.start();
      } else if(st === STATES.HOLD) {
        if(!ev.repeat) App.Session.endHold();
      } else if(st === STATES.BOLT_HOLD) {
        if(!ev.repeat) App.Session.endBolt();
      } else if(st === STATES.PAUSED) {
        if(!ev.repeat) App.Session.resume();
      } else if(st === STATES.SLEEPING) {
        if(!ev.repeat) App.UI.peekSleep();
      } else if(st === STATES.FOCUSING) {
        if(!ev.repeat) {
          if(App.Session.isFocusPaused()) App.Session.resumeFocus();
          else App.Session.pauseFocus();
        }
      } else if(st === STATES.BREATHING_IN || st === STATES.BREATHING_OUT) {
        if(App.Config.get('flowMode') === 'on') {
          if(ev.repeat) return;
          App.Session.onFlowPointerDown();
        } else if(!ev.repeat) {
          App.Session.pause();
        }
      } else if(st !== STATES.BOLT_PREP && !ev.repeat) {
        App.Session.pause();
      }
      return;
    }
    if(!ev.repeat && (ev.key === 'p' || ev.key === 'P')) {
      if(st === STATES.PAUSED) App.Session.resume();
      else if(App.Session.isActive()) App.Session.pause();
      return;
    }
    if(!ev.repeat && (ev.key === 'h' || ev.key === 'H')) {
      App.Session.holdNow();
      return;
    }
    if(!ev.repeat && (ev.key === 'f' || ev.key === 'F')) {
      App.Session.finishAndSave();
      return;
    }
  });
  document.addEventListener('keyup', function(ev) {
    if(App.Guide && App.Guide.isOpen && App.Guide.isOpen()) {
      if(ev.key === 'ArrowRight') { ev.preventDefault(); App.Guide.next(); }
      else if(ev.key === 'ArrowLeft') { ev.preventDefault(); App.Guide.prev(); }
      return;
    }
    if(isAnyOverlayOpen()) return;
    if(ev.key === ' ' && App.Config.get('flowMode') === 'on') {
      var st = App.Session.getState();
      if(st === STATES.BREATHING_IN || st === STATES.BREATHING_OUT) {
        App.Session.onFlowPointerUp();
      }
    }
  });

  /* Render initial IDLE state */
  App.UI.render(STATES.IDLE);

  /* Register service worker for PWA; announce updates & warm audio cache once active */
  if('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then(function(reg) {
      function watch(worker) {
        worker.addEventListener('statechange', function() {
          if(worker.state === 'installed' && navigator.serviceWorker.controller) {
            /* don't interrupt an active practice or sleep */
            var st = App.Session.getState();
            if(st === STATES.IDLE || st === STATES.SESSION_COMPLETE) {
              document.getElementById('update-toast').classList.remove('hidden');
            }
          }
        });
      }
      if(reg.installing) watch(reg.installing);
      reg.addEventListener('updatefound', function() { watch(reg.installing); });
    }).catch(function() {});
    if(navigator.serviceWorker.ready) {
      navigator.serviceWorker.ready.then(function() {
        if(App.Ambience && App.Ambience.earlyFetch) App.Ambience.earlyFetch(false);
      }).catch(function() {});
    }
    document.getElementById('btn-reload').addEventListener('click', function() {
      location.reload();
    });
  }
});
