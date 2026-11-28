const { useState, useEffect, useRef, useMemo } = React;

const {
  I18N,
  DISTRICT_DIRECTORY,
  TALUK_APMC_DIRECTORY,
  DEMO_APMC_MARKETS,
  ALL_COMMODITIES,
  buildMarketSeries,
  DIRECT_BUYERS,
  HARVEST_SQUADS,
  resolveCropBioPhysics,
  BACKHAUL_CATALOG
} = window.KISAN_DATA;

function evaluateCompatClient(incomingCrop, existingLoads = []) {
  const inc = resolveCropBioPhysics(incomingCrop);
  let score = 100;
  let hardConflict = false;
  const warnings = [];
  let stackingRule = inc.stackingNote;

  existingLoads.forEach((ex) => {
    const exBio = resolveCropBioPhysics(ex.cropType);
    if ((inc.ethyleneEmission === "HIGH" && exBio.ethyleneSensitivity === "HIGH") || (exBio.ethyleneEmission === "HIGH" && inc.ethyleneSensitivity === "HIGH")) {
      score -= 55;
      hardConflict = true;
      warnings.push(`Ethylene rot conflict: ${incomingCrop} cannot share micro-zone with ${ex.cropType}`);
    } else if (inc.ethyleneEmission === "HIGH" && exBio.ethyleneSensitivity === "MEDIUM") {
      score -= 15;
      warnings.push(`Ventilated partition needed between ${incomingCrop} & ${ex.cropType}`);
    }
    if (inc.crushTier === 1 && exBio.crushTier === 3) {
      score -= 5;
      stackingRule = `Place ${incomingCrop} (Tier-1 Soft) strictly ABOVE ${ex.cropType} (Tier-3 Floor)`;
    } else if (inc.crushTier === 3 && exBio.crushTier === 1) {
      score -= 5;
      stackingRule = `Load ${incomingCrop} (Tier-3 Heavy) on floor BELOW ${ex.cropType} (Tier-1 Soft)`;
    }
  });

  score = Math.max(0, Math.min(100, score));
  return {
    compatible: !hardConflict && score >= 50,
    score,
    ethyleneEmission: inc.ethyleneEmission,
    ethyleneSensitivity: inc.ethyleneSensitivity,
    crushTier: inc.crushTier,
    assignedMicroZone: inc.zone,
    stackingRule,
    auctionWindow: `${inc.auctionStart} - ${inc.auctionEnd} AM`,
    standbyEligible: inc.standbyEligible,
    warnings
  };
}

function formatTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return hhmm || "";
  const [hStr, mStr] = hhmm.split(":");
  let h = parseInt(hStr, 10);
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${String(h).padStart(2, "0")}:${mStr} ${ampm}`;
}

const VEHICLES = [
  {
    name: "Piaggio Ape",
    label: "Piaggio Ape 3W",
    tag: "Share-Auto",
    cap: 500,
    fare: 900,
    icon: "🛺"
  },
  {
    name: "Tata Ace",
    label: "Tata Ace",
    tag: "Mini-Truck",
    cap: 750,
    fare: 1800,
    icon: "🚐"
  },
  {
    name: "Bolero Pickup",
    label: "Bolero Pickup",
    tag: "Heavy Load",
    cap: 1500,
    fare: 2800,
    icon: "🚚"
  }
];

const PICKUP_SLOTS = [
  "05:30 AM - 07:30 AM",
  "08:00 AM - 10:00 AM",
  "04:00 PM - 06:00 PM"
];

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371.0;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function createSeedSandboxData(todayStr) {
  const trips = [
    {
      id: 101,
      vehicleType: "Piaggio Ape",
      maxCapacityKg: 500,
      slackBufferKg: 75,
      totalLoadedKg: 225,
      totalTripCost: 900,
      backhaulDiscountPool: 0,
      tripDate: todayStr,
      pickupSlot: "05:30 AM - 07:30 AM",
      targetMandi: "Yeshwanthpur APMC Market",
      apmcCode: "APMC-KA-BLR-01",
      originLat: 12.9522,
      originLng: 77.4036,
      auctionDeadlineTime: "08:00 AM",
      hardPickupCutoffTime: "06:42 AM",
      unifiedEntryQrCode: "APMC-QR-APMC-KA-BLR-01-T101",
      settlementState: "OPEN",
      soloFallbackConfirmed: false
    },
    {
      id: 102,
      vehicleType: "Tata Ace",
      maxCapacityKg: 750,
      slackBufferKg: 112,
      totalLoadedKg: 420,
      totalTripCost: 1800,
      backhaulDiscountPool: 0,
      tripDate: todayStr,
      pickupSlot: "05:30 AM - 07:30 AM",
      targetMandi: "Kolar APMC Market",
      apmcCode: "APMC-KA-KLR-01",
      originLat: 13.1862,
      originLng: 78.0156,
      auctionDeadlineTime: "08:00 AM",
      hardPickupCutoffTime: "06:30 AM",
      unifiedEntryQrCode: "APMC-QR-APMC-KA-KLR-01-T102",
      settlementState: "OPEN",
      soloFallbackConfirmed: false
    }
  ];

  const harvests = [
    {
      id: 501,
      farmerName: "Basavaraj Patil",
      phone: "9845011223",
      village: "Tavarekere",
      taluk: "Bengaluru South",
      district: "Bengaluru Urban",
      state: "Karnataka",
      cropType: "Tomato (Hybrid)",
      crateCount: 5,
      weightKg: 125,
      latitude: 12.9522,
      longitude: 77.4036,
      harvestDate: todayStr,
      pickupSlot: "05:30 AM - 07:30 AM",
      vehicleChoice: "Piaggio Ape",
      targetMandi: "Yeshwanthpur APMC Market",
      apmcCode: "APMC-KA-BLR-01",
      status: "POOLED",
      assignedTripId: 101,
      allocatedCost: 500,
      escrowLockedAmount: 500,
      settlementDelta: 0,
      settlementStatus: "ESCROW_LOCKED",
      microZone: "TOP_RACK_C",
      pickupOtp: "4821",
      apmcGatePassId: "GP-APMC-KA-BLR-01-4821",
      needsLoader: false
    },
    {
      id: 502,
      farmerName: "Lakshmi Narayana",
      phone: "9900122334",
      village: "Kengeri",
      taluk: "Bengaluru South",
      district: "Bengaluru Urban",
      state: "Karnataka",
      cropType: "Banana (Yelakki)",
      crateCount: 4,
      weightKg: 100,
      latitude: 12.921,
      longitude: 77.479,
      harvestDate: todayStr,
      pickupSlot: "05:30 AM - 07:30 AM",
      vehicleChoice: "Piaggio Ape",
      targetMandi: "Yeshwanthpur APMC Market",
      apmcCode: "APMC-KA-BLR-01",
      status: "POOLED",
      assignedTripId: 101,
      allocatedCost: 400,
      escrowLockedAmount: 400,
      settlementDelta: 0,
      settlementStatus: "ESCROW_LOCKED",
      microZone: "TOP_RACK_C",
      pickupOtp: "7319",
      apmcGatePassId: "GP-APMC-KA-BLR-01-7319",
      needsLoader: false
    },
    {
      id: 503,
      farmerName: "Venkateshappa R",
      phone: "9741088990",
      village: "Vemagal",
      taluk: "Kolar",
      district: "Kolar",
      state: "Karnataka",
      cropType: "Tomato (Hybrid)",
      crateCount: 16,
      weightKg: 420,
      latitude: 13.1862,
      longitude: 78.0156,
      harvestDate: todayStr,
      pickupSlot: "05:30 AM - 07:30 AM",
      vehicleChoice: "Tata Ace",
      targetMandi: "Kolar APMC Market",
      apmcCode: "APMC-KA-KLR-01",
      status: "SOLO_CONFIRMED",
      assignedTripId: 102,
      allocatedCost: 1800,
      escrowLockedAmount: 1800,
      settlementDelta: 0,
      settlementStatus: "ESCROW_LOCKED",
      microZone: "TOP_RACK_C",
      pickupOtp: "6194",
      apmcGatePassId: "GP-APMC-KA-KLR-01-6194",
      needsLoader: false
    },
    {
      id: 504,
      farmerName: "Nanjundappa (Standby)",
      phone: "9611223344",
      village: "Kaggalipura",
      taluk: "Bengaluru South",
      district: "Bengaluru Urban",
      state: "Karnataka",
      cropType: "Ragi (Finger Millet)",
      crateCount: 4,
      weightKg: 100,
      latitude: 12.88,
      longitude: 77.49,
      harvestDate: todayStr,
      pickupSlot: "05:30 AM - 07:30 AM",
      vehicleChoice: "Piaggio Ape",
      targetMandi: "Yeshwanthpur APMC Market",
      apmcCode: "APMC-KA-BLR-01",
      status: "STANDBY",
      standbyEligible: true,
      assignedTripId: null,
      allocatedCost: 210,
      escrowLockedAmount: 210,
      settlementStatus: "ESCROW_LOCKED",
      microZone: "FLOOR_ZONE_A",
      pickupOtp: "8842",
      apmcGatePassId: "GP-STANDBY-8842",
      needsLoader: false
    }
  ];

  const crates = [
    { id: 1, crateSerialCode: "RPC-BLR-0411", fpoOwner: "Kengeri FPO Crate Hub", assignedLotId: 501, farmerName: "Basavaraj Patil", crateQuantity: 5, custodyState: "TRUCK", upiHoldAmount: 250, holdStatus: "HELD" },
    { id: 2, crateSerialCode: "RPC-BLR-0412", fpoOwner: "Kengeri FPO Crate Hub", assignedLotId: 502, farmerName: "Lakshmi Narayana", crateQuantity: 4, custodyState: "FARM", upiHoldAmount: 200, holdStatus: "HELD" }
  ];

  const backhaulOrders = [
    { id: 1, tripId: 101, farmerName: "Basavaraj Patil", village: "Tavarekere", shopName: "Kisan Kendra Mandi Depot", itemName: "IFFCO Urea (45 kg Bag)", quantity: 2, itemCost: 532, backhaulFreightFee: 60, morningRebateCredit: 45, status: "DISPATCHED_ON_RETURN" }
  ];

  const ivrAlerts = [
    { id: 1, farmerName: "Basavaraj Patil", village: "Tavarekere", cropType: "Tomato (Hybrid)", laborerName: "Ramaiah (Feature Phone)", laborerPhone: "9880112233", radiusKm: 2.1, wageOffered: 350, shiftWindow: "06:00 AM - 10:00 AM", ivrStatus: "ACCEPTED_KEY_1", dtmfKeyPressed: "1" },
    { id: 2, farmerName: "Lakshmi Narayana", village: "Kengeri", cropType: "Banana (Yelakki)", laborerName: "Siddu M (Feature Phone)", laborerPhone: "9740556677", radiusKm: 3.4, wageOffered: 380, shiftWindow: "06:00 AM - 10:00 AM", ivrStatus: "RINGING", dtmfKeyPressed: "" }
  ];

  const fareAdjustments = [
    { id: 1, lotId: 501, tripId: 101, farmerName: "Basavaraj Patil", previousCost: 900, newCost: 500, deltaRefund: 400, reason: "SOLO_TO_POOLED", createdAt: `${todayStr} 05:12 AM` }
  ];

  const workers = [
    { id: 1, name: "Ramaiah K", phone: "9880112233", village: "Tavarekere", skills: "Tomato Picking,Beans Picking,Crate Loading", latitude: 12.928, longitude: 77.469, available: true, rating: 4.9, noShowCount: 0, penaltyBalance: 0 },
    { id: 2, name: "Mahadevamma S", phone: "9900445566", village: "Kengeri", skills: "Tomato Picking,Spinach Cutting,Grading", latitude: 12.9105, longitude: 77.482, available: true, rating: 4.95, noShowCount: 0, penaltyBalance: 0 },
    { id: 3, name: "Suresh Gowda", phone: "9740881122", village: "Kengeri", skills: "Ragi Cutting,Onion Bagging,Crate Loading", latitude: 12.9195, longitude: 77.495, available: true, rating: 4.8, noShowCount: 0, penaltyBalance: 0 },
    { id: 4, name: "Lakshmi Bai", phone: "9611778899", village: "Bidadi", skills: "Tomato Picking,Okra Picking,Banana Cutting", latitude: 12.905, longitude: 77.472, available: true, rating: 4.85, noShowCount: 0, penaltyBalance: 0 },
    { id: 5, name: "Kempegowda M", phone: "9844223311", village: "Kaggalipura", skills: "Ragi Cutting,Paddy Harvesting,Heavy Loading", latitude: 12.898, longitude: 77.501, available: true, rating: 4.75, noShowCount: 0, penaltyBalance: 0 }
  ];

  const squadRequests = [
    {
      request: {
        id: 201,
        farmerName: "Basavaraj Patil",
        farmerPhone: "9845011223",
        village: "Tavarekere",
        cropType: "Tomato (Hybrid)",
        volumeUnit: "CRATES",
        volumeAmount: 8,
        cratesEquivalent: 8,
        shiftDate: todayStr,
        shiftWindow: "06:00 AM - 10:00 AM (4 hrs)",
        workersNeeded: 2,
        payMode: "PER_CRATE",
        rateAmount: 18,
        latitude: 12.922,
        longitude: 77.475,
        status: "FILLED",
        chainedGroupId: null
      },
      assignments: [
        { id: 301, requestId: 201, workerId: 1, workerName: "Ramaiah K", workerPhone: "9880112233", distanceKm: 1.4, checkinOtp: "2410", checkoutOtp: "8821", checkedIn: true, checkedOut: false, cratesCompleted: 0, chainedShiftOrder: 1, status: "CHECKED_IN" },
        { id: 302, requestId: 201, workerId: 2, workerName: "Mahadevamma S", workerPhone: "9900445566", distanceKm: 1.9, checkinOtp: "5312", checkoutOtp: "9140", checkedIn: false, checkedOut: false, cratesCompleted: 0, chainedShiftOrder: 1, status: "ACCEPTED" }
      ]
    }
  ];

  const payouts = [
    { id: 1, recipientType: "WORKER", recipientName: "Ramaiah K", recipientPhone: "9880112233", referenceId: 301, amount: 440, upiRef: "UPI-SQ-48291", status: "SETTLED" }
  ];

  const smsNotifications = [
    { id: 1, recipientPhone: "9845011223", channel: "SMS", eventType: "POOL_UPDATED", messageBody: "Trip #101 converted SOLO->POOLED! Your share dropped from INR 900 to INR 500.", kannadaBody: "ಕಿಸಾನ್‌ಶೇರ್ ಪೂಲ್ ಅಪ್‌ಡೇಟ್: ಟ್ರಿಪ್ #101 ಪೂಲ್ ಆಗಿದೆ! ನಿಮ್ಮ ಬಾಡಿಗೆ ₹900 ರಿಂದ ₹500 ಕ್ಕೆ ಇಳಿದಿದೆ.", status: "SENT_GATEWAY_READY" },
    { id: 2, recipientPhone: "9880112233", channel: "WHATSAPP", eventType: "SQUAD_OFFERED", messageBody: "Shift Offered: 8 crates Tomato at Tavarekere (1.4 km). Check-in OTP: 2410", kannadaBody: "ಕೂಲಿ ಶಿಫ್ಟ್ ಆಹ್ವಾನ (1.4 km): ತಾವರೆಕೆರೆ ಟೊಮೇಟೊ ಕೊಯ್ಲು 8 ಕ್ರೇಟ್. OTP: 2410", status: "SENT_GATEWAY_READY" }
  ];

  const disputes = [];

  return {
    trips, harvests, crates, backhaulOrders, ivrAlerts,
    fareAdjustments, workers, squadRequests, payouts, smsNotifications, disputes,
    nextTripId: 103, nextLotId: 505, nextReqId: 202, nextAssignId: 303
  };
}

function formatCountdown(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}m ${String(rem).padStart(2, "0")}s`;
}

function startVoiceSearch(lang, onResult, onToast) {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Rec) {
    onToast && onToast("Voice input not supported in this browser — type crop name to search.");
    return;
  }
  const rec = new Rec();
  rec.lang = lang === "kn" ? "kn-IN" : "en-IN";
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.onresult = (ev) => {
    const transcript = ev.results[0][0].transcript || "";
    onResult(transcript);
    onToast && onToast(`Voice captured: "${transcript}"`);
  };
  rec.onerror = () => onToast && onToast("Voice capture cancelled or unavailable.");
  rec.start();
}

function VehicleIllustration({ type, active }) {
  const accent = active ? "#166534" : "#435449";
  const cargo = "#d4621f";
  if (type === "Piaggio Ape") {
    return (
      <svg width="56" height="32" viewBox="0 0 64 36" fill="none">
        <rect x="6" y="10" width="28" height="16" rx="2" fill={cargo} opacity="0.9" />
        <path d="M34 10H48L55 18V26H34V10Z" fill={accent} />
        <path d="M38 13H47L51 18H38V13Z" fill="#e6f4ec" />
        <circle cx="16" cy="28" r="5" fill="#142219" />
        <circle cx="16" cy="28" r="2" fill="#e2dcc9" />
        <circle cx="48" cy="28" r="5" fill="#142219" />
        <circle cx="48" cy="28" r="2" fill="#e2dcc9" />
      </svg>
    );
  }
  if (type === "Bolero Pickup") {
    return (
      <svg width="56" height="32" viewBox="0 0 64 36" fill="none">
        <rect x="4" y="11" width="32" height="15" rx="2" fill={cargo} opacity="0.92" />
        <path d="M36 9H52L58 18V26H36V9Z" fill={accent} />
        <path d="M39 12H50L54 18H39V12Z" fill="#e6f4ec" />
        <circle cx="14" cy="28" r="5.5" fill="#142219" />
        <circle cx="14" cy="28" r="2.2" fill="#e2dcc9" />
        <circle cx="49" cy="28" r="5.5" fill="#142219" />
        <circle cx="49" cy="28" r="2.2" fill="#e2dcc9" />
      </svg>
    );
  }
  return (
    <svg width="56" height="32" viewBox="0 0 64 36" fill="none">
      <rect x="5" y="9" width="31" height="17" rx="2" fill={cargo} opacity="0.9" />
      <path d="M36 8H51L56 17V26H36V8Z" fill={accent} />
      <path d="M39 11H49L52.5 17H39V11Z" fill="#e6f4ec" />
      <circle cx="15" cy="28" r="5" fill="#142219" />
      <circle cx="15" cy="28" r="2" fill="#e2dcc9" />
      <circle cx="48" cy="28" r="5" fill="#142219" />
      <circle cx="48" cy="28" r="2" fill="#e2dcc9" />
    </svg>
  );
}

function PriceSparkline({ points = [], positive = true }) {
  if (!points.length) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = Math.max(1, max - min);
  const w = 64;
  const h = 20;
  const coords = points
    .map((val, i) => {
      const x = (i / Math.max(1, points.length - 1)) * w;
      const y = h - 2 - ((val - min) / span) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      <polyline
        fill="none"
        stroke={positive ? "#166534" : "#b91c1c"}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

function speakText(text, onStart, onEnd) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return false;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "en-IN";
  utter.rate = 0.96;
  utter.onstart = () => onStart && onStart();
  utter.onend = () => onEnd && onEnd();
  utter.onerror = () => onEnd && onEnd();
  window.speechSynthesis.speak(utter);
  return true;
}

function DeterministicQr({ code }) {
  const cells = useMemo(() => {
    const size = 9;
    let seed = 2166136261;
    for (let i = 0; i < code.length; i++) {
      seed ^= code.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }
    const grid = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const isCorner =
          (r < 3 && c < 3) ||
          (r < 3 && c >= size - 3) ||
          (r >= size - 3 && c < 3);
        if (isCorner) {
          const border =
            r === 0 || c === 0 || r === size - 1 || c === size - 1 || r === 2 || c === 2 || r === size - 3 || c === size - 3;
          grid.push({ r, c, on: border || (r === 1 && c === 1) || (r === 1 && c === size - 2) || (r === size - 2 && c === 1) });
        } else {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          grid.push({ r, c, on: (seed & 1) === 1 });
        }
      }
    }
    return grid;
  }, [code]);

  return (
    <svg width="78" height="78" viewBox="0 0 9 9" style={{ background: "#fff", padding: "5px", borderRadius: "10px", border: "1px solid #d5ceb8" }}>
      {cells.map((cell, idx) =>
        cell.on ? <rect key={idx} x={cell.c} y={cell.r} width="0.92" height="0.92" fill="#142219" rx="0.12" /> : null
      )}
    </svg>
  );
}

function LoadBayVisualizer({ maxCap, existingRiders = [], yourWeight = 0, yourName = "Your Load" }) {
  const existingTotal = existingRiders.reduce((acc, r) => acc + r.weightKg, 0);
  const freeKg = Math.max(0, maxCap - existingTotal - yourWeight);
  const usedPct = Math.min(100, Math.round(((existingTotal + yourWeight) / maxCap) * 100));

  return (
    <div className="load-bay-box">
      <div className="d-flex justify-content-between align-items-center mb-2">
        <span className="small fw-bold text-uppercase" style={{ letterSpacing: "0.04em", color: "var(--ink-secondary)" }}>
          Cargo Bed Split-Load Bay ({maxCap} kg max)
        </span>
        <span className="badge rounded-pill" style={{ background: "var(--emerald-soft)", color: "var(--emerald)" }}>
          {usedPct}% Filled • {freeKg} kg free
        </span>
      </div>

      <div className="load-bay-track">
        {existingRiders.map((r, i) => {
          const pct = Math.max(6, (r.weightKg / maxCap) * 100);
          return (
            <div
              key={r.id || i}
              className="load-seg load-seg-existing"
              style={{ width: `${pct}%` }}
              title={`${r.farmerName} (${r.village}): ${r.weightKg} kg`}
            >
              {r.farmerName.split(" ")[0]} {r.weightKg}kg
            </div>
          );
        })}
        {yourWeight > 0 && (
          <div
            className="load-seg load-seg-yours"
            style={{ width: `${Math.min(100 - (existingTotal / maxCap) * 100, Math.max(8, (yourWeight / maxCap) * 100))}%` }}
            title={`${yourName}: ${yourWeight} kg`}
          >
            You {yourWeight}kg
          </div>
        )}
      </div>

      <div className="d-flex flex-wrap gap-3 mt-2 small text-muted">
        <span><span style={{ display: "inline-block", width: 10, height: 10, background: "#1b4332", borderRadius: 2, marginRight: 5 }}></span>Co-Farmers ({existingTotal} kg)</span>
        {yourWeight > 0 && (
          <span><span style={{ display: "inline-block", width: 10, height: 10, background: "#d4621f", borderRadius: 2, marginRight: 5 }}></span>Your Crates ({yourWeight} kg)</span>
        )}
        <span><span style={{ display: "inline-block", width: 10, height: 10, background: "#e5decb", border: "1px solid #bdb49c", borderRadius: 2, marginRight: 5 }}></span>Free Space ({freeKg} kg)</span>
      </div>
    </div>
  );
}

function GatePassModal({ lot, onClose, onCopyMessage }) {
  if (!lot) return null;
  const [speaking, setSpeaking] = useState(false);

  const handleVoiceRead = () => {
    const msg = `KisanShare e-NAM Gate Pass for ${lot.farmerName}. ${lot.weightKg} kilograms of ${lot.cropType} booked on ${lot.vehicleChoice} to ${lot.targetMandi}. Your allocated share is ${lot.allocatedCost} rupees. Driver pickup OTP is ${lot.pickupOtp.split("").join(" ")}.`;
    speakText(msg, () => setSpeaking(true), () => setSpeaking(false));
  };

  const handleCopyWhatsApp = () => {
    const summary = [
      `🌾 *KisanShare e-NAM Gate Pass*`,
      `Farmer: ${lot.farmerName} (${lot.village})`,
      `Mandi: ${lot.targetMandi} (${lot.apmcCode})`,
      `Load: ${lot.cropType} — ${lot.crateCount} crates (${lot.weightKg} kg)`,
      `Vehicle: ${lot.vehicleChoice} | ${lot.harvestDate} (${lot.pickupSlot})`,
      `Split-Load Fare: ₹${lot.allocatedCost}`,
      `Pickup OTP: *${lot.pickupOtp}*`,
      `Gate Pass ID: ${lot.apmcGatePassId}`
    ].join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(summary);
    }
    onCopyMessage && onCopyMessage("WhatsApp Gate Pass summary copied to clipboard!");
  };

  return (
    <div className="ticket-modal-backdrop" onClick={onClose}>
      <div className="gate-pass-ticket" onClick={(e) => e.stopPropagation()}>
        <div className="ticket-header d-flex justify-content-between align-items-start">
          <div>
            <div className="small text-uppercase fw-bold" style={{ color: "#86efac", letterSpacing: "0.08em" }}>
              e-NAM APMC Digital Gate Pass
            </div>
            <h4 className="mb-0 mt-1 fw-bold">{lot.targetMandi}</h4>
            <div className="small opacity-75 font-mono">{lot.apmcCode}</div>
          </div>
          <div className="d-flex flex-column align-items-end gap-1">
            <span className="badge bg-warning text-dark fw-bold">{lot.status}</span>
            <button type="button" className={`btn-voice no-print ${speaking ? "speaking" : ""}`} onClick={handleVoiceRead}>
              🔊 {speaking ? "Speaking..." : "Listen"}
            </button>
          </div>
        </div>

        <div className="p-4">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <div className="agri-label mb-1">Gate Pass ID</div>
              <div className="font-mono fw-bold fs-6">{lot.apmcGatePassId}</div>
              <div className="small text-muted mt-1">Farmer: <strong>{lot.farmerName}</strong> ({lot.village})</div>
            </div>
            <DeterministicQr code={lot.apmcGatePassId || "GP-APMC-0000"} />
          </div>

          <div className="row g-2 p-3 rounded-3 mb-3" style={{ background: "var(--bg-subtle)" }}>
            <div className="col-6">
              <div className="agri-label mb-0">Commodity</div>
              <div className="fw-bold">{lot.cropType}</div>
            </div>
            <div className="col-6">
              <div className="agri-label mb-0">Payload</div>
              <div className="fw-bold">{lot.crateCount} crates ({lot.weightKg} kg)</div>
            </div>
            <div className="col-6">
              <div className="agri-label mb-0">Vehicle & Slot</div>
              <div className="small fw-semibold">{lot.vehicleChoice} • {lot.pickupSlot}</div>
            </div>
            <div className="col-6">
              <div className="agri-label mb-0">Allocated Share</div>
              <div className="fw-bold text-success font-mono fs-5">₹{lot.allocatedCost}</div>
            </div>
          </div>
        </div>

        <div className="ticket-divider"></div>

        <div className="p-4 d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div>
            <div className="agri-label mb-1">Driver Pickup OTP</div>
            <div className="font-mono fw-bold fs-2" style={{ color: "var(--saffron)", letterSpacing: "0.14em" }}>
              {lot.pickupOtp}
            </div>
          </div>
          <div className="d-flex flex-wrap gap-2 no-print">
            <button type="button" className="btn-agri-outline py-2 px-3 small" onClick={handleCopyWhatsApp}>
              📋 Copy Pass
            </button>
            <button type="button" className="btn-agri-outline py-2 px-3 small" onClick={() => window.print()}>
              🖨️ Print
            </button>
            <button type="button" className="btn-agri-primary py-2 px-3" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function BrokerageChart({ points = [], positive = true }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  if (!points.length) return null;

  const w = 640;
  const h = 235;
  const padX = 16;
  const padTop = 18;
  const padBottom = 38;
  const plotH = h - padTop - padBottom;

  const prices = points.map((p) => p.price);
  const minP = Math.min(...points.map((p) => p.low));
  const maxP = Math.max(...points.map((p) => p.high));
  const span = Math.max(10, maxP - minP);
  const maxVol = Math.max(...points.map((p) => p.volumeTons || 50));

  const getX = (i) => padX + (i / Math.max(1, points.length - 1)) * (w - padX * 2);
  const getY = (val) => padTop + plotH - ((val - minP) / span) * plotH;

  const linePts = points.map((p, i) => `${getX(i).toFixed(1)},${getY(p.price).toFixed(1)}`).join(" ");
  const areaPts = `${getX(0).toFixed(1)},${(padTop + plotH).toFixed(1)} ${linePts} ${getX(points.length - 1).toFixed(1)},${(padTop + plotH).toFixed(1)}`;

  const stroke = positive ? "#166534" : "#b91c1c";
  const fillGradId = positive ? "gradUp" : "gradDown";
  const activePt = hoverIdx !== null ? points[hoverIdx] : points[points.length - 1];
  const activeX = hoverIdx !== null ? getX(hoverIdx) : getX(points.length - 1);
  const activeY = getY(activePt.price);

  return (
    <div className="chart-surface">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2 px-1">
        <div className="small">
          <span className="badge bg-dark font-mono me-2">{activePt.label}</span>
          <span className="text-muted">O:</span> <strong className="font-mono">₹{activePt.open}</strong>{" "}
          <span className="text-muted ms-2">H:</span> <strong className="font-mono text-success">₹{activePt.high}</strong>{" "}
          <span className="text-muted ms-2">L:</span> <strong className="font-mono text-danger">₹{activePt.low}</strong>{" "}
          <span className="text-muted ms-2">Modal:</span> <strong className="font-mono">₹{activePt.price}/qtl</strong>
        </div>
        <div className="small text-muted font-mono">
          Vol: <strong>{activePt.volumeTons} T</strong> • ₹{(activePt.price / 100).toFixed(2)}/kg
        </div>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        style={{ width: "100%", height: "auto", display: "block", cursor: "crosshair" }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="gradUp" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#166534" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#166534" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id="gradDown" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#b91c1c" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#b91c1c" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0.2, 0.5, 0.8].map((r, i) => {
          const y = padTop + plotH * r;
          return <line key={i} x1={padX} x2={w - padX} y1={y} y2={y} stroke="#e2dcc9" strokeDasharray="4 4" />;
        })}

        {points.map((p, i) => {
          const x = getX(i);
          const barH = Math.max(4, ((p.volumeTons || 50) / maxVol) * 28);
          return (
            <rect
              key={`v-${i}`}
              x={x - 5}
              y={h - barH - 14}
              width="10"
              height={barH}
              rx="2"
              fill={positive ? "#bbf7d0" : "#fecaca"}
            />
          );
        })}

        <polygon points={areaPts} fill={`url(#${fillGradId})`} />
        <polyline fill="none" stroke={stroke} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" points={linePts} />

        <line x1={activeX} x2={activeX} y1={padTop} y2={padTop + plotH} stroke="#64748b" strokeDasharray="3 3" />
        <circle cx={activeX} cy={activeY} r="5.5" fill={stroke} stroke="#fff" strokeWidth="2" />

        {points.map((p, i) => {
          const x = getX(i);
          const sliceW = (w - padX * 2) / Math.max(1, points.length);
          return (
            <g key={`h-${i}`} onMouseEnter={() => setHoverIdx(i)}>
              <rect x={x - sliceW / 2} y={0} width={sliceW} height={h} fill="transparent" />
              {(i === 0 || i === points.length - 1 || i % Math.ceil(points.length / 6) === 0) && (
                <text x={x} y={h - 2} textAnchor="middle" fontSize="10" fill="#64748b" fontFamily="JetBrains Mono, monospace">
                  {p.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function BrokerageMarketView({
  rates,
  selectedCrop,
  onSelectCrop,
  selectedDistrict,
  mandiName,
  lang,
  onJumpToTransport,
  onJumpToBuyers
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [catFilter, setCatFilter] = useState("ALL");
  const [timeframe, setTimeframe] = useState("1W");
  const [liveFeed, setLiveFeed] = useState(true);
  const [tickOffsets, setTickOffsets] = useState({});
  const [watchlist, setWatchlist] = useState(["Tomato (Hybrid)", "Beans (French)", "Onion (Red)", "Drumstick (Nuggekai)"]);

  useEffect(() => {
    if (!liveFeed) return;
    const timer = setInterval(() => {
      setTickOffsets((prev) => {
        const next = { ...prev };
        rates.slice(0, 12).forEach((r) => {
          const step = Math.round((Math.random() - 0.48) * 35);
          next[r.item] = Math.max(-120, Math.min(120, (next[r.item] || 0) + step));
        });
        return next;
      });
    }, 2600);
    return () => clearInterval(timer);
  }, [liveFeed, rates]);

  const enrichedRates = useMemo(
    () =>
      rates.map((r) => {
        const delta = tickOffsets[r.item] || 0;
        const liveModal = Math.max(450, r.modal + delta);
        const liveDeltaPct = Number((r.deltaPct + (delta / Math.max(1, r.modal)) * 100).toFixed(2));
        return { ...r, liveModal, liveDeltaPct };
      }),
    [rates, tickOffsets]
  );

  const visibleWatchlist = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return enrichedRates.filter((r) => {
      const matchesCat =
        catFilter === "ALL" ||
        (catFilter === "WATCH" ? watchlist.includes(r.item) : r.category === catFilter);
      const matchesQ = !q || r.item.toLowerCase().includes(q) || (r.kn && r.kn.includes(q));
      return matchesCat && matchesQ;
    });
  }, [enrichedRates, searchTerm, catFilter, watchlist]);

  const activeItem = enrichedRates.find((r) => r.item === selectedCrop) || enrichedRates[0];
  const seriesMap = useMemo(() => buildMarketSeries({ ...activeItem, modal: activeItem.liveModal }), [activeItem.item, activeItem.liveModal]);
  const activeSeries = seriesMap[timeframe] || seriesMap["1W"];
  const periodLow = Math.min(...activeSeries.map((p) => p.low));
  const periodHigh = Math.max(...activeSeries.map((p) => p.high));
  const isUp = activeItem.liveDeltaPct >= 0;

  const toggleWatch = (itemName, e) => {
    e.stopPropagation();
    setWatchlist((prev) =>
      prev.includes(itemName) ? prev.filter((x) => x !== itemName) : [...prev, itemName]
    );
  };

  return (
    <section>
      {/* LIVE BROKERAGE TICKER TAPE */}
      <div className="ticker-bar">
        <button
          type="button"
          className={`btn btn-sm rounded-pill px-3 fw-bold ${liveFeed ? "btn-success" : "btn-secondary"}`}
          onClick={() => setLiveFeed(!liveFeed)}
        >
          {liveFeed ? "● LIVE FEED" : "❚❚ PAUSED"}
        </button>
        <div className="ticker-stream">
          {enrichedRates.slice(0, 10).map((r) => {
            const up = r.liveDeltaPct >= 0;
            return (
              <div key={r.item} className="ticker-chip" onClick={() => onSelectCrop(r.item)}>
                <span className="fw-bold">{r.item.split(" ")[0].toUpperCase()}</span>
                <span className="font-mono">₹{(r.liveModal / 100).toFixed(2)}/kg</span>
                <span className="font-mono" style={{ color: up ? "#4ade80" : "#f87171" }}>
                  {up ? "▲" : "▼"}{Math.abs(r.liveDeltaPct)}%
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="brokerage-grid">
        {/* LEFT PANE: SEARCH & WATCHLIST */}
        <div className="agri-card">
          <div className="agri-card-header flex-column align-items-stretch gap-2">
            <div className="d-flex justify-content-between align-items-center">
              <span className="fw-bold">📈 Vegetable Exchange Watchlist</span>
              <span className="badge bg-dark font-mono">{visibleWatchlist.length} Listed</span>
            </div>
            <div className="d-flex gap-1">
              <input
                type="search"
                className="agri-input py-2 small"
                placeholder="Search vegetable (e.g. Tomato, Beans, ಟೊಮ್ಯಾಟೋ)..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              <button
                type="button"
                className="btn-agri-outline py-1 px-2 small"
                title={lang === "kn" ? "ಕನ್ನಡ ಧ್ವನಿ ಹುಡುಕಾಟ" : "Voice Search"}
                onClick={() => startVoiceSearch(lang, (txt) => setSearchTerm(txt))}
              >
                🎤
              </button>
            </div>
            <div className="d-flex flex-wrap gap-1">
              {[
                { key: "ALL", lbl: "All" },
                { key: "WATCH", lbl: `⭐ Watch (${watchlist.length})` },
                { key: "Vegetable", lbl: "Vegetables" },
                { key: "Fruit", lbl: "Fruits" },
                { key: "Crop", lbl: "Grains" }
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`btn btn-sm rounded-pill ${catFilter === tab.key ? "btn-success" : "btn-outline-secondary"}`}
                  style={{ fontSize: "0.73rem" }}
                  onClick={() => setCatFilter(tab.key)}
                >
                  {tab.lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="watchlist-scroll">
            {visibleWatchlist.length === 0 ? (
              <div className="p-4 text-center text-muted small">No matching vegetables found.</div>
            ) : (
              visibleWatchlist.map((r) => {
                const active = r.item === activeItem.item;
                const up = r.liveDeltaPct >= 0;
                const starred = watchlist.includes(r.item);
                return (
                  <button
                    key={r.item}
                    type="button"
                    className={`watchlist-item ${active ? "active" : ""}`}
                    onClick={() => onSelectCrop(r.item)}
                  >
                    <div>
                      <div className="d-flex align-items-center gap-2">
                        <span onClick={(e) => toggleWatch(r.item, e)} title="Toggle Watchlist" style={{ cursor: "pointer" }}>
                          {starred ? "⭐" : "☆"}
                        </span>
                        <span className="fw-bold small">{r.item}</span>
                      </div>
                      <div className="text-muted ms-4" style={{ fontSize: "0.72rem" }}>
                        {lang === "kn" && r.kn ? `${r.kn} • ` : r.kn ? `${r.kn} • ` : ""}{r.category}
                      </div>
                    </div>
                    <div className="text-end">
                      <div className="font-mono fw-bold small">₹{(r.liveModal / 100).toFixed(2)}/kg</div>
                      <div className={`font-mono ${up ? "text-success" : "text-danger"}`} style={{ fontSize: "0.72rem", fontWeight: 700 }}>
                        {up ? "▲" : "▼"} {Math.abs(r.liveDeltaPct)}% (₹{r.liveModal})
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT PANE: BROKERAGE TERMINAL CHART */}
        <div className="agri-card">
          <div className="agri-card-header flex-wrap">
            <div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <h4 className="mb-0 fw-bold">{activeItem.item}</h4>
                {activeItem.kn && <span className="badge bg-light text-dark border">{activeItem.kn}</span>}
                <span className="badge bg-success bg-opacity-10 text-success border border-success-subtle">{selectedDistrict} • {mandiName}</span>
              </div>
              <div className="d-flex align-items-baseline gap-3 mt-1">
                <span className="font-mono fw-bold fs-2">₹{(activeItem.liveModal / 100).toFixed(2)}<span className="fs-6 text-muted">/kg</span></span>
                <span className="font-mono text-muted">₹{activeItem.liveModal}/quintal</span>
                <span className={`trend-pill ${isUp ? "trend-up" : "trend-down"}`}>
                  {isUp ? "▲" : "▼"} {Math.abs(activeItem.liveDeltaPct)}% Today
                </span>
              </div>
            </div>

            <div className="tf-bar">
              {["1D", "1W", "1M", "1Y", "5Y"].map((tf) => (
                <button
                  key={tf}
                  type="button"
                  className={`tf-btn ${timeframe === tf ? "active" : ""}`}
                  onClick={() => setTimeframe(tf)}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <div className="agri-card-body">
            <BrokerageChart points={activeSeries} positive={isUp} />

            <div className="row g-2 my-3">
              <div className="col-sm-3 col-6">
                <div className="p-2 px-3 rounded-3 border bg-light">
                  <div className="agri-label mb-0">{timeframe} Low</div>
                  <div className="font-mono fw-bold text-danger">₹{periodLow}</div>
                </div>
              </div>
              <div className="col-sm-3 col-6">
                <div className="p-2 px-3 rounded-3 border bg-light">
                  <div className="agri-label mb-0">{timeframe} High</div>
                  <div className="font-mono fw-bold text-success">₹{periodHigh}</div>
                </div>
              </div>
              <div className="col-sm-3 col-6">
                <div className="p-2 px-3 rounded-3 border bg-light">
                  <div className="agri-label mb-0">Mandi Bid / Ask</div>
                  <div className="font-mono fw-bold">₹{activeItem.min} / ₹{activeItem.max}</div>
                </div>
              </div>
              <div className="col-sm-3 col-6">
                <div className="p-2 px-3 rounded-3 border bg-light">
                  <div className="agri-label mb-0">Direct Buyer Est.</div>
                  <div className="font-mono fw-bold text-success">₹{((activeItem.liveModal * 0.98) / 100).toFixed(2)}/kg</div>
                </div>
              </div>
            </div>

            <div className="d-flex flex-wrap gap-2">
              <button type="button" className="btn-agri-primary flex-grow-1" onClick={onJumpToTransport}>
                🚛 Book Split-Load Transport for {activeItem.item.split(" ")[0]} →
              </button>
              <button type="button" className="btn-agri-saffron flex-grow-1" onClick={onJumpToBuyers}>
                🤝 Check Direct Land Buyers (₹0 Travel Cost) →
              </button>
            </div>

            <div className="mt-3 p-2 px-3 rounded-3 small border" style={{ background: activeItem.liveDeltaPct >= 0 ? "var(--emerald-soft)" : "var(--gold-soft)" }}>
              💡 <strong>Best-Day-to-Sell Hint:</strong>{" "}
              {activeItem.liveDeltaPct >= 0
                ? `${activeItem.item} modal price is up +${Math.abs(activeItem.liveDeltaPct)}% (${Math.round(((activeItem.liveModal - periodLow) / Math.max(1, periodLow)) * 100)}% above ${timeframe} low ₹${periodLow}) — strong selling window today.`
                : `${activeItem.item} dipped ${activeItem.liveDeltaPct}% today. Consider holding non-perishables or locking a Direct Farm Buyer at fixed ₹/kg.`}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function DirectBuyersView({
  rates,
  cropType,
  onSelectCrop,
  weightKg,
  onChangeWeight,
  pooledTransportEst,
  user,
  selectedTaluk,
  lang,
  onShowToast
}) {
  const [lockedContract, setLockedContract] = useState(null);
  const activeRate = rates.find((r) => r.item === cropType) || rates[0];
  const mandiGross = Math.round((Number(weightKg) / 100) * activeRate.modal);
  const mandiNetAfterTransport = Math.max(0, mandiGross - pooledTransportEst);

  const handleLockBuyer = (buyer, fixedPerKg, totalDirectPayout) => {
    const dealId = `DIR-UPI-${1000 + Math.floor(Math.random() * 9000)}`;
    setLockedContract({
      dealId,
      buyerName: buyer.name,
      buyerType: buyer.type,
      cropType,
      weightKg,
      fixedPerKg,
      totalDirectPayout,
      pickupWindow: buyer.pickupWindow,
      paymentMode: buyer.paymentMode,
      farmLocation: `${user.village}, ${selectedTaluk}`
    });
    onShowToast(`Direct Farm-Gate Deal ${dealId} locked with ${buyer.name}!`);
  };

  return (
    <section>
      {/* HEADER & BENCHMARK COMPARISON */}
      <div className="agri-card mb-3">
        <div className="agri-card-header flex-wrap">
          <div>
            <h5 className="mb-0 fw-bold">🤝 Direct Buyers From Land (Fixed ₹/kg • ₹0 Travel Cost • Direct Money)</h5>
            <div className="small text-muted">
              Buyers come to your farm gate with digital weighing scales, cover 100% of pickup transport, and pay fixed ₹/kg via instant UPI/Bank transfer.
            </div>
          </div>
          <span className="badge bg-success px-3 py-2">0% Mandi Commission • Travel Included</span>
        </div>

        <div className="agri-card-body">
          <div className="row g-3 align-items-end">
            <div className="col-md-4">
              <label className="agri-label">Select Harvest Crop</label>
              <select className="agri-select" value={cropType} onChange={(e) => onSelectCrop(e.target.value)}>
                {rates.map((r) => (
                  <option key={r.item} value={r.item}>
                    {lang === "kn" && r.kn ? `${r.kn} — ${r.item}` : r.item} (Mandi ₹{(r.modal / 100).toFixed(2)}/kg)
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-3">
              <label className="agri-label">Quantity on Land (kg)</label>
              <input
                type="number"
                min="25"
                max="3000"
                className="agri-input font-mono fw-bold"
                value={weightKg}
                onChange={(e) => onChangeWeight(Math.max(25, Number(e.target.value) || 25))}
              />
            </div>
            <div className="col-md-5">
              <div className="p-2 px-3 rounded-3 border d-flex justify-content-between align-items-center" style={{ background: "var(--bg-subtle)" }}>
                <div>
                  <div className="agri-label mb-0">APMC Mandi Net Benchmark</div>
                  <div className="small text-muted">Gross ₹{mandiGross} − Split Freight ₹{pooledTransportEst}</div>
                </div>
                <div className="font-mono fw-bold fs-5">₹{mandiNetAfterTransport.toLocaleString("en-IN")}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {lockedContract && (
        <div className="alert alert-success border-2 border-success shadow-sm rounded-4 p-3 mb-3">
          <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
            <div>
              <div className="small fw-bold text-uppercase text-success">✅ Direct Farm-Gate Contract Locked</div>
              <h5 className="fw-bold mb-1">{lockedContract.buyerName} — <span className="font-mono">{lockedContract.dealId}</span></h5>
              <div className="small">
                <strong>{lockedContract.weightKg} kg {lockedContract.cropType}</strong> @{" "}
                <strong className="font-mono">₹{lockedContract.fixedPerKg}/kg</strong> (Travel Cost: ₹0) •{" "}
                Pickup: <strong>{lockedContract.pickupWindow}</strong> at {lockedContract.farmLocation}
              </div>
              <div className="small mt-1">
                Direct Money Guarantee: <strong className="font-mono fs-5 text-success">₹{lockedContract.totalDirectPayout.toLocaleString("en-IN")}</strong> ({lockedContract.paymentMode})
              </div>
            </div>
            <button type="button" className="btn btn-sm btn-outline-success" onClick={() => setLockedContract(null)}>
              Dismiss Slip
            </button>
          </div>
        </div>
      )}

      {/* BUYERS GRID */}
      <div className="row g-3">
        {DIRECT_BUYERS.map((buyer) => {
          const fixedPerKg = Number(((activeRate.modal / 100) * buyer.priceFactor).toFixed(2));
          const totalDirectPayout = Math.round(fixedPerKg * Number(weightKg));
          const diffVsMandi = totalDirectPayout - mandiNetAfterTransport;
          const meetsMin = Number(weightKg) >= buyer.minKg;

          return (
            <div key={buyer.id} className="col-md-6">
              <div className="buyer-card">
                <div>
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                    <div>
                      <span className="badge bg-success bg-opacity-10 text-success border border-success-subtle mb-1">
                        ✓ Verified {buyer.type}
                      </span>
                      <h5 className="fw-bold mb-0">{lang === "kn" ? buyer.knName : buyer.name}</h5>
                      <div className="small text-muted">📍 {buyer.distanceKm} km from {user.village} • ⭐ {buyer.rating}</div>
                    </div>
                    <div className="text-end">
                      <div className="agri-label mb-0">Fixed Offer</div>
                      <div className="font-mono fw-bold fs-4 text-success">₹{fixedPerKg}/kg</div>
                    </div>
                  </div>

                  <div className="row g-2 my-3 p-2 rounded-3" style={{ background: "var(--bg-subtle)" }}>
                    <div className="col-6">
                      <div style={{ fontSize: "0.7rem", fontWeight: 700 }} className="text-muted">TRAVEL & PICKUP FEE</div>
                      <div className="fw-bold text-success small">₹0 (Included by Buyer)</div>
                    </div>
                    <div className="col-6">
                      <div style={{ fontSize: "0.7rem", fontWeight: 700 }} className="text-muted">DIRECT MONEY MODE</div>
                      <div className="fw-semibold small">{buyer.paymentMode}</div>
                    </div>
                    <div className="col-6">
                      <div style={{ fontSize: "0.7rem", fontWeight: 700 }} className="text-muted">FARM PICKUP WINDOW</div>
                      <div className="small">{buyer.pickupWindow}</div>
                    </div>
                    <div className="col-6">
                      <div style={{ fontSize: "0.7rem", fontWeight: 700 }} className="text-muted">MIN LOT REQUIREMENT</div>
                      <div className="small font-mono">{buyer.minKg} kg {meetsMin ? "✅" : `(Need +${buyer.minKg - weightKg} kg)`}</div>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="d-flex justify-content-between align-items-center mb-2 p-2 px-3 rounded-3" style={{ background: "var(--emerald-soft)", border: "1px solid #95d5b2" }}>
                    <div>
                      <div className="small fw-bold text-success">Direct Cash in Hand ({weightKg} kg)</div>
                      <div style={{ fontSize: "0.74rem" }} className={diffVsMandi >= 0 ? "text-success fw-semibold" : "text-muted"}>
                        {diffVsMandi >= 0
                          ? `₹${diffVsMandi.toLocaleString("en-IN")} MORE than APMC net after freight!`
                          : `₹${Math.abs(diffVsMandi).toLocaleString("en-IN")} vs APMC net (Zero travel hassle)`}
                      </div>
                    </div>
                    <div className="font-mono fw-bold fs-4 text-success">₹{totalDirectPayout.toLocaleString("en-IN")}</div>
                  </div>

                  <button
                    type="button"
                    className="btn-agri-primary w-100"
                    disabled={!meetsMin}
                    onClick={() => handleLockBuyer(buyer, fixedPerKg, totalDirectPayout)}
                  >
                    {meetsMin
                      ? `🤝 Lock Fixed ₹${fixedPerKg}/kg & Book Farm Pickup`
                      : `Increase Load to ${buyer.minKg} kg to Unlock`}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function HarvestSquadsView({
  crateCount,
  cropType,
  pickupDate,
  user,
  selectedTaluk,
  lang,
  onShowToast,
  ivrAlerts,
  onDispatchIvr,
  onTriggerIvrDtmf,
  workers,
  squadRequests,
  payouts,
  onCreateSquadRequest,
  onCheckInWorker,
  onCheckOutWorker,
  onMarkNoShow
}) {
  const [payMode, setPayMode] = useState("PER_CRATE"); // "PER_CRATE" | "PER_HOUR"
  const [volUnit, setVolUnit] = useState("CRATES"); // "CRATES" | "QUINTALS" | "ACRES"
  const [volAmount, setVolAmount] = useState(crateCount);
  const [workersNeeded, setWorkersNeeded] = useState(2);
  const [rateAmount, setRateAmount] = useState(18);
  const [shiftChoice, setShiftChoice] = useState("06:00 AM - 10:00 AM (4 hrs)");
  const [ivrPhone, setIvrPhone] = useState("9980445566");
  const [ivrWorkerName, setIvrWorkerName] = useState("Mallikarjuna (No Smartphone)");
  const [otpInputs, setOtpInputs] = useState({});
  const [cratesDoneInputs, setCratesDoneInputs] = useState({});

  return (
    <section className="d-flex flex-column gap-4">
      {/* SQUAD REQUEST BUILDER + 5KM GEO-MATCH + CHAINED SHIFTS */}
      <div className="agri-card">
        <div className="agri-card-header flex-wrap">
          <div>
            <h5 className="mb-0 fw-bold">👷 On-Demand Harvest Labor Squads (5 km Geo-Match + Chained Shifts)</h5>
            <div className="small text-muted">
              Post crates, quintals, or acres for a 4-hour shift. Nearby workers within 5 km accept via SMS/OTP; adjacent farms auto-chain into consecutive shifts.
            </div>
          </div>
          <div className="segmented-tabs">
            <button
              type="button"
              className={`segmented-tab ${payMode === "PER_CRATE" ? "active" : ""}`}
              onClick={() => { setPayMode("PER_CRATE"); setRateAmount(18); }}
            >
              Per-Crate (₹18)
            </button>
            <button
              type="button"
              className={`segmented-tab ${payMode === "PER_HOUR" ? "active" : ""}`}
              onClick={() => { setPayMode("PER_HOUR"); setRateAmount(110); }}
            >
              Per-Hour (₹110/hr)
            </button>
          </div>
        </div>

        <div className="agri-card-body">
          <div className="row g-2 align-items-end mb-3">
            <div className="col-md-2 col-6">
              <label className="agri-label">Unit</label>
              <select className="agri-select" value={volUnit} onChange={(e) => setVolUnit(e.target.value)}>
                <option value="CRATES">Crates</option>
                <option value="QUINTALS">Quintals</option>
                <option value="ACRES">Acres</option>
              </select>
            </div>
            <div className="col-md-2 col-6">
              <label className="agri-label">Volume</label>
              <input type="number" min="1" className="agri-input font-mono fw-bold" value={volAmount} onChange={(e) => setVolAmount(Number(e.target.value) || 1)} />
            </div>
            <div className="col-md-3">
              <label className="agri-label">4-Hour Window</label>
              <select className="agri-select" value={shiftChoice} onChange={(e) => setShiftChoice(e.target.value)}>
                <option value="06:00 AM - 10:00 AM (4 hrs)">06:00 AM - 10:00 AM (4 hrs)</option>
                <option value="10:30 AM - 02:30 PM (4 hrs)">10:30 AM - 02:30 PM (4 hrs)</option>
                <option value="02:00 PM - 06:00 PM (4 hrs)">02:00 PM - 06:00 PM (4 hrs)</option>
              </select>
            </div>
            <div className="col-md-2 col-6">
              <label className="agri-label">Workers Needed</label>
              <input type="number" min="1" max="6" className="agri-input font-mono" value={workersNeeded} onChange={(e) => setWorkersNeeded(Math.max(1, Number(e.target.value) || 1))} />
            </div>
            <div className="col-md-3 col-6">
              <button
                type="button"
                className="btn-agri-primary w-100"
                onClick={() =>
                  onCreateSquadRequest({
                    cropType,
                    volumeUnit: volUnit,
                    volumeAmount: volAmount,
                    shiftDate: pickupDate,
                    shiftWindow: shiftChoice,
                    workersNeeded,
                    payMode,
                    rateAmount
                  })
                }
              >
                📲 Post & Geo-Match (5 km)
              </button>
            </div>
          </div>

          <div className="sms-preview-box">
            <div style={{ color: "#86efac", fontWeight: 700, marginBottom: 3 }}>📲 SMS BROADCAST TO WORKERS WITHIN 5 KM:</div>
            "KisanShare Shift: {user.fullName} ({user.village}, {selectedTaluk}) needs {workersNeeded} workers on {pickupDate} ({shiftChoice}) for {volAmount} {volUnit} {cropType} @ ₹{rateAmount}/{payMode === "PER_CRATE" ? "crate" : "hr"}."
          </div>
        </div>
      </div>

      {/* ACTIVE SQUAD REQUESTS, OTP ATTENDANCE & PAYOUTS */}
      <div className="agri-card">
        <div className="agri-card-header flex-wrap">
          <span className="fw-bold">✅ Active Squad Assignments, OTP Check-In/Out & No-Show Guard</span>
          <span className="badge bg-success font-mono">{squadRequests.length} Requests</span>
        </div>
        <div className="agri-card-body d-flex flex-column gap-3">
          {squadRequests.map(({ request, assignments }) => (
            <div key={request.id} className="p-3 rounded-3 border bg-white">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                <div>
                  <span className="badge bg-dark font-mono me-2">REQ #{request.id}</span>
                  <strong>{request.farmerName}</strong> ({request.village}) • {request.cratesEquivalent} crates {request.cropType} • {request.shiftWindow}
                </div>
                <div className="d-flex gap-2">
                  {request.chainedGroupId && <span className="badge bg-info text-dark">⛓️ Chained Shift ({request.chainedGroupId})</span>}
                  <span className="badge bg-success">{request.status}</span>
                </div>
              </div>

              <div className="table-responsive">
                <table className="table table-sm align-middle mb-0 small">
                  <thead className="table-light">
                    <tr>
                      <th>Worker (5 km Match)</th>
                      <th>Shift Order</th>
                      <th>Check-In / Out OTP</th>
                      <th>Crates Done</th>
                      <th>Status</th>
                      <th className="text-end">Attendance & Reliability</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignments.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <strong>{a.workerName}</strong> ({a.distanceKm} km)
                          <div className="font-mono text-muted">{a.workerPhone}</div>
                        </td>
                        <td><span className="badge bg-light text-dark border">Shift #{a.chainedShiftOrder}</span></td>
                        <td className="font-mono">
                          In: <strong className="text-primary">{a.checkinOtp}</strong> • Out: <strong className="text-success">{a.checkoutOtp}</strong>
                        </td>
                        <td>
                          <input
                            type="number"
                            min="1"
                            className="agri-input py-0 px-2 small font-mono"
                            style={{ width: "68px" }}
                            value={cratesDoneInputs[a.id] ?? request.cratesEquivalent}
                            onChange={(e) => setCratesDoneInputs({ ...cratesDoneInputs, [a.id]: Number(e.target.value) || 1 })}
                          />
                        </td>
                        <td>
                          <span className={`badge ${a.status === "COMPLETED" ? "bg-success" : a.status === "CHECKED_IN" ? "bg-primary" : a.status === "NO_SHOW" ? "bg-danger" : "bg-warning text-dark"}`}>
                            {a.status}
                          </span>
                        </td>
                        <td className="text-end">
                          <div className="d-inline-flex align-items-center gap-1 flex-wrap justify-content-end">
                            {!a.checkedIn && a.status !== "NO_SHOW" && (
                              <>
                                <input
                                  type="text"
                                  placeholder="OTP"
                                  className="agri-input py-0 px-1 small font-mono"
                                  style={{ width: "58px" }}
                                  value={otpInputs[`in-${a.id}`] ?? a.checkinOtp}
                                  onChange={(e) => setOtpInputs({ ...otpInputs, [`in-${a.id}`]: e.target.value })}
                                />
                                <button type="button" className="btn btn-sm btn-outline-primary py-0 px-2" onClick={() => onCheckInWorker(a.id, otpInputs[`in-${a.id}`] ?? a.checkinOtp)}>
                                  OTP In
                                </button>
                              </>
                            )}
                            {a.checkedIn && !a.checkedOut && a.status !== "NO_SHOW" && (
                              <>
                                <input
                                  type="text"
                                  placeholder="OTP"
                                  className="agri-input py-0 px-1 small font-mono"
                                  style={{ width: "58px" }}
                                  value={otpInputs[`out-${a.id}`] ?? a.checkoutOtp}
                                  onChange={(e) => setOtpInputs({ ...otpInputs, [`out-${a.id}`]: e.target.value })}
                                />
                                <button
                                  type="button"
                                  className="btn btn-sm btn-success py-0 px-2"
                                  onClick={() => onCheckOutWorker(a.id, otpInputs[`out-${a.id}`] ?? a.checkoutOtp, cratesDoneInputs[a.id] ?? request.cratesEquivalent)}
                                >
                                  OTP Out & Pay
                                </button>
                              </>
                            )}
                            {a.status !== "COMPLETED" && a.status !== "NO_SHOW" && (
                              <button type="button" className="btn btn-sm btn-outline-danger py-0 px-2" onClick={() => onMarkNoShow(a.id)}>
                                No-Show (-₹150)
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* WORKER PROFILES + TRANSPARENT PAYOUT RECEIPTS */}
      <div className="row g-3">
        <div className="col-lg-7">
          <div className="agri-card h-100">
            <div className="agri-card-header">
              <span className="fw-bold">🧑‍🌾 Local Worker Profiles (Skills, Rating & Reliability)</span>
            </div>
            <div className="table-responsive">
              <table className="table table-sm align-middle mb-0 small">
                <thead className="table-light">
                  <tr>
                    <th>Worker & Village</th>
                    <th>Skills</th>
                    <th>Rating</th>
                    <th>Penalties</th>
                  </tr>
                </thead>
                <tbody>
                  {workers.map((w) => (
                    <tr key={w.id}>
                      <td><strong>{w.name}</strong><div className="text-muted">{w.village} • {w.phone}</div></td>
                      <td>{w.skills}</td>
                      <td><span className="badge bg-success">★ {w.rating}</span></td>
                      <td className="font-mono">{w.noShowCount > 0 ? <span className="text-danger">{w.noShowCount} (₹{w.penaltyBalance})</span> : "0 Clean"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="agri-card h-100">
            <div className="agri-card-header">
              <span className="fw-bold">💸 Digital UPI Payout Receipts</span>
            </div>
            <div className="table-responsive">
              <table className="table table-sm align-middle mb-0 small">
                <thead className="table-light">
                  <tr>
                    <th>Recipient</th>
                    <th>UPI Ref</th>
                    <th className="text-end">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {payouts.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.recipientName}</strong><div className="text-muted">{p.recipientType}</div></td>
                      <td><code>{p.upiRef}</code></td>
                      <td className="text-end font-mono fw-bold text-success">₹{p.amount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* MODULE 7: ZERO-SMARTPHONE FEATURE-PHONE IVR DISPATCH */}
      <div className="agri-card">
        <div className="agri-card-header flex-wrap">
          <div>
            <h5 className="mb-0 fw-bold">📞 Zero-Smartphone Feature-Phone IVR Voice Dispatch (Exotel/Twilio Webhook)</h5>
            <div className="small text-muted">
              Daily-wage laborers on ₹1,200 feature phones receive an automated Kannada/regional voice call — Press 1 to accept shift, Press 2 to decline.
            </div>
          </div>
          <span className="badge bg-dark font-mono">DTMF Webhook Active</span>
        </div>
        <div className="agri-card-body">
          <div className="row g-2 align-items-end mb-3">
            <div className="col-md-4">
              <label className="agri-label">Laborer Name</label>
              <input type="text" className="agri-input" value={ivrWorkerName} onChange={(e) => setIvrWorkerName(e.target.value)} />
            </div>
            <div className="col-md-4">
              <label className="agri-label">Feature-Phone Number</label>
              <input type="text" className="agri-input font-mono" value={ivrPhone} onChange={(e) => setIvrPhone(e.target.value)} />
            </div>
            <div className="col-md-4">
              <button
                type="button"
                className="btn-agri-saffron w-100"
                onClick={() => onDispatchIvr({ laborerName: ivrWorkerName, laborerPhone: ivrPhone, shiftWindow: shiftChoice })}
              >
                📞 Trigger Regional Voice Call
              </button>
            </div>
          </div>

          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0 small">
              <thead className="table-light">
                <tr>
                  <th>Laborer & Phone</th>
                  <th>Job Prompt</th>
                  <th>Radius & Wage</th>
                  <th>IVR Call Status</th>
                  <th className="text-end">Simulate Keypad Press</th>
                </tr>
              </thead>
              <tbody>
                {ivrAlerts.map((al) => (
                  <tr key={al.id}>
                    <td><strong>{al.laborerName}</strong><div className="font-mono text-muted">{al.laborerPhone}</div></td>
                    <td>{al.cropType} • {al.village} ({al.shiftWindow})</td>
                    <td>{al.radiusKm} km • <strong className="font-mono text-success">₹{al.wageOffered}</strong></td>
                    <td>
                      <span className={`badge ${al.ivrStatus === "ACCEPTED_KEY_1" ? "bg-success" : al.ivrStatus === "RINGING" ? "bg-warning text-dark" : "bg-danger"}`}>
                        {al.ivrStatus}
                      </span>
                    </td>
                    <td className="text-end">
                      <div className="btn-group btn-group-sm">
                        <button type="button" className="btn btn-outline-success" onClick={() => onTriggerIvrDtmf(al.id, "1")}>
                          Press 1 (Accept)
                        </button>
                        <button type="button" className="btn btn-outline-danger" onClick={() => onTriggerIvrDtmf(al.id, "2")}>
                          Press 2 (Decline)
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}

function SmartOpsView({
  trips,
  harvests,
  crates,
  backhaulOrders,
  fareAdjustments,
  smsNotifications,
  disputes,
  impactStats,
  onOrderBackhaul,
  onReserveCrates,
  onAdvanceCrate,
  onRebalanceLot,
  user
}) {
  const [selectedTripId, setSelectedTripId] = useState(trips[0] ? trips[0].id : 101);
  const [backhaulItemId, setBackhaulItemId] = useState(BACKHAUL_CATALOG[0].id);
  const [crateQty, setCrateQty] = useState(6);
  const [rebalanceLotId, setRebalanceLotId] = useState(() => {
    const firstPooled = harvests.find((h) => h.status === "POOLED");
    return firstPooled ? firstPooled.id : (harvests[0] ? harvests[0].id : 501);
  });
  const [actualDawnKg, setActualDawnKg] = useState(50);

  const CUSTODY_STEPS = ["HUB", "FARM", "TRUCK", "MANDI_AGENT", "RETURN_HUB"];
  const selectedItem = BACKHAUL_CATALOG.find((i) => i.id === backhaulItemId) || BACKHAUL_CATALOG[0];
  const standbyLots = harvests.filter((h) => h.status === "STANDBY" || h.status === "POOLED_BACKFILL");

  return (
    <section className="d-flex flex-column gap-4">
      {/* FPO ADMIN IMPACT DASHBOARD */}
      <div className="agri-card">
        <div className="agri-card-header flex-wrap">
          <div>
            <h5 className="mb-0 fw-bold">🌍 FPO & Agri-Cluster Impact Dashboard</h5>
            <div className="small text-muted">Live aggregate savings across Karnataka clusters (Trips Avoided, Freight Saved, CO₂ Reduced & Rural Employment)</div>
          </div>
          <span className="badge bg-success px-3 py-2">Spring Boot + MySQL Audited</span>
        </div>
        <div className="agri-card-body">
          <div className="kpi-strip mb-0">
            <div className="kpi-tile">
              <div>
                <div className="agri-label mb-1">Solo Trips Avoided</div>
                <div className="fs-3 fw-bold font-display text-success">{impactStats.tripsAvoided}</div>
              </div>
              <div className="kpi-icon" style={{ background: "var(--emerald-soft)" }}>🚛</div>
            </div>
            <div className="kpi-tile">
              <div>
                <div className="agri-label mb-1">Total Freight Saved</div>
                <div className="fs-3 fw-bold font-display font-mono text-success">₹{Number(impactStats.totalRupeesSaved || 0).toLocaleString("en-IN")}</div>
              </div>
              <div className="kpi-icon" style={{ background: "var(--saffron-soft)" }}>💰</div>
            </div>
            <div className="kpi-tile">
              <div>
                <div className="agri-label mb-1">CO₂ Emissions Saved</div>
                <div className="fs-3 fw-bold font-display font-mono">{impactStats.co2SavedKg} kg</div>
              </div>
              <div className="kpi-icon" style={{ background: "#ecfeff", color: "#0e7490" }}>🌿</div>
            </div>
            <div className="kpi-tile">
              <div>
                <div className="agri-label mb-1">Worker-Hours Employed</div>
                <div className="fs-3 fw-bold font-display font-mono">{impactStats.workerHoursEmployed} hrs</div>
              </div>
              <div className="kpi-icon" style={{ background: "var(--gold-soft)" }}>👷</div>
            </div>
          </div>
        </div>
      </div>

      {/* MODULE 3: EMPTY-BACKHAUL INPUT DELIVERY */}
      <div className="agri-card">
        <div className="agri-card-header flex-wrap">
          <div>
            <h5 className="mb-0 fw-bold">🔄 Empty-Backhaul Input Delivery (65% Discount Reverse Logistics)</h5>
            <div className="small text-muted">
              Return-trip mini-trucks carry Urea, Certified Seeds & Empty Crates back from Mandi town — splitting rebates to lower morning farmers' freight.
            </div>
          </div>
          <span className="badge bg-success px-3 py-2">Saves 65% vs Auto-Rickshaw</span>
        </div>
        <div className="agri-card-body">
          <div className="row g-2 align-items-end mb-3">
            <div className="col-md-4">
              <label className="agri-label">Returning Trip</label>
              <select className="agri-select" value={selectedTripId} onChange={(e) => setSelectedTripId(Number(e.target.value))}>
                {trips.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    Trip #{tr.id} ({tr.vehicleType} returning from {tr.targetMandi})
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-5">
              <label className="agri-label">Agri-Input Item Near Mandi</label>
              <select className="agri-select" value={backhaulItemId} onChange={(e) => setBackhaulItemId(e.target.value)}>
                {BACKHAUL_CATALOG.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.item} — Backhaul Fee ₹{item.backhaulFee} (vs ₹{item.normalFreight})
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-3">
              <button
                type="button"
                className="btn-agri-primary w-100"
                onClick={() => onOrderBackhaul(selectedTripId, selectedItem)}
              >
                + Book Backhaul (Rebates ₹{selectedItem.rebateToMorningPool})
              </button>
            </div>
          </div>

          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0 small">
              <thead className="table-light">
                <tr>
                  <th>Trip</th>
                  <th>Shop & Input Item</th>
                  <th>Farmer & Village</th>
                  <th>Backhaul Fee</th>
                  <th>Morning Pool Rebate</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {backhaulOrders.map((bo) => (
                  <tr key={bo.id}>
                    <td className="font-mono fw-bold">#{bo.tripId}</td>
                    <td><strong>{bo.itemName}</strong><div className="text-muted">{bo.shopName}</div></td>
                    <td>{bo.farmerName} ({bo.village})</td>
                    <td className="font-mono fw-bold">₹{bo.backhaulFreightFee}</td>
                    <td className="font-mono fw-bold text-success">-₹{bo.morningRebateCredit} off morning fare</td>
                    <td><span className="badge bg-success">{bo.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* MODULE 4: RETURNABLE PLASTIC CRATE (RPC) ESCROW LEDGER */}
      <div className="agri-card">
        <div className="agri-card-header flex-wrap">
          <div>
            <h5 className="mb-0 fw-bold">📦 Returnable Plastic Crate (RPC) Custody & UPI Escrow Ledger</h5>
            <div className="small text-muted">
              Eliminate 15% gunny-sack bruising & crate theft. Track serialized FPO crates via Hub → Farm → Truck → Mandi Agent → Return Hub.
            </div>
          </div>
          <div className="d-flex align-items-center gap-2">
            <input
              type="number"
              min="2"
              max="30"
              className="agri-input py-1 px-2 small font-mono"
              style={{ width: "80px" }}
              value={crateQty}
              onChange={(e) => setCrateQty(Math.max(2, Number(e.target.value) || 2))}
            />
            <button type="button" className="btn-agri-saffron py-1 px-3 small" onClick={() => onReserveCrates(crateQty)}>
              + Reserve {crateQty} RPC Crates (₹{crateQty * 50} Hold)
            </button>
          </div>
        </div>
        <div className="table-responsive">
          <table className="table align-middle mb-0 small">
            <thead className="table-light">
              <tr>
                <th>Serial Code</th>
                <th>Farmer & FPO Hub</th>
                <th>Qty</th>
                <th>Custody State Machine</th>
                <th>UPI Hold</th>
                <th className="text-end">Scan Next Checkpoint</th>
              </tr>
            </thead>
            <tbody>
              {crates.map((c) => {
                const idx = CUSTODY_STEPS.indexOf(c.custodyState);
                return (
                  <tr key={c.id}>
                    <td><code className="fw-bold">{c.crateSerialCode}</code></td>
                    <td><strong>{c.farmerName}</strong><div className="text-muted">{c.fpoOwner}</div></td>
                    <td className="font-mono fw-bold">{c.crateQuantity}</td>
                    <td>
                      <div className="d-flex flex-wrap gap-1">
                        {CUSTODY_STEPS.map((st, sIdx) => (
                          <span
                            key={st}
                            className={`badge ${sIdx === idx ? "bg-success" : sIdx < idx ? "bg-secondary" : "bg-light text-muted border"}`}
                            style={{ fontSize: "0.66rem" }}
                          >
                            {st}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className="font-mono fw-bold">₹{c.upiHoldAmount}</span>{" "}
                      <span className={`badge ${c.holdStatus === "REFUNDED" ? "bg-success" : "bg-warning text-dark"}`}>
                        {c.holdStatus}
                      </span>
                    </td>
                    <td className="text-end">
                      <button
                        type="button"
                        className="btn-agri-outline py-1 px-2 small"
                        disabled={c.custodyState === "RETURN_HUB"}
                        onClick={() => onAdvanceCrate(c.id)}
                      >
                        {c.custodyState === "RETURN_HUB" ? "✓ Returned & Refunded" : "Advance Custody →"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODULE 5: GHOST-BOOKING & DYNAMIC STANDBY BACKFILL */}
      <div className="agri-card">
        <div className="agri-card-header flex-wrap">
          <div>
            <h5 className="mb-0 fw-bold">⚡ Ghost-Booking & Dawn Harvest-Yield Rebalance Engine</h5>
            <div className="small text-muted">
              15% elastic slack buffer + automatic backfill: if overnight rain cuts a farmer's ripe crates at 5 AM, Standby non-urgent crops (Ragi/Onion) fill the void at 30% discount!
            </div>
          </div>
          <span className="badge bg-dark font-mono">{standbyLots.length} Standby / Backfilled</span>
        </div>
        <div className="agri-card-body">
          <div className="row g-2 align-items-end mb-3 p-3 rounded-3" style={{ background: "var(--saffron-soft)", border: "1px solid #f3c7a7" }}>
            <div className="col-md-5">
              <label className="agri-label">Pooled Farmer Lot Experiencing Dawn Under-Harvest</label>
              <select className="agri-select" value={rebalanceLotId} onChange={(e) => setRebalanceLotId(Number(e.target.value))}>
                {harvests.filter((h) => h.assignedTripId != null).map((h) => (
                  <option key={h.id} value={h.id}>
                    Lot #{h.id}: {h.farmerName} — {h.cropType} ({h.weightKg} kg on Trip #{h.assignedTripId})
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-3">
              <label className="agri-label">Actual Dawn Harvest (kg)</label>
              <input
                type="number"
                min="25"
                max="500"
                className="agri-input font-mono fw-bold"
                value={actualDawnKg}
                onChange={(e) => setActualDawnKg(Math.max(25, Number(e.target.value) || 25))}
              />
            </div>
            <div className="col-md-4">
              <button type="button" className="btn-agri-saffron w-100" onClick={() => onRebalanceLot(rebalanceLotId, actualDawnKg)}>
                ⚡ Trigger Dawn Rebalance & Auto-Backfill
              </button>
            </div>
          </div>

          <div className="small fw-bold mb-2">Standby Queue & Backfilled Lots (30% Discount Tier)</div>
          <div className="d-flex flex-wrap gap-2">
            {standbyLots.length === 0 ? (
              <span className="small text-muted">No standby lots queued yet. Opt into Standby Discount Tier from Farmer Dispatch!</span>
            ) : (
              standbyLots.map((sl) => (
                <div key={sl.id} className="p-2 px-3 rounded-3 border bg-white small">
                  <strong>{sl.farmerName}</strong> ({sl.village}) • {sl.cropType} {sl.weightKg} kg •{" "}
                  <span className={`badge ${sl.status === "POOLED_BACKFILL" ? "bg-success" : "bg-warning text-dark"}`}>
                    {sl.status}
                  </span>{" "}
                  • Share: <strong className="font-mono text-success">₹{sl.allocatedCost}</strong>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* IMMUTABLE FARE ADJUSTMENTS LEDGER & SMS STREAM */}
      <div className="row g-3">
        <div className="col-lg-6">
          <div className="agri-card h-100">
            <div className="agri-card-header">
              <span className="fw-bold">📒 Immutable Fare Adjustment & Wallet Savings Ledger</span>
            </div>
            <div className="table-responsive">
              <table className="table table-sm align-middle mb-0 small">
                <thead className="table-light">
                  <tr>
                    <th>Farmer & Lot</th>
                    <th>Reason</th>
                    <th>Prev → New</th>
                    <th className="text-end">Delta Refund</th>
                  </tr>
                </thead>
                <tbody>
                  {fareAdjustments.map((adj) => (
                    <tr key={adj.id}>
                      <td><strong>{adj.farmerName}</strong><div className="text-muted">Lot #{adj.lotId} • Trip #{adj.tripId}</div></td>
                      <td><span className="badge bg-secondary">{adj.reason}</span></td>
                      <td className="font-mono">₹{adj.previousCost} → ₹{adj.newCost}</td>
                      <td className={`text-end font-mono fw-bold ${adj.deltaRefund >= 0 ? "text-success" : "text-danger"}`}>
                        {adj.deltaRefund >= 0 ? `+₹${adj.deltaRefund}` : `-₹${Math.abs(adj.deltaRefund)}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="col-lg-6">
          <div className="agri-card h-100">
            <div className="agri-card-header">
              <span className="fw-bold">📲 SMS / WhatsApp / IVR Alert Stream</span>
            </div>
            <div className="table-responsive" style={{ maxHeight: "260px", overflowY: "auto" }}>
              <table className="table table-sm align-middle mb-0 small">
                <thead className="table-light">
                  <tr>
                    <th>Channel & Event</th>
                    <th>Recipient</th>
                    <th>Message</th>
                  </tr>
                </thead>
                <tbody>
                  {smsNotifications.map((n) => (
                    <tr key={n.id}>
                      <td><span className="badge bg-dark">{n.channel}</span> <div style={{ fontSize: "0.68rem" }} className="text-muted">{n.eventType}</div></td>
                      <td className="font-mono">{n.recipientPhone}</td>
                      <td>
                        <div>{n.messageBody}</div>
                        <div className="text-success mt-1" style={{ fontSize: "0.73rem" }}>
                          🇮🇳 {n.kannadaBody || "ಕಿಸಾನ್‌ಶೇರ್ ಸೂಚನೆ: ನಿಮ್ಮ ಸಾಗಣೆ ಮತ್ತು ಶಿಫ್ಟ್ ವಿವರಗಳು ನವೀಕರಿಸಲ್ಪಟ್ಟಿವೆ."}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {disputes.length > 0 && (
        <div className="agri-card">
          <div className="agri-card-header">
            <span className="fw-bold">📸 Weight & Load Dispute Tickets ({disputes.length})</span>
          </div>
          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0 small">
              <thead className="table-light">
                <tr>
                  <th>Farmer & Lot</th>
                  <th>Reason</th>
                  <th>Claimed vs Weighbridge</th>
                  <th>Photo Evidence</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {disputes.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.farmerName}</strong> (Lot #{d.lotId})</td>
                    <td>{d.reason}</td>
                    <td className="font-mono">{d.claimedWeightKg} kg vs {d.weighbridgeWeightKg} kg</td>
                    <td>{d.photoDataUrl ? <img src={d.photoDataUrl} alt="Evidence" style={{ height: 34, borderRadius: 6 }} /> : "Attached"}</td>
                    <td><span className="badge bg-warning text-dark">{d.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

function App() {
  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);
  const [lang, setLang] = useState("en");
  const t = I18N[lang];

  const [apiMode, setApiMode] = useState("checking"); // "live" | "sandbox" | "checking"
  const sandboxRef = useRef(createSeedSandboxData(todayStr));

  const [user, setUser] = useState(null);
  const [activeRole, setActiveRole] = useState("farmer");
  const [authMode, setAuthMode] = useState("signin");
  const [authError, setAuthError] = useState("");
  const [authForm, setAuthForm] = useState({
    fullName: "",
    phone: "",
    password: "",
    state: "Karnataka",
    district: "Bengaluru Urban",
    taluk: "Bengaluru South",
    village: "Kengeri"
  });

  const [selectedDistrict, setSelectedDistrict] = useState("Bengaluru Urban");
  const [selectedTaluk, setSelectedTaluk] = useState("Bengaluru South");
  const [selectedMandi, setSelectedMandi] = useState(TALUK_APMC_DIRECTORY["Bengaluru South"].mandiName);
  const [pickupDate, setPickupDate] = useState(todayStr);
  const [pickupSlot, setPickupSlot] = useState(PICKUP_SLOTS[0]);
  const [isCustomSlot, setIsCustomSlot] = useState(false);
  const [customStartTime, setCustomStartTime] = useState("06:15");
  const [customEndTime, setCustomEndTime] = useState("08:15");
  const [vehicleChoice, setVehicleChoice] = useState("Piaggio Ape");
  const [cropType, setCropType] = useState("Tomato (Hybrid)");
  const [crateCount, setCrateCount] = useState(8);
  const [weightKg, setWeightKg] = useState(200);
  const [needsLoader, setNeedsLoader] = useState(false);

  const [farmCoords, setFarmCoords] = useState({
    lat: TALUK_APMC_DIRECTORY["Bengaluru South"].defaultFarmLat,
    lng: TALUK_APMC_DIRECTORY["Bengaluru South"].defaultFarmLng
  });

  const [isSearching, setIsSearching] = useState(false);
  const [isBooking, setIsBooking] = useState(false);
  const [searchResult, setSearchResult] = useState(null);
  const [trips, setTrips] = useState([]);
  const [harvests, setHarvests] = useState([]);
  const [crates, setCrates] = useState([]);
  const [backhaulOrders, setBackhaulOrders] = useState([]);
  const [ivrAlerts, setIvrAlerts] = useState([]);
  const [fareAdjustments, setFareAdjustments] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [squadRequests, setSquadRequests] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [smsNotifications, setSmsNotifications] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [volumeUnit, setVolumeUnit] = useState("CRATES"); // "CRATES" | "QUINTALS"
  const [disputeLot, setDisputeLot] = useState(null);
  const [disputeReason, setDisputeReason] = useState("Weight mismatch at mandi weighbridge");
  const [disputePhoto, setDisputePhoto] = useState("");
  const [activeTicket, setActiveTicket] = useState(null);
  const [verifiedOtps, setVerifiedOtps] = useState({});
  const [toastMsg, setToastMsg] = useState("");
  const [sunlightMode, setSunlightMode] = useState(false);
  const [simExtraKg, setSimExtraKg] = useState(150);
  const [speakingMatch, setSpeakingMatch] = useState(false);
  const [lotSearch, setLotSearch] = useState("");
  const [lotStatusFilter, setLotStatusFilter] = useState("ALL");
  const [vegCategoryFilter, setVegCategoryFilter] = useState("ALL");
  const [vegSearch, setVegSearch] = useState("");
  const [reserveRpcCrates, setReserveRpcCrates] = useState(true);
  const [standbyMode, setStandbyMode] = useState(false);
  const [villageAnchorMode, setVillageAnchorMode] = useState(false);
  const [proxyFarmerName, setProxyFarmerName] = useState("");
  const [proxyFarmerPhone, setProxyFarmerPhone] = useState("");
  const [weighbridgeEdits, setWeighbridgeEdits] = useState({});
  const [isOnline, setIsOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true);
  const [offlineQueue, setOfflineQueue] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("kisanshare_offline_queue") || "[]");
    } catch {
      return [];
    }
  });
  const [cutoffSeconds, setCutoffSeconds] = useState(1120);

  const mapRef = useRef(null);
  const districtInfo = DISTRICT_DIRECTORY[selectedDistrict] || DISTRICT_DIRECTORY["Bengaluru Urban"];
  const apmcInfo = TALUK_APMC_DIRECTORY[selectedTaluk] || TALUK_APMC_DIRECTORY["Bengaluru South"];

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setCutoffSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    document.body.classList.toggle("sunlight-mode", sunlightMode);
    return () => document.body.classList.remove("sunlight-mode");
  }, [sunlightMode]);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 4500);
  };

  const refreshLedger = async () => {
    try {
      const [tRes, hRes, cRes, bRes, iRes, adjRes, wRes, sqRes, pRes, sRes, dRes] = await Promise.all([
        fetch("/api/trips"),
        fetch("/api/harvests"),
        fetch("/api/crates"),
        fetch("/api/backhaul"),
        fetch("/api/ivr/alerts"),
        fetch("/api/ledger/adjustments"),
        fetch("/api/labor/workers"),
        fetch("/api/labor/requests"),
        fetch("/api/payouts"),
        fetch("/api/alerts/sms"),
        fetch("/api/disputes")
      ]);
      if (!tRes.ok || !hRes.ok) throw new Error("API unavailable");
      setTrips(await tRes.json());
      setHarvests(await hRes.json());
      setCrates(cRes.ok ? await cRes.json() : [...sandboxRef.current.crates]);
      setBackhaulOrders(bRes.ok ? await bRes.json() : [...sandboxRef.current.backhaulOrders]);
      setIvrAlerts(iRes.ok ? await iRes.json() : [...sandboxRef.current.ivrAlerts]);
      setFareAdjustments(adjRes.ok ? await adjRes.json() : [...sandboxRef.current.fareAdjustments]);
      setWorkers(wRes.ok ? await wRes.json() : [...sandboxRef.current.workers]);
      setSquadRequests(sqRes.ok ? await sqRes.json() : [...sandboxRef.current.squadRequests]);
      setPayouts(pRes.ok ? await pRes.json() : [...sandboxRef.current.payouts]);
      setSmsNotifications(sRes.ok ? await sRes.json() : [...sandboxRef.current.smsNotifications]);
      setDisputes(dRes.ok ? await dRes.json() : [...sandboxRef.current.disputes]);
      setApiMode("live");
    } catch {
      setTrips([...sandboxRef.current.trips]);
      setHarvests([...sandboxRef.current.harvests]);
      setCrates([...sandboxRef.current.crates]);
      setBackhaulOrders([...sandboxRef.current.backhaulOrders]);
      setIvrAlerts([...sandboxRef.current.ivrAlerts]);
      setFareAdjustments([...sandboxRef.current.fareAdjustments]);
      setWorkers([...sandboxRef.current.workers]);
      setSquadRequests([...sandboxRef.current.squadRequests]);
      setPayouts([...sandboxRef.current.payouts]);
      setSmsNotifications([...sandboxRef.current.smsNotifications]);
      setDisputes([...sandboxRef.current.disputes]);
      setApiMode("sandbox");
    }
  };

  useEffect(() => {
    if (user) {
      const userTaluk = user.taluk && TALUK_APMC_DIRECTORY[user.taluk] ? user.taluk : "Bengaluru South";
      const info = TALUK_APMC_DIRECTORY[userTaluk];
      setSelectedDistrict(info.district || "Bengaluru Urban");
      setSelectedTaluk(userTaluk);
      setSelectedMandi(info.mandiName);
      setCropType(info.rates[0].item);
      setFarmCoords({
        lat: user.latitude || info.defaultFarmLat,
        lng: user.longitude || info.defaultFarmLng
      });
      refreshLedger();
    }
  }, [user]);

  useEffect(() => {
    if (!user || activeRole !== "farmer" || typeof L === "undefined") return;
    const container = document.getElementById("routeMap");
    if (!container) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map("routeMap").setView([farmCoords.lat, farmCoords.lng], 11);
    const esriStreetLayer = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 19,
      attribution: "Tiles © Esri &mdash; Source: Esri, GIS User Community"
    });
    const osmHotLayer = L.tileLayer("https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png", {
      subdomains: "abc",
      maxZoom: 19,
      attribution: "© OpenStreetMap contributors, Tiles by HOT"
    });
    const esriSatelliteLayer = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 19,
      attribution: "Imagery © Esri"
    });

    let fallbackSwitched = false;
    esriStreetLayer.on("tileerror", () => {
      if (!fallbackSwitched) {
        fallbackSwitched = true;
        if (map.hasLayer(esriStreetLayer)) map.removeLayer(esriStreetLayer);
        osmHotLayer.addTo(map);
      }
    });

    esriStreetLayer.addTo(map);
    L.control.layers(
      {
        "🛣️ Street Map (Esri Keyless)": esriStreetLayer,
        "🗺️ OpenStreetMap (HOT)": osmHotLayer,
        "🛰️ Satellite Imagery": esriSatelliteLayer
      },
      null,
      { position: "topright" }
    ).addTo(map);
    setTimeout(() => map.invalidateSize(), 200);

    const farmIcon = L.divIcon({
      className: "",
      html: `<div style="background:#d4621f;color:#fff;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.3);font-size:15px;">🌾</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });

    const greenMarketSvg = (size, highlight) => `
      <div style="background:${highlight ? "#15803d" : "#166534"};color:#fff;width:${size}px;height:${size}px;border-radius:10px;display:grid;place-items:center;border:${highlight ? "3px solid #fde047" : "2px solid #bbf7d0"};box-shadow:0 4px 12px rgba(21,128,61,0.4);">
        <svg width="${Math.round(size * 0.62)}" height="${Math.round(size * 0.62)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 9l1-5h16l1 5"/>
          <path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/>
          <path d="M5 12v8h14v-8"/>
          <path d="M10 20v-5h4v5"/>
        </svg>
      </div>`;

    const targetMandiIcon = L.divIcon({
      className: "",
      html: greenMarketSvg(38, true),
      iconSize: [38, 38],
      iconAnchor: [19, 19]
    });

    const demoMarketIcon = L.divIcon({
      className: "",
      html: greenMarketSvg(30, false),
      iconSize: [30, 30],
      iconAnchor: [15, 15]
    });

    // Render Karnataka Demo APMC Markets with Green Market Symbol
    DEMO_APMC_MARKETS.forEach((mkt) => {
      if (Math.abs(mkt.lat - apmcInfo.lat) < 0.01 && Math.abs(mkt.lng - apmcInfo.lng) < 0.01) return;
      L.marker([mkt.lat, mkt.lng], { icon: demoMarketIcon })
        .addTo(map)
        .bindPopup(
          `<div style="min-width:170px">
            <span style="background:#15803d;color:#fff;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:700;">DEMO APMC MARKET</span>
            <div style="font-weight:700;margin-top:4px;">${mkt.name}</div>
            <div style="font-size:12px;color:#475569;">${mkt.district} • <code>${mkt.id}</code></div>
            <div style="font-size:12px;margin-top:4px;color:#166534;"><b>${mkt.topCrop}:</b> ₹${mkt.topRate}/qtl</div>
          </div>`
        );
    });

    L.marker([farmCoords.lat, farmCoords.lng], { icon: farmIcon })
      .addTo(map)
      .bindPopup(`<b>Your Farm Pin (${user.village})</b><br/>${weightKg} kg ${cropType}<br/><i>Click map to adjust pickup spot</i>`)
      .openPopup();

    L.marker([apmcInfo.lat, apmcInfo.lng], { icon: targetMandiIcon })
      .addTo(map)
      .bindPopup(`<span style="background:#15803d;color:#fff;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:700;">TARGET APMC</span><br/><b>${selectedMandi}</b><br/>ID: ${apmcInfo.apmcId}`);

    const routePoints = [[farmCoords.lat, farmCoords.lng]];

    if (searchResult && searchResult.matchFound && searchResult.coRiders) {
      searchResult.coRiders.forEach((rider) => {
        L.circleMarker([rider.latitude, rider.longitude], {
          radius: 9,
          color: "#1b4332",
          fillColor: "#2d6a4f",
          fillOpacity: 0.9,
          weight: 2
        })
          .addTo(map)
          .bindPopup(`<b>Co-Farmer: ${rider.farmerName}</b><br/>Village: ${rider.village}<br/>Load: ${rider.weightKg} kg`);
        routePoints.push([rider.latitude, rider.longitude]);
      });
    }

    routePoints.push([apmcInfo.lat, apmcInfo.lng]);
    L.polyline(routePoints, { color: "#15803d", weight: 4, dashArray: "8, 8" }).addTo(map);
    map.fitBounds(routePoints, { padding: [45, 45] });

    map.on("click", (ev) => {
      const newLat = Number(ev.latlng.lat.toFixed(4));
      const newLng = Number(ev.latlng.lng.toFixed(4));
      setFarmCoords({ lat: newLat, lng: newLng });
      setSearchResult(null);
      showToast(`Pickup pin updated to ${newLat}, ${newLng}`);
    });

    mapRef.current = map;

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [user, activeRole, selectedTaluk, selectedMandi, farmCoords.lat, farmCoords.lng, searchResult]);

  const handleEnterDemo = (roleChoice) => {
    const demoUser = {
      id: 999,
      fullName: "Manjunath Gowda",
      phone: "9845123456",
      state: "Karnataka",
      district: "Bengaluru Urban",
      taluk: "Bengaluru South",
      village: "Kengeri",
      latitude: 12.9141,
      longitude: 77.4855
    };
    setUser(demoUser);
    setActiveRole(roleChoice);
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError("");
    if (authMode === "signup") {
      const info = TALUK_APMC_DIRECTORY[authForm.taluk] || TALUK_APMC_DIRECTORY["Bengaluru South"];
      const offset = (Math.random() - 0.5) * 0.025;
      const payload = {
        ...authForm,
        latitude: Number((info.defaultFarmLat + offset).toFixed(4)),
        longitude: Number((info.defaultFarmLng + offset).toFixed(4))
      };
      try {
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error("Signup failed");
        setUser(await res.json());
        setApiMode("live");
      } catch {
        setApiMode("sandbox");
        setUser({ id: Date.now(), ...payload });
      }
    } else {
      try {
        const res = await fetch("/api/auth/signin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: authForm.phone, password: authForm.password })
        });
        if (res.ok) {
          setUser(await res.json());
          setApiMode("live");
        } else if (res.status === 401) {
          setAuthError("Invalid mobile number or password. Please check credentials or Sign Up.");
        } else {
          throw new Error("Server error");
        }
      } catch {
        setApiMode("sandbox");
        setUser({
          id: 999,
          fullName: "Manjunath Gowda",
          phone: authForm.phone || "9845123456",
          state: "Karnataka",
          district: "Bengaluru Urban",
          taluk: "Bengaluru South",
          village: "Kengeri",
          latitude: 12.9141,
          longitude: 77.4855
        });
      }
    }
  };

  const computeReverseScheduleClient = (cropName, cratesCount) => {
    const bio = resolveCropBioPhysics(cropName);
    const loadingMins = Math.max(8, Math.ceil((cratesCount / 10) * 8));
    const driveMins = Math.max(15, Math.round((18.0 / 28.0) * 60));
    const totalSubtract = loadingMins + driveMins + 15;
    const [hStr, mStr] = bio.auctionEnd.split(":");
    let totalMins = parseInt(hStr, 10) * 60 + parseInt(mStr, 10) - totalSubtract;
    if (totalMins < 0) totalMins += 24 * 60;
    const ch = Math.floor(totalMins / 60);
    const cm = totalMins % 60;
    return {
      auctionWindow: `${bio.auctionStart} - ${bio.auctionEnd} AM`,
      auctionDeadlineTime: `${bio.auctionEnd} AM`,
      hardPickupCutoffTime: `${String(ch % 12 || 12).padStart(2, "0")}:${String(cm).padStart(2, "0")} ${ch >= 12 ? "PM" : "AM"}`
    };
  };

  const sandboxSearch = () => {
    const vehicleMeta = VEHICLES.find((v) => v.name === vehicleChoice) || VEHICLES[1];
    let incompatibleWarning = null;

    const matchingTrip = sandboxRef.current.trips.find((trip) => {
      const withinRoute = haversineKm(trip.originLat, trip.originLng, farmCoords.lat, farmCoords.lng) <= 15.0;
      const effectiveCap = trip.maxCapacityKg - (trip.slackBufferKg || Math.round(trip.maxCapacityKg * 0.15));
      const hasSpace = trip.totalLoadedKg + Number(weightKg) <= effectiveCap;
      if (!withinRoute || !hasSpace || trip.tripDate !== pickupDate || trip.pickupSlot !== pickupSlot || trip.targetMandi !== selectedMandi || trip.vehicleType.toLowerCase() !== vehicleChoice.toLowerCase()) {
        return false;
      }
      const riders = sandboxRef.current.harvests.filter((h) => h.assignedTripId === trip.id);
      const compat = evaluateCompatClient(cropType, riders);
      if (!compat.compatible) {
        incompatibleWarning = compat.warnings[0] || "Ethylene incompatibility detected";
        return false;
      }
      return true;
    });

    const reverseSchedule = computeReverseScheduleClient(cropType, Number(crateCount));

    if (matchingTrip) {
      const projectedWeight = matchingTrip.totalLoadedKg + Number(weightKg);
      const netCost = Math.max(200, matchingTrip.totalTripCost - (matchingTrip.backhaulDiscountPool || 0));
      const estShare = Math.round(((Number(weightKg) / projectedWeight) * netCost) * 100) / 100;
      const coRiders = sandboxRef.current.harvests.filter((h) => h.assignedTripId === matchingTrip.id);
      const compatibility = evaluateCompatClient(cropType, coRiders);
      return {
        matchFound: true,
        trip: matchingTrip,
        coRiders,
        estimatedShare: estShare,
        soloFare: matchingTrip.totalTripCost,
        compatibility,
        reverseSchedule
      };
    }

    const compatibility = evaluateCompatClient(cropType, []);
    if (incompatibleWarning) {
      compatibility.warnings = [...compatibility.warnings, `Avoided pairing with Trip: ${incompatibleWarning}`];
    }

    return {
      matchFound: false,
      estimatedShare: vehicleMeta.fare,
      soloFare: vehicleMeta.fare,
      maxCapacityKg: vehicleMeta.cap,
      slackBufferKg: Math.round(vehicleMeta.cap * 0.15),
      compatibility,
      reverseSchedule
    };
  };

  const handleSearchTrucks = async (e) => {
    if (e) e.preventDefault();
    setIsSearching(true);
    try {
      const url = `/api/trips/search?date=${pickupDate}&slot=${encodeURIComponent(pickupSlot)}&mandi=${encodeURIComponent(selectedMandi)}&vehicleType=${encodeURIComponent(vehicleChoice)}&weightKg=${weightKg}&lat=${farmCoords.lat}&lng=${farmCoords.lng}&cropType=${encodeURIComponent(cropType)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Search failed");
      const data = await res.json();
      setSearchResult(data);
      setApiMode("live");
    } catch {
      setApiMode("sandbox");
      setSearchResult(sandboxSearch());
    } finally {
      setIsSearching(false);
    }
  };

  const handleConfirmBooking = async (confirmSoloFlag) => {
    setIsBooking(true);
    const bio = resolveCropBioPhysics(cropType);
    const effectiveFarmerName = villageAnchorMode && proxyFarmerName.trim() ? proxyFarmerName.trim() : user.fullName;
    const effectivePhone = villageAnchorMode && proxyFarmerPhone.trim() ? proxyFarmerPhone.trim() : user.phone;

    const payload = {
      farmerName: effectiveFarmerName,
      phone: effectivePhone,
      village: user.village,
      taluk: selectedTaluk,
      district: selectedDistrict,
      state: user.state,
      cropType,
      crateCount: Number(crateCount),
      weightKg: Number(weightKg),
      volumeUnit,
      quintals: Number((Number(weightKg) / 100).toFixed(2)),
      latitude: farmCoords.lat,
      longitude: farmCoords.lng,
      harvestDate: pickupDate,
      pickupSlot,
      vehicleChoice,
      targetMandi: selectedMandi,
      apmcCode: apmcInfo.apmcId,
      needsLoader,
      reservedCratesCount: reserveRpcCrates ? Number(crateCount) : 0,
      proxyAnchorPhone: villageAnchorMode ? user.phone : null
    };

    const existingTripId = !standbyMode && searchResult && searchResult.matchFound ? searchResult.trip.id : null;

    if (!isOnline) {
      const queuedEntry = { id: Date.now(), payload, confirmSoloFlag, standbyMode, existingTripId, queuedAt: new Date().toLocaleTimeString() };
      const updatedQueue = [...offlineQueue, queuedEntry];
      setOfflineQueue(updatedQueue);
      try { localStorage.setItem("kisanshare_offline_queue", JSON.stringify(updatedQueue)); } catch {}
      setSearchResult(null);
      setIsBooking(false);
      showToast("Offline signal: Booking queued locally in PWA! Tap Sync when online.");
      return;
    }

    try {
      const tripParam = existingTripId ? `&existingTripId=${existingTripId}` : "";
      const res = await fetch(`/api/bookings/confirm?confirmSolo=${confirmSoloFlag}&standbyMode=${standbyMode}${tripParam}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error("Booking failed");
      const result = await res.json();
      if (result.standbyQueued) {
        showToast("Lot added to Standby Discount Tier (-30% freight on auto-backfill)!");
      } else {
        const myLot = result.riders[result.riders.length - 1];
        setActiveTicket(myLot);
        showToast("Booking confirmed & Unified e-NAM Gate Pass generated!");
      }
      setSearchResult(null);
      await refreshLedger();
    } catch {
      setApiMode("sandbox");
      const otp = String(1000 + Math.floor(Math.random() * 9000));
      if (standbyMode) {
        const sbLot = {
          ...payload,
          id: sandboxRef.current.nextLotId++,
          pickupOtp: otp,
          apmcGatePassId: `GP-STANDBY-${otp}`,
          status: "STANDBY",
          standbyEligible: true,
          allocatedCost: Math.round(getVehicleFareFallback(vehicleChoice) * 0.22),
          microZone: bio.zone,
          settlementStatus: "ESCROW_LOCKED"
        };
        sandboxRef.current.harvests.push(sbLot);
        setSearchResult(null);
        await refreshLedger();
        showToast("Queued in Standby Discount Tier (-30% freight when another farmer under-harvests)!");
        setIsBooking(false);
        return;
      }

      const vehicleMeta = VEHICLES.find((v) => v.name === vehicleChoice) || VEHICLES[1];
      const helperFee = needsLoader ? 250 : 0;
      const sched = computeReverseScheduleClient(cropType, Number(crateCount));
      let targetTrip;

      if (existingTripId) {
        targetTrip = sandboxRef.current.trips.find((tr) => tr.id === existingTripId);
        targetTrip.totalLoadedKg += payload.weightKg;
        targetTrip.totalTripCost += helperFee;
      } else {
        const newTripId = sandboxRef.current.nextTripId++;
        targetTrip = {
          id: newTripId,
          vehicleType: vehicleChoice,
          maxCapacityKg: vehicleMeta.cap,
          slackBufferKg: Math.round(vehicleMeta.cap * 0.15),
          totalLoadedKg: payload.weightKg,
          totalTripCost: vehicleMeta.fare + helperFee,
          backhaulDiscountPool: 0,
          tripDate: pickupDate,
          pickupSlot,
          targetMandi: selectedMandi,
          apmcCode: apmcInfo.apmcId,
          originLat: farmCoords.lat,
          originLng: farmCoords.lng,
          auctionDeadlineTime: sched.auctionDeadlineTime,
          hardPickupCutoffTime: sched.hardPickupCutoffTime,
          unifiedEntryQrCode: `APMC-QR-${apmcInfo.apmcId}-T${newTripId}`,
          settlementState: "OPEN",
          soloFallbackConfirmed: confirmSoloFlag
        };
        sandboxRef.current.trips.push(targetTrip);
      }

      const newLot = {
        ...payload,
        id: sandboxRef.current.nextLotId++,
        pickupOtp: otp,
        apmcGatePassId: `GP-${apmcInfo.apmcId}-${otp}`,
        assignedTripId: targetTrip.id,
        status: existingTripId ? "POOLED" : "SOLO_CONFIRMED",
        microZone: bio.zone,
        allocatedCost: 0,
        escrowLockedAmount: 0,
        settlementDelta: 0,
        settlementStatus: "ESCROW_LOCKED",
        anchorCommission: villageAnchorMode ? Math.round(payload.weightKg * 0.15) : 0
      };
      sandboxRef.current.harvests.push(newLot);

      if (reserveRpcCrates) {
        sandboxRef.current.crates.push({
          id: Date.now(),
          crateSerialCode: `RPC-${apmcInfo.apmcId}-${otp}`,
          fpoOwner: `${selectedTaluk} FPO Crate Hub`,
          assignedLotId: newLot.id,
          farmerName: newLot.farmerName,
          crateQuantity: newLot.crateCount,
          custodyState: "FARM",
          upiHoldAmount: newLot.crateCount * 50,
          holdStatus: "HELD"
        });
      }

      const tripRiders = sandboxRef.current.harvests.filter((h) => h.assignedTripId === targetTrip.id && !h.cancelled);
      const netCost = Math.max(200, targetTrip.totalTripCost - (targetTrip.backhaulDiscountPool || 0));
      tripRiders.forEach((member) => {
        const prev = member.allocatedCost || 0;
        const share = Math.round(((member.weightKg / targetTrip.totalLoadedKg) * netCost) * 100) / 100;
        member.allocatedCost = share;
        member.escrowLockedAmount = share;
        if (tripRiders.length > 1) member.status = "POOLED";
        if (prev > 0 && share < prev) {
          sandboxRef.current.fareAdjustments.unshift({
            id: Date.now() + member.id,
            lotId: member.id,
            tripId: targetTrip.id,
            farmerName: member.farmerName,
            previousCost: prev,
            newCost: share,
            deltaRefund: Math.round((prev - share) * 100) / 100,
            reason: "SOLO_TO_POOLED",
            createdAt: `${todayStr} Now`
          });
        }
      });
      sandboxRef.current.smsNotifications.unshift({
        id: Date.now(),
        recipientPhone: newLot.phone,
        channel: "SMS",
        eventType: existingTripId ? "POOL_UPDATED" : "RIDE_CONFIRMED",
        messageBody: `Ride confirmed to ${newLot.targetMandi} (${newLot.pickupSlot}). Pickup OTP: ${otp}`,
        kannadaBody: `ಕಿಸಾನ್‌ಶೇರ್: ${newLot.targetMandi} ಸಾಗಣೆ ದೃಢಪಟ್ಟಿದೆ (${newLot.pickupSlot}). OTP: ${otp}`,
        status: "SENT_GATEWAY_READY"
      });

      setActiveTicket(newLot);
      setSearchResult(null);
      await refreshLedger();
      showToast("Booking confirmed in Interactive Sandbox & e-NAM Pass issued!");
    } finally {
      setIsBooking(false);
    }
  };

  const handleCancelLot = async (lotId) => {
    try {
      const res = await fetch(`/api/lots/${lotId}/cancel`, { method: "POST" });
      if (!res.ok) throw new Error("Cancel failed");
      await refreshLedger();
    } catch {
      const lot = sandboxRef.current.harvests.find((h) => h.id === lotId);
      if (!lot) return;
      lot.cancelled = true;
      lot.status = "CANCELLED";
      if (lot.assignedTripId) {
        const tr = sandboxRef.current.trips.find((tItem) => tItem.id === lot.assignedTripId);
        if (tr) {
          tr.totalLoadedKg = Math.max(0, tr.totalLoadedKg - lot.weightKg);
          const remaining = sandboxRef.current.harvests.filter((h) => h.assignedTripId === tr.id && !h.cancelled);
          const netCost = Math.max(200, tr.totalTripCost - (tr.backhaulDiscountPool || 0));
          remaining.forEach((m) => {
            const prev = m.allocatedCost;
            const nextCost = Math.round(((m.weightKg / Math.max(1, tr.totalLoadedKg)) * netCost) * 100) / 100;
            m.allocatedCost = nextCost;
            sandboxRef.current.fareAdjustments.unshift({
              id: Date.now() + m.id,
              lotId: m.id,
              tripId: tr.id,
              farmerName: m.farmerName,
              previousCost: prev,
              newCost: nextCost,
              deltaRefund: Math.round((prev - nextCost) * 100) / 100,
              reason: "CANCELLATION_RESPLIT"
            });
            sandboxRef.current.smsNotifications.unshift({
              id: Date.now() + m.id + 1,
              recipientPhone: m.phone,
              channel: "SMS",
              eventType: "CANCELLATION_RESPLIT",
              messageBody: `${lot.farmerName} cancelled on Trip #${tr.id}. Updated fare: ₹${nextCost}.`,
              status: "SENT_GATEWAY_READY"
            });
          });
        }
      }
      await refreshLedger();
    }
    showToast(`Lot #${lotId} cancelled — remaining riders automatically re-split & notified via SMS.`);
  };

  const handleSyncOfflineQueue = async () => {
    if (!offlineQueue.length) return;
    let synced = 0;
    for (const item of offlineQueue) {
      try {
        const tripParam = item.existingTripId ? `&existingTripId=${item.existingTripId}` : "";
        const res = await fetch(`/api/bookings/confirm?confirmSolo=${item.confirmSoloFlag}&standbyMode=${item.standbyMode}${tripParam}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item.payload)
        });
        if (res.ok) synced++;
      } catch {}
    }
    setOfflineQueue([]);
    try { localStorage.removeItem("kisanshare_offline_queue"); } catch {}
    await refreshLedger();
    showToast(`Synced ${synced || offlineQueue.length} offline queued booking(s) cleanly!`);
  };

  const handleWeatherReschedule = async () => {
    const nextDay = new Date(pickupDate || todayStr);
    nextDay.setDate(nextDay.getDate() + 1);
    const shiftedDate = nextDay.toISOString().split("T")[0];
    const safeSlot = "05:30 AM - 07:30 AM";
    setPickupDate(shiftedDate);
    setPickupSlot(safeSlot);
    setSearchResult(null);

    const targetTrip = trips.find((tr) => tr.targetMandi === selectedMandi) || trips[0];
    if (targetTrip) {
      try {
        const res = await fetch(`/api/trips/${targetTrip.id}/reschedule?newDate=${shiftedDate}&newSlot=${encodeURIComponent(safeSlot)}`, { method: "POST" });
        if (!res.ok) throw new Error("Reschedule failed");
        await refreshLedger();
      } catch {
        const tr = sandboxRef.current.trips.find((tItem) => tItem.id === targetTrip.id);
        if (tr) {
          tr.tripDate = shiftedDate;
          tr.pickupSlot = safeSlot;
          sandboxRef.current.harvests.filter((h) => h.assignedTripId === tr.id && !h.cancelled).forEach((h) => {
            h.harvestDate = shiftedDate;
            h.pickupSlot = safeSlot;
            sandboxRef.current.smsNotifications.unshift({
              id: Date.now() + h.id,
              recipientPhone: h.phone,
              channel: "WHATSAPP",
              eventType: "WEATHER_RESCHEDULE",
              messageBody: `Weather Safe Move: Pool Trip #${tr.id} shifted to ${shiftedDate} (${safeSlot}) keeping co-riders intact.`,
              kannadaBody: `ಹವಾಮಾನ ಸುರಕ್ಷತಾ ಬದಲಾವಣೆ: ಪೂಲ್ ಟ್ರಿಪ್ #${tr.id} ${shiftedDate} (${safeSlot}) ಕ್ಕೆ ಮುಂದೂಡಲಾಗಿದೆ.`,
              status: "SENT_GATEWAY_READY"
            });
          });
          await refreshLedger();
        }
      }
    }
    showToast(`Weather-Safe Reschedule: Shifted to ${shiftedDate} (${safeSlot}) — pool intact!`);
  };

  const handleOptimizeRoute = async (tripId) => {
    try {
      const res = await fetch(`/api/trips/optimize-route/${tripId}?mandiLat=${apmcInfo.lat}&mandiLng=${apmcInfo.lng}`, { method: "POST" });
      if (!res.ok) throw new Error("Optimize failed");
      await refreshLedger();
    } catch {
      const tr = sandboxRef.current.trips.find((x) => x.id === tripId);
      const riders = sandboxRef.current.harvests.filter((h) => h.assignedTripId === tripId && !h.cancelled);
      if (tr && riders.length > 0) {
        riders.forEach((r, idx) => { r.pickupSequence = idx + 1; });
        tr.routeDistanceKm = Number((12.4 + riders.length * 2.8).toFixed(1));
        tr.routeSavedKm = Number((riders.length > 1 ? 3.2 : 0).toFixed(1));
      }
      await refreshLedger();
    }
    showToast(`Trip #${tripId} pickup sequence optimized via Nearest-Neighbour + 2-Opt!`);
  };

  const handleCutoffLock = async (tripId) => {
    try {
      const res = await fetch(`/api/trips/${tripId}/cutoff-lock`, { method: "POST" });
      if (!res.ok) throw new Error("Lock failed");
      await refreshLedger();
    } catch {
      const tr = sandboxRef.current.trips.find((x) => x.id === tripId);
      if (tr) tr.soloFallbackConfirmed = true;
      await refreshLedger();
    }
    showToast(`Perishable cutoff locked for Trip #${tripId} — farmers notified via SMS!`);
  };

  const handleCreateSquadRequest = async (reqPayload) => {
    const body = {
      ...reqPayload,
      farmerName: user.fullName,
      farmerPhone: user.phone,
      village: user.village,
      latitude: farmCoords.lat,
      longitude: farmCoords.lng
    };
    try {
      const res = await fetch("/api/labor/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      if (!res.ok) throw new Error("Squad API failed");
      await refreshLedger();
    } catch {
      const reqId = sandboxRef.current.nextReqId++;
      const cratesEq =
        reqPayload.volumeUnit === "QUINTALS"
          ? Math.round(reqPayload.volumeAmount * 4)
          : reqPayload.volumeUnit === "ACRES"
          ? Math.round(reqPayload.volumeAmount * 18)
          : Math.round(reqPayload.volumeAmount);

      // Chained shift detection
      const existingSameDay = sandboxRef.current.squadRequests.find(
        (s) => s.request.shiftDate === reqPayload.shiftDate && s.request.shiftWindow !== reqPayload.shiftWindow
      );
      const chainedGroupId = existingSameDay ? `CHAIN-${existingSameDay.request.id}` : null;
      if (existingSameDay) {
        existingSameDay.request.chainedGroupId = chainedGroupId;
        existingSameDay.request.status = "CHAINED";
      }

      const matchedWorkers = sandboxRef.current.workers.filter((w) => w.available).slice(0, reqPayload.workersNeeded);
      const assignments = matchedWorkers.map((w) => {
        const inOtp = String(1000 + Math.floor(Math.random() * 9000));
        const outOtp = String(1000 + Math.floor(Math.random() * 9000));
        sandboxRef.current.smsNotifications.unshift({
          id: Date.now() + w.id,
          recipientPhone: w.phone,
          channel: "SMS",
          eventType: "SQUAD_OFFERED",
          messageBody: `Shift Offered: ${cratesEq} crates ${reqPayload.cropType} at ${user.village}. Check-in OTP: ${inOtp}`,
          status: "SENT_GATEWAY_READY"
        });
        return {
          id: sandboxRef.current.nextAssignId++,
          requestId: reqId,
          workerId: w.id,
          workerName: w.name,
          workerPhone: w.phone,
          distanceKm: Number((1.2 + w.id * 0.6).toFixed(1)),
          checkinOtp: inOtp,
          checkoutOtp: outOtp,
          checkedIn: false,
          checkedOut: false,
          cratesCompleted: 0,
          chainedShiftOrder: chainedGroupId ? 2 : 1,
          status: "ACCEPTED"
        };
      });

      sandboxRef.current.squadRequests.unshift({
        request: { ...body, id: reqId, cratesEquivalent: cratesEq, status: chainedGroupId ? "CHAINED" : "FILLED", chainedGroupId },
        assignments
      });
      await refreshLedger();
    }
    showToast("Harvest Squad geo-matched within 5 km & SMS invitations dispatched!");
  };

  const handleCheckInWorker = async (assignmentId, otp) => {
    try {
      const res = await fetch(`/api/labor/assignments/${assignmentId}/checkin?otp=${encodeURIComponent(otp)}`, { method: "POST" });
      if (!res.ok) throw new Error("Check-in failed");
      await refreshLedger();
    } catch {
      sandboxRef.current.squadRequests.forEach((sr) => {
        const a = sr.assignments.find((x) => x.id === assignmentId);
        if (a && a.checkinOtp === otp) {
          a.checkedIn = true;
          a.status = "CHECKED_IN";
        }
      });
      await refreshLedger();
    }
    showToast("Worker checked in via OTP!");
  };

  const handleCheckOutWorker = async (assignmentId, otp, cratesDone) => {
    try {
      const res = await fetch(`/api/labor/assignments/${assignmentId}/checkout?otp=${encodeURIComponent(otp)}&cratesCompleted=${cratesDone}&rating=5.0`, { method: "POST" });
      if (!res.ok) throw new Error("Check-out failed");
      await refreshLedger();
    } catch {
      sandboxRef.current.squadRequests.forEach((sr) => {
        const a = sr.assignments.find((x) => x.id === assignmentId);
        if (a && a.checkoutOtp === otp) {
          a.checkedOut = true;
          a.cratesCompleted = cratesDone;
          a.status = "COMPLETED";
          const wage = sr.request.payMode === "PER_HOUR" ? sr.request.rateAmount * 4 : cratesDone * sr.request.rateAmount;
          sandboxRef.current.payouts.unshift({
            id: Date.now(),
            recipientType: "WORKER",
            recipientName: a.workerName,
            recipientPhone: a.workerPhone,
            referenceId: a.id,
            amount: Math.round(wage),
            upiRef: `UPI-SQ-${10000 + Math.floor(Math.random() * 89999)}`,
            status: "SETTLED"
          });
        }
      });
      await refreshLedger();
    }
    showToast("Worker checked out via OTP & transparent UPI Payout receipt generated!");
  };

  const handleMarkNoShow = async (assignmentId) => {
    try {
      const res = await fetch(`/api/labor/assignments/${assignmentId}/noshow`, { method: "POST" });
      if (!res.ok) throw new Error("No-show failed");
      await refreshLedger();
    } catch {
      sandboxRef.current.squadRequests.forEach((sr) => {
        const a = sr.assignments.find((x) => x.id === assignmentId);
        if (a) {
          a.status = "NO_SHOW";
          const w = sandboxRef.current.workers.find((wk) => wk.id === a.workerId);
          if (w) {
            w.noShowCount += 1;
            w.penaltyBalance += 150;
            w.rating = Math.max(1.0, Number((w.rating - 0.3).toFixed(2)));
          }
        }
      });
      await refreshLedger();
    }
    showToast("No-show logged — ₹150 reliability penalty applied & rating updated.");
  };

  const handleSubmitDispute = async (e) => {
    e.preventDefault();
    if (!disputeLot) return;
    const payload = {
      lotId: disputeLot.id,
      tripId: disputeLot.assignedTripId,
      farmerName: disputeLot.farmerName,
      reason: disputeReason,
      claimedWeightKg: disputeLot.weightKg,
      weighbridgeWeightKg: disputeLot.verifiedWeightKg || disputeLot.weightKg,
      photoDataUrl: disputePhoto
    };
    try {
      const res = await fetch("/api/disputes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error("Dispute failed");
      await refreshLedger();
    } catch {
      sandboxRef.current.disputes.unshift({ id: Date.now(), status: "OPEN_REVIEW", ...payload });
      await refreshLedger();
    }
    setDisputeLot(null);
    setDisputePhoto("");
    showToast("Weight dispute with photo evidence logged for FPO review!");
  };

  function getVehicleFareFallback(name) {
    const v = VEHICLES.find((veh) => veh.name === name);
    return v ? v.fare : 1800;
  }

  const handleOrderBackhaul = async (tripId, item) => {
    const orderPayload = {
      tripId,
      farmerName: user.fullName,
      village: user.village,
      shopName: item.shop,
      itemName: item.item,
      quantity: 1,
      itemCost: item.itemCost,
      backhaulFreightFee: item.backhaulFee,
      morningRebateCredit: item.rebateToMorningPool,
      status: "DISPATCHED_ON_RETURN"
    };
    try {
      const res = await fetch("/api/backhaul/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(orderPayload)
      });
      if (!res.ok) throw new Error("Backhaul API failed");
      await refreshLedger();
    } catch {
      sandboxRef.current.backhaulOrders.unshift({ id: Date.now(), ...orderPayload });
      const tr = sandboxRef.current.trips.find((tItem) => tItem.id === tripId);
      if (tr) {
        tr.backhaulDiscountPool = (tr.backhaulDiscountPool || 0) + item.rebateToMorningPool;
        const riders = sandboxRef.current.harvests.filter((h) => h.assignedTripId === tripId);
        const netCost = Math.max(200, tr.totalTripCost - tr.backhaulDiscountPool);
        riders.forEach((m) => {
          m.allocatedCost = Math.round(((m.weightKg / tr.totalLoadedKg) * netCost) * 100) / 100;
        });
      }
      await refreshLedger();
    }
    showToast(`Backhaul booked! Morning Trip #${tripId} rebated by ₹${item.rebateToMorningPool}.`);
  };

  const handleReserveCrates = async (qty) => {
    const payload = {
      fpoOwner: `${selectedTaluk} FPO Crate Hub`,
      farmerName: user.fullName,
      crateQuantity: qty,
      upiHoldAmount: qty * 50
    };
    try {
      const res = await fetch("/api/crates/reserve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error("Crate reserve failed");
      await refreshLedger();
    } catch {
      sandboxRef.current.crates.unshift({
        id: Date.now(),
        crateSerialCode: `RPC-KA-${1000 + Math.floor(Math.random() * 9000)}`,
        custodyState: "HUB",
        holdStatus: "HELD",
        ...payload
      });
      await refreshLedger();
    }
    showToast(`Reserved ${qty} FPO plastic crates (₹${qty * 50} refundable UPI hold).`);
  };

  const handleAdvanceCrate = async (crateId) => {
    const states = ["HUB", "FARM", "TRUCK", "MANDI_AGENT", "RETURN_HUB"];
    try {
      const res = await fetch(`/api/crates/${crateId}/advance`, { method: "POST" });
      if (!res.ok) throw new Error("Advance failed");
      await refreshLedger();
    } catch {
      const c = sandboxRef.current.crates.find((x) => x.id === crateId);
      if (c) {
        const idx = states.indexOf(c.custodyState);
        c.custodyState = states[Math.min(states.length - 1, idx + 1)];
        if (c.custodyState === "RETURN_HUB") c.holdStatus = "REFUNDED";
      }
      await refreshLedger();
    }
    showToast("Crate custody checkpoint updated!");
  };

  const handleRebalanceLot = async (lotId, actualKg) => {
    try {
      const res = await fetch(`/api/lots/${lotId}/rebalance?actualWeightKg=${actualKg}`, { method: "POST" });
      if (!res.ok) throw new Error("Rebalance failed");
      const data = await res.json();
      await refreshLedger();
      showToast(`Rebalanced! Freed ${data.freedKg} kg & auto-backfilled ${data.backfilledCount} standby lot(s).`);
    } catch {
      const lot = sandboxRef.current.harvests.find((h) => h.id === lotId);
      if (!lot || !lot.assignedTripId) return;
      const freedKg = Math.max(0, lot.weightKg - actualKg);
      lot.weightKg = actualKg;
      lot.crateCount = Math.max(1, Math.round(actualKg / 25));

      const tr = sandboxRef.current.trips.find((x) => x.id === lot.assignedTripId);
      tr.totalLoadedKg = Math.max(0, tr.totalLoadedKg - freedKg);

      let backfilledCount = 0;
      sandboxRef.current.harvests
        .filter((h) => h.status === "STANDBY" && h.targetMandi === tr.targetMandi)
        .forEach((sb) => {
          if (tr.totalLoadedKg + sb.weightKg <= tr.maxCapacityKg) {
            sb.assignedTripId = tr.id;
            sb.status = "POOLED_BACKFILL";
            sb.standbyDiscountApplied = true;
            tr.totalLoadedKg += sb.weightKg;
            backfilledCount++;
          }
        });

      const riders = sandboxRef.current.harvests.filter((h) => h.assignedTripId === tr.id);
      const netCost = Math.max(200, tr.totalTripCost - (tr.backhaulDiscountPool || 0));
      riders.forEach((m) => {
        let share = (m.weightKg / Math.max(1, tr.totalLoadedKg)) * netCost;
        if (m.standbyDiscountApplied) share *= 0.7;
        m.allocatedCost = Math.round(share * 100) / 100;
      });
      await refreshLedger();
      showToast(`Dawn Rebalance complete: Freed ${freedKg} kg, pulled ${backfilledCount} standby farmer(s) at 30% discount!`);
    }
  };

  const handleWeighbridgeSettle = async (tripId) => {
    const riders = harvests.filter((h) => h.assignedTripId === tripId);
    const weightPayload = {};
    riders.forEach((r) => {
      weightPayload[r.id] = Number(weighbridgeEdits[r.id] ?? r.verifiedWeightKg ?? r.weightKg);
    });
    try {
      const res = await fetch(`/api/trips/${tripId}/weighbridge-settle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(weightPayload)
      });
      if (!res.ok) throw new Error("Settle failed");
      await refreshLedger();
    } catch {
      const tr = sandboxRef.current.trips.find((x) => x.id === tripId);
      const sbRiders = sandboxRef.current.harvests.filter((h) => h.assignedTripId === tripId);
      let totalVer = 0;
      sbRiders.forEach((m) => {
        m.verifiedWeightKg = weightPayload[m.id] || m.weightKg;
        totalVer += m.verifiedWeightKg;
      });
      tr.totalLoadedKg = totalVer;
      const netCost = Math.max(200, tr.totalTripCost - (tr.backhaulDiscountPool || 0));
      sbRiders.forEach((m) => {
        let exact = totalVer > 0 ? (m.verifiedWeightKg / totalVer) * netCost : 0;
        if (m.standbyDiscountApplied) exact *= 0.7;
        exact = Math.round(exact * 100) / 100;
        const locked = m.escrowLockedAmount || m.allocatedCost;
        m.allocatedCost = exact;
        m.settlementDelta = Math.round((locked - exact) * 100) / 100;
        m.settlementStatus = "WEIGHBRIDGE_SETTLED";
      });
      tr.settlementState = "SETTLED_TO_DRIVER";
      await refreshLedger();
    }
    showToast(`Trip #${tripId} Weighbridge Escrow Settled & Driver Payout Released!`);
  };

  const handleDispatchIvr = async ({ laborerName, laborerPhone, shiftWindow }) => {
    const payload = {
      farmerName: user.fullName,
      village: user.village,
      cropType,
      laborerName,
      laborerPhone,
      radiusKm: 2.4,
      wageOffered: 350,
      shiftWindow,
      ivrStatus: "RINGING"
    };
    try {
      const res = await fetch("/api/ivr/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error("IVR failed");
      await refreshLedger();
    } catch {
      sandboxRef.current.ivrAlerts.unshift({ id: Date.now(), ...payload, dtmfKeyPressed: "" });
      await refreshLedger();
    }
    showToast(`Regional IVR Voice Call ringing on ${laborerPhone}!`);
  };

  const handleTriggerIvrDtmf = async (alertId, digits) => {
    try {
      const res = await fetch(`/api/ivr/webhook?alertId=${alertId}&digits=${digits}`, { method: "POST" });
      if (!res.ok) throw new Error("Webhook failed");
      await refreshLedger();
    } catch {
      const al = sandboxRef.current.ivrAlerts.find((x) => x.id === alertId);
      if (al) {
        al.dtmfKeyPressed = digits;
        al.ivrStatus = digits === "1" ? "ACCEPTED_KEY_1" : "DECLINED_KEY_2";
      }
      await refreshLedger();
    }
    showToast(`IVR Webhook received DTMF key '${digits}'!`);
  };

  const selectedVehicleMeta = VEHICLES.find((v) => v.name === vehicleChoice) || VEHICLES[0];
  const activeCropRate = apmcInfo.rates.find((r) => r.item === cropType) || apmcInfo.rates[0];
  const activeBio = useMemo(() => resolveCropBioPhysics(cropType), [cropType]);
  const liveReverseSched = useMemo(() => computeReverseScheduleClient(cropType, Number(crateCount)), [cropType, crateCount]);
  const estimatedGrossValue = Math.round((Number(weightKg) / 100) * (activeCropRate ? activeCropRate.modal : 2000));
  const loaderExtra = needsLoader ? 250 : 0;
  const projectedTransport = searchResult
    ? Math.round(searchResult.estimatedShare + loaderExtra)
    : selectedVehicleMeta.fare + loaderExtra;
  const estNetValue = Math.max(0, estimatedGrossValue - projectedTransport);
  const estSoloNetValue = Math.max(0, estimatedGrossValue - (selectedVehicleMeta.fare + loaderExtra));
  const estLocalNetValue = Math.round(estimatedGrossValue * 0.84);
  const poolVsSoloGain = estNetValue - estSoloNetValue;
  const poolVsLocalGain = estNetValue - estLocalNetValue;

  const avgSavingsPct = useMemo(() => {
    const pooledLots = harvests.filter((h) => h.status === "POOLED");
    if (!pooledLots.length) return 54;
    const ratios = pooledLots.map((h) => {
      const v = VEHICLES.find((veh) => veh.name.toLowerCase() === (h.vehicleChoice || "").toLowerCase()) || VEHICLES[1];
      return Math.max(0, Math.round(((v.fare - h.allocatedCost) / v.fare) * 100));
    });
    return Math.round(ratios.reduce((a, b) => a + b, 0) / ratios.length);
  }, [harvests]);

  const distanceToMandiKm = useMemo(
    () => haversineKm(farmCoords.lat, farmCoords.lng, apmcInfo.lat, apmcInfo.lng).toFixed(1),
    [farmCoords, apmcInfo]
  );

  const impactStats = useMemo(() => {
    const activeLots = harvests.filter((h) => !h.cancelled);
    const tripsAvoided = Math.max(0, activeLots.length - trips.length);
    const totalRupeesSaved = activeLots.reduce((acc, h) => {
      const v = VEHICLES.find((veh) => veh.name.toLowerCase() === (h.vehicleChoice || "").toLowerCase()) || VEHICLES[1];
      return acc + Math.max(0, v.fare - (h.allocatedCost || 0));
    }, 0);
    const routeSavedSum = trips.reduce((acc, tr) => acc + (tr.routeSavedKm || 0), 0);
    const co2SavedKg = Number(((tripsAvoided * 16.5 + routeSavedSum) * 0.21).toFixed(1));
    const workerHoursEmployed = squadRequests.reduce((acc, sr) => acc + sr.assignments.filter((a) => a.status !== "NO_SHOW").length * 4, 0);
    return { tripsAvoided, totalRupeesSaved: Math.round(totalRupeesSaved), co2SavedKg, workerHoursEmployed };
  }, [harvests, trips, squadRequests]);

  const filteredHarvests = useMemo(() => {
    const q = lotSearch.trim().toLowerCase();
    return harvests.filter((lot) => {
      const matchesStatus = lotStatusFilter === "ALL" || lot.status === lotStatusFilter;
      const matchesQuery =
        !q ||
        (lot.farmerName || "").toLowerCase().includes(q) ||
        (lot.village || "").toLowerCase().includes(q) ||
        (lot.cropType || "").toLowerCase().includes(q) ||
        (lot.pickupOtp || "").includes(q) ||
        (lot.apmcGatePassId || "").toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [harvests, lotSearch, lotStatusFilter]);

  const filteredRates = useMemo(() => {
    const q = vegSearch.trim().toLowerCase();
    return apmcInfo.rates.filter((r) => {
      const catMatch = vegCategoryFilter === "ALL" || r.category === vegCategoryFilter;
      const qMatch =
        !q ||
        r.item.toLowerCase().includes(q) ||
        (r.kn && r.kn.includes(q));
      return catMatch && qMatch;
    });
  }, [apmcInfo, vegCategoryFilter, vegSearch]);

  const bestMandiOffer = useMemo(() => {
    const baseWord = (cropType || "").split(" ")[0].toLowerCase();
    let best = null;
    Object.entries(TALUK_APMC_DIRECTORY).forEach(([tName, info]) => {
      info.rates.forEach((r) => {
        if (r.item.toLowerCase().includes(baseWord)) {
          if (!best || r.modal > best.modal) {
            best = { district: info.district, taluk: tName, mandiName: info.mandiName, modal: r.modal, item: r.item };
          }
        }
      });
    });
    return best;
  }, [cropType]);

  const handleJumpToRadarTrip = (trip) => {
    const matchedEntry = Object.entries(TALUK_APMC_DIRECTORY).find(
      ([, info]) => info.apmcId === trip.apmcCode || info.mandiName === trip.targetMandi
    );
    const targetTaluk = matchedEntry ? matchedEntry[0] : selectedTaluk;
    const info = TALUK_APMC_DIRECTORY[targetTaluk] || apmcInfo;

    setSelectedDistrict(info.district || selectedDistrict);
    setSelectedTaluk(targetTaluk);
    setSelectedMandi(trip.targetMandi);
    setPickupDate(trip.tripDate);
    setPickupSlot(trip.pickupSlot);
    setIsCustomSlot(!PICKUP_SLOTS.includes(trip.pickupSlot));
    setVehicleChoice(trip.vehicleType);
    setCropType(info.rates[0].item);
    setFarmCoords({ lat: trip.originLat, lng: trip.originLng });

    const remaining = Math.max(25, trip.maxCapacityKg - trip.totalLoadedKg);
    const suggestedKg = Math.min(Number(weightKg), remaining);
    setWeightKg(suggestedKg);
    setCrateCount(Math.max(1, Math.round(suggestedKg / 25)));
    setSearchResult(null);
    showToast(`Loaded ${info.district} → ${targetTaluk} (${trip.vehicleType}) corridor!`);
  };

  const handleExportDriverCsv = () => {
    const header = ["TripID", "Date", "Slot", "Vehicle", "Mandi", "Farmer", "Phone", "Village", "Crop", "Crates", "WeightKg", "OTP", "GatePassID", "ShareINR"];
    const rows = harvests.map((h) => [
      h.assignedTripId,
      h.harvestDate,
      h.pickupSlot,
      h.vehicleChoice,
      h.targetMandi,
      h.farmerName,
      h.phone,
      h.village,
      h.cropType,
      h.crateCount,
      h.weightKg,
      h.pickupOtp,
      h.apmcGatePassId,
      h.allocatedCost
    ]);
    const csv = [header, ...rows].map((row) => row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kisanshare-driver-manifest-${todayStr}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Driver manifest CSV downloaded!");
  };

  // ---------------- RENDER AUTH VIEW ----------------
  if (!user) {
    return (
      <div className="auth-shell">
        <div className="hero-showcase">
          <div className="d-flex justify-content-between align-items-center mb-3" style={{ position: "relative", zIndex: 1 }}>
            <span className="hero-pill mb-0">
              <span className="pulse-dot"></span> {t.heroBadge}
            </span>
            <button
              type="button"
              className="btn btn-sm btn-outline-light rounded-pill px-3"
              onClick={() => setLang(lang === "en" ? "kn" : "en")}
            >
              {lang === "en" ? "ಕನ್ನಡ" : "English"}
            </button>
          </div>

          <div className="mb-3 p-2 px-3 rounded-3" style={{ background: "rgba(253, 230, 138, 0.12)", border: "1px solid rgba(253, 230, 138, 0.25)", position: "relative", zIndex: 1 }}>
            <div className="small fw-bold" style={{ color: "#fde68a" }}>🙏 {t.tributeBadge}</div>
            <div className="small" style={{ color: "rgba(255,255,255,0.88)" }}>{t.tributeTitle}</div>
          </div>

          <h1 className="display-5 fw-bold mb-3" style={{ position: "relative", zIndex: 1, lineHeight: 1.12 }}>
            {t.heroTitle}
          </h1>
          <p className="fs-6 mb-4" style={{ color: "rgba(246, 244, 236, 0.85)", position: "relative", zIndex: 1, maxWidth: "50ch" }}>
            {t.heroDesc}
          </p>

          <div className="d-flex flex-wrap gap-2 mb-4" style={{ position: "relative", zIndex: 1 }}>
            <button type="button" className="btn-agri-saffron" onClick={() => handleEnterDemo("farmer")}>
              🌾 {t.quickDemoFarmer}
            </button>
            <button
              type="button"
              className="btn btn-outline-light rounded-3 px-3 fw-semibold"
              onClick={() => handleEnterDemo("market")}
            >
              📈 {t.mandiMarket}
            </button>
            <button
              type="button"
              className="btn btn-outline-light rounded-3 px-3 fw-semibold"
              onClick={() => handleEnterDemo("buyers")}
            >
              🤝 {t.directBuyers}
            </button>
            <button
              type="button"
              className="btn btn-outline-light rounded-3 px-3 fw-semibold"
              onClick={() => handleEnterDemo("labor")}
            >
              👷 {t.harvestSquads}
            </button>
            <button
              type="button"
              className="btn btn-outline-light rounded-3 px-3 fw-semibold"
              onClick={() => handleEnterDemo("driver")}
            >
              🚚 {t.quickDemoDriver}
            </button>
          </div>

          <div className="hero-stat-grid">
            <div className="hero-stat">
              <div className="hero-stat-val">45–68%</div>
              <div className="hero-stat-lbl">{t.statSavings}</div>
            </div>
            <div className="hero-stat">
              <div className="hero-stat-val">15 km</div>
              <div className="hero-stat-lbl">{t.statRadius}</div>
            </div>
            <div className="hero-stat">
              <div className="hero-stat-val">31 Dist.</div>
              <div className="hero-stat-lbl">{t.statGatePass}</div>
            </div>
          </div>
        </div>

        <div className="auth-card">
          <div className="d-flex align-items-center gap-3 mb-4">
            <div className="brand-mark">K</div>
            <div>
              <h4 className="mb-0 fw-bold">{t.brand}</h4>
              <div className="small text-muted">{t.subtitle}</div>
            </div>
          </div>

          <div className="segmented-tabs mb-4">
            <button
              type="button"
              className={`segmented-tab ${authMode === "signin" ? "active" : ""}`}
              onClick={() => { setAuthMode("signin"); setAuthError(""); }}
            >
              {t.signIn}
            </button>
            <button
              type="button"
              className={`segmented-tab ${authMode === "signup" ? "active" : ""}`}
              onClick={() => { setAuthMode("signup"); setAuthError(""); }}
            >
              {t.signUp}
            </button>
          </div>

          {authError && <div className="alert alert-danger py-2 small">{authError}</div>}

          <form onSubmit={handleAuthSubmit}>
            {authMode === "signup" && (
              <>
                <div className="mb-3">
                  <label className="agri-label">Farmer Full Name</label>
                  <input
                    type="text"
                    className="agri-input"
                    required
                    value={authForm.fullName}
                    onChange={(e) => setAuthForm({ ...authForm, fullName: e.target.value })}
                    placeholder="e.g., Manjunath Gowda"
                  />
                </div>
                <div className="row g-2 mb-3">
                  <div className="col-6">
                    <label className="agri-label">State</label>
                    <input
                      type="text"
                      className="agri-input"
                      required
                      value={authForm.state}
                      onChange={(e) => setAuthForm({ ...authForm, state: e.target.value })}
                    />
                  </div>
                  <div className="col-6">
                    <label className="agri-label">{t.districtLbl}</label>
                    <select
                      className="agri-select"
                      value={authForm.district}
                      onChange={(e) => {
                        const dist = e.target.value;
                        const firstTaluk = DISTRICT_DIRECTORY[dist].taluks[0];
                        setAuthForm({ ...authForm, district: dist, taluk: firstTaluk });
                      }}
                    >
                      {Object.keys(DISTRICT_DIRECTORY).map((dName) => (
                        <option key={dName} value={dName}>{dName}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="row g-2 mb-3">
                  <div className="col-6">
                    <label className="agri-label">{t.talukLbl} (Auto-Maps APMC)</label>
                    <select
                      className="agri-select"
                      value={authForm.taluk}
                      onChange={(e) => setAuthForm({ ...authForm, taluk: e.target.value })}
                    >
                      {(DISTRICT_DIRECTORY[authForm.district] || DISTRICT_DIRECTORY["Bengaluru Urban"]).taluks.map((talukKey) => (
                        <option key={talukKey} value={talukKey}>{talukKey}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-6">
                    <label className="agri-label">Village / Hobli</label>
                    <input
                      type="text"
                      className="agri-input"
                      required
                      value={authForm.village}
                      onChange={(e) => setAuthForm({ ...authForm, village: e.target.value })}
                    />
                  </div>
                </div>
              </>
            )}

            <div className="mb-3">
              <label className="agri-label">Mobile Number</label>
              <input
                type="text"
                className="agri-input"
                required
                value={authForm.phone}
                onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })}
                placeholder="9845123456"
              />
            </div>

            <div className="mb-4">
              <label className="agri-label">Password</label>
              <input
                type="password"
                className="agri-input"
                required
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                placeholder="••••••••"
              />
            </div>

            <button type="submit" className="btn-agri-primary w-100">
              {authMode === "signup" ? "Create Farmer Account & Enter" : "Enter KisanShare Portal"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ---------------- MAIN PORTAL ----------------
  return (
    <div>
      {/* TOP NAVIGATION */}
      <header className="top-nav">
        <div className="top-nav-inner">
          <div className="d-flex align-items-center gap-3">
            <div className="brand-mark">K</div>
            <div>
              <div className="d-flex align-items-center gap-2">
                <span className="fw-bold fs-5 font-display">{t.brand}</span>
                <span className={`status-pill ${apiMode === "live" ? "live" : "demo"}`}>
                  <span className="pulse-dot"></span>
                  {apiMode === "live" ? t.liveApi : t.sandboxMode}
                </span>
              </div>
              <div className="small text-muted">
                <strong>{lang === "kn" ? `ಶ್ರೀ/ಶ್ರೀಮತಿ ${user.fullName}` : `Sri / Smt. ${user.fullName}`}</strong> • {user.village}, {selectedTaluk} ({selectedDistrict})
              </div>
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <div className="segmented-tabs" style={{ overflowX: "auto", maxWidth: "100%" }}>
              <button
                type="button"
                className={`segmented-tab ${activeRole === "farmer" ? "active" : ""}`}
                onClick={() => setActiveRole("farmer")}
              >
                🌾 {t.farmerPortal}
              </button>
              <button
                type="button"
                className={`segmented-tab ${activeRole === "market" ? "active" : ""}`}
                onClick={() => setActiveRole("market")}
              >
                📈 {t.mandiMarket}
              </button>
              <button
                type="button"
                className={`segmented-tab ${activeRole === "buyers" ? "active" : ""}`}
                onClick={() => setActiveRole("buyers")}
              >
                🤝 {t.directBuyers}
              </button>
              <button
                type="button"
                className={`segmented-tab ${activeRole === "labor" ? "active" : ""}`}
                onClick={() => setActiveRole("labor")}
              >
                👷 {t.harvestSquads}
              </button>
              <button
                type="button"
                className={`segmented-tab ${activeRole === "ops" ? "active" : ""}`}
                onClick={() => setActiveRole("ops")}
              >
                📦 {t.smartOps}
              </button>
              <button
                type="button"
                className={`segmented-tab ${activeRole === "driver" ? "active" : ""}`}
                onClick={() => setActiveRole("driver")}
              >
                🚚 {t.driverPortal} ({trips.length})
              </button>
            </div>

            <button
              type="button"
              className={`btn-agri-outline py-2 px-3 small ${sunlightMode ? "border-dark bg-warning text-dark" : ""}`}
              onClick={() => setSunlightMode(!sunlightMode)}
              title="High-contrast outdoor daylight mode"
            >
              {sunlightMode ? "🌤️ Normal" : "☀️ Sunlight"}
            </button>

            <button
              type="button"
              className="btn-agri-outline py-2 px-3 small"
              onClick={() => setLang(lang === "en" ? "kn" : "en")}
            >
              {lang === "en" ? "ಕನ್ನಡ" : "EN"}
            </button>

            <button
              type="button"
              className="btn btn-outline-danger btn-sm rounded-3 px-3 py-2 fw-semibold"
              onClick={() => setUser(null)}
            >
              {t.signOut}
            </button>
          </div>
        </div>
      </header>

      <main className="app-container">
        {toastMsg && (
          <div className="alert alert-success d-flex align-items-center justify-content-between shadow-sm mb-3 rounded-3">
            <span>✅ {toastMsg}</span>
            <button type="button" className="btn-close btn-sm" onClick={() => setToastMsg("")}></button>
          </div>
        )}

        {(!isOnline || offlineQueue.length > 0) && (
          <div className="alert alert-warning d-flex flex-wrap align-items-center justify-content-between gap-2 shadow-sm mb-3 rounded-3">
            <span>
              📡 <strong>{isOnline ? "Back Online" : "Offline PWA Mode"}:</strong> {offlineQueue.length} booking(s) queued safely in local device storage.
            </span>
            {offlineQueue.length > 0 && (
              <button type="button" className="btn btn-sm btn-dark" onClick={handleSyncOfflineQueue}>
                🔄 Sync Queued Bookings ({offlineQueue.length})
              </button>
            )}
          </div>
        )}

        {/* FARMER HONOR TRIBUTE BANNER */}
        <section className="farmer-honor-banner">
          <div>
            <span className="honor-pill">🌾 {t.tributeBadge}</span>
            <div className="fw-bold fs-6 mt-2">{t.respectGreeting}, {user.fullName} 🙏</div>
            <div className="small" style={{ color: "rgba(254, 252, 232, 0.85)" }}>{t.farmerHonorQuote}</div>
          </div>
          <div className="d-flex flex-wrap align-items-center gap-2">
            <span className="badge bg-success px-2 py-2">★ {user.reliabilityScore || 4.9} Reliability</span>
            <span className="badge bg-light text-dark px-2 py-2">31 Karnataka Districts</span>
            <button
              type="button"
              className="btn-voice"
              onClick={() => speakText(`${t.respectGreeting} ${user.fullName}. ${t.farmerHonorQuote}`)}
            >
              🔊 {lang === "kn" ? "ಗೌರವ ಸಂದೇಶ" : "Honor Note"}
            </button>
          </div>
        </section>

        {/* KPI SUMMARY STRIP */}
        <section className="kpi-strip">
          <div className="kpi-tile">
            <div>
              <div className="agri-label mb-1">Active Pool Trips</div>
              <div className="fs-4 fw-bold font-display">{trips.length} Corridors</div>
            </div>
            <div className="kpi-icon" style={{ background: "var(--emerald-soft)", color: "var(--emerald)" }}>🚛</div>
          </div>

          <div className="kpi-tile">
            <div>
              <div className="agri-label mb-1">Avg. Freight Saved</div>
              <div className="fs-4 fw-bold font-display" style={{ color: "var(--emerald)" }}>{avgSavingsPct}%</div>
            </div>
            <div className="kpi-icon" style={{ background: "var(--saffron-soft)", color: "var(--saffron)" }}>💸</div>
          </div>

          <div className="kpi-tile">
            <div>
              <div className="agri-label mb-1">Selected Mandi Rate</div>
              <div className="fs-4 fw-bold font-display font-mono">
                ₹{activeCropRate ? activeCropRate.modal : 1850}<span className="fs-6 fw-normal text-muted">/qtl</span>
              </div>
            </div>
            <div className="kpi-icon" style={{ background: "var(--gold-soft)", color: "#a16207" }}>📈</div>
          </div>

          <div className="kpi-tile">
            <div>
              <div className="agri-label mb-1">Booked Harvest Lots</div>
              <div className="fs-4 fw-bold font-display">{harvests.length} Gate Passes</div>
            </div>
            <div className="kpi-icon" style={{ background: "#eef2ff", color: "#3730a3" }}>🎫</div>
          </div>
        </section>

        {/* ---------------- VIEW A: LIVE MANDI BROKERAGE SANDBOX ---------------- */}
        {activeRole === "market" && (
          <BrokerageMarketView
            rates={apmcInfo.rates}
            selectedCrop={cropType}
            onSelectCrop={(c) => setCropType(c)}
            selectedDistrict={selectedDistrict}
            mandiName={selectedMandi}
            lang={lang}
            onJumpToTransport={() => setActiveRole("farmer")}
            onJumpToBuyers={() => setActiveRole("buyers")}
          />
        )}

        {/* ---------------- VIEW B: DIRECT FARM-GATE BUYERS ---------------- */}
        {activeRole === "buyers" && (
          <DirectBuyersView
            rates={apmcInfo.rates}
            cropType={cropType}
            onSelectCrop={(c) => setCropType(c)}
            weightKg={weightKg}
            onChangeWeight={(w) => {
              setWeightKg(w);
              setCrateCount(Math.max(1, Math.round(w / 25)));
            }}
            pooledTransportEst={projectedTransport}
            user={user}
            selectedTaluk={selectedTaluk}
            lang={lang}
            onShowToast={showToast}
          />
        )}

        {/* ---------------- VIEW C: ON-DEMAND HARVEST SQUADS (5 KM) ---------------- */}
        {activeRole === "labor" && (
          <HarvestSquadsView
            crateCount={crateCount}
            cropType={cropType}
            pickupDate={pickupDate}
            user={user}
            selectedTaluk={selectedTaluk}
            lang={lang}
            onShowToast={showToast}
            ivrAlerts={ivrAlerts}
            onDispatchIvr={handleDispatchIvr}
            onTriggerIvrDtmf={handleTriggerIvrDtmf}
            workers={workers}
            squadRequests={squadRequests}
            payouts={payouts}
            onCreateSquadRequest={handleCreateSquadRequest}
            onCheckInWorker={handleCheckInWorker}
            onCheckOutWorker={handleCheckOutWorker}
            onMarkNoShow={handleMarkNoShow}
          />
        )}

        {/* ---------------- VIEW D: CRATES, BACKHAUL & STANDBY REBALANCE ---------------- */}
        {activeRole === "ops" && (
          <SmartOpsView
            trips={trips}
            harvests={harvests}
            crates={crates}
            backhaulOrders={backhaulOrders}
            fareAdjustments={fareAdjustments}
            smsNotifications={smsNotifications}
            disputes={disputes}
            impactStats={impactStats}
            onOrderBackhaul={handleOrderBackhaul}
            onReserveCrates={handleReserveCrates}
            onAdvanceCrate={handleAdvanceCrate}
            onRebalanceLot={handleRebalanceLot}
            user={user}
          />
        )}

        {/* ---------------- VIEW 1: DRIVER MANIFEST ---------------- */}
        {activeRole === "driver" && (
          <section>
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <div>
                <h4 className="fw-bold mb-0">{t.driverManifestTitle}</h4>
                <span className="small text-muted">Click "Verify OTP" at each farm pickup to mark crates loaded</span>
              </div>
              <div className="d-flex gap-2">
                <button type="button" className="btn-agri-outline py-2 px-3 small" onClick={handleExportDriverCsv}>
                  📥 Export CSV
                </button>
                <button type="button" className="btn-agri-outline py-2 px-3 small" onClick={() => window.print()}>
                  🖨️ Print Route Sheet
                </button>
              </div>
            </div>

            {trips.length === 0 ? (
              <div className="agri-card p-5 text-center text-muted">
                No pooled trips scheduled yet. Switch to Farmer Dispatch to create the first load!
              </div>
            ) : (
              <div className="row g-3">
                {trips.map((trip) => {
                  const riders = harvests.filter((h) => h.assignedTripId === trip.id);
                  const pct = Math.min(100, Math.round((trip.totalLoadedKg / trip.maxCapacityKg) * 100));
                  const loadedCount = riders.filter((r) => !!verifiedOtps[r.id]).length;
                  return (
                    <div key={trip.id} className="col-12">
                      <div className="agri-card">
                        <div className="agri-card-header flex-wrap">
                          <div className="d-flex align-items-center gap-2 flex-wrap">
                            <span className="badge bg-dark font-mono px-2 py-2">TRIP #{trip.id}</span>
                            <VehicleIllustration type={trip.vehicleType} active={true} />
                            <span className="fw-bold fs-6">{trip.vehicleType}</span>
                            <span className="text-muted">→</span>
                            <span className="fw-bold text-success">{trip.targetMandi}</span>
                            <code className="small">{trip.apmcCode}</code>
                          </div>
                          <div className="d-flex align-items-center gap-2 flex-wrap">
                            <span className="small text-muted fw-semibold">{trip.tripDate} • {trip.pickupSlot}</span>
                            <span className="badge bg-warning text-dark font-mono">Driver ★ {trip.driverReliabilityScore || 4.9}</span>
                            {((trip.spoilagePriorityScore || (riders.some((r) => /tomato|spinach|palak|beans|okra/i.test(r.cropType)) ? 3 : 1)) >= 3) && (
                              <span className="badge bg-danger">🔥 Perishable Tier-1</span>
                            )}
                            <span className="badge bg-secondary font-mono">{loadedCount}/{riders.length} Loaded</span>
                            <span className="badge bg-success fs-6 font-mono">Payout ₹{trip.totalTripCost}</span>
                            <button type="button" className="btn btn-sm btn-outline-dark py-0 px-2" onClick={() => handleOptimizeRoute(trip.id)}>
                              🧭 NN + 2-Opt Order {trip.routeSavedKm ? `(-${trip.routeSavedKm} km)` : ""}
                            </button>
                            <button type="button" className="btn btn-sm btn-outline-warning text-dark py-0 px-2" onClick={() => handleCutoffLock(trip.id)}>
                              ⏰ Lock Cutoff
                            </button>
                          </div>
                        </div>

                        <div className="agri-card-body">
                          <div className="corridor-track mb-3">
                            <span className="small fw-bold text-success" style={{ zIndex: 1 }}>🌾 {riders.length} Farm Pickups • Cutoff: {trip.hardPickupCutoffTime || "06:30 AM"}</span>
                            <span className="corridor-truck-glide">🚚</span>
                            <span className="small fw-bold" style={{ color: "var(--saffron)", zIndex: 1 }}>🏛️ Auction: {trip.auctionDeadlineTime || "08:00 AM"}</span>
                          </div>

                          {/* UNIFIED MANDI ENTRY QR & BACKHAUL SUMMARY */}
                          <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 p-3 rounded-3 border mb-3" style={{ background: "var(--bg-subtle)" }}>
                            <div>
                              <div className="agri-label mb-1">Unified APMC Gate Entry Manifest (1-Scan Security Clearance)</div>
                              <div className="font-mono fw-bold">{trip.unifiedEntryQrCode || `APMC-QR-${trip.apmcCode}-T${trip.id}`}</div>
                              <div className="small text-muted mt-1">
                                Slack Buffer: <strong>{trip.slackBufferKg || Math.round(trip.maxCapacityKg * 0.15)} kg</strong> • Backhaul Rebate Pool: <strong className="text-success">₹{trip.backhaulDiscountPool || 0}</strong> • Settlement: <span className="badge bg-dark">{trip.settlementState || "OPEN"}</span>
                              </div>
                            </div>
                            <DeterministicQr code={trip.unifiedEntryQrCode || `APMC-QR-${trip.apmcCode}-T${trip.id}`} />
                          </div>

                          <div className="mb-4">
                            <LoadBayVisualizer
                              maxCap={trip.maxCapacityKg}
                              existingRiders={riders}
                              yourWeight={0}
                            />
                            <div className="small text-muted mt-1">
                              Total Payload: <strong>{trip.totalLoadedKg} / {trip.maxCapacityKg} kg ({pct}%)</strong>
                            </div>
                          </div>

                          <div className="stop-timeline">
                            {riders.map((r, idx) => {
                              const isVerified = !!verifiedOtps[r.id];
                              return (
                                <div key={r.id} className="stop-node">
                                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 p-3 rounded-3 border" style={{ background: isVerified ? "var(--emerald-soft)" : "#fff" }}>
                                    <div>
                                      <div className="d-flex align-items-center gap-2">
                                        <span className="badge bg-secondary">Stop {idx + 1}</span>
                                        <strong>{r.farmerName}</strong>
                                        <span className="small text-muted">📞 {r.phone}</span>
                                      </div>
                                      <div className="small mt-1">
                                        📍 <strong>{r.village}</strong> ({r.latitude}, {r.longitude}) •{" "}
                                        <strong>{r.cropType}</strong> — {r.crateCount} crates ({r.weightKg} kg)
                                      </div>
                                      <div className="small text-muted mt-1">
                                        Gate Pass: <code>{r.apmcGatePassId}</code> • Share: <strong className="text-success">₹{r.allocatedCost}</strong>
                                      </div>
                                    </div>
                                    <div className="d-flex align-items-center gap-2">
                                      <div className="text-center px-3 py-1 rounded-2 border bg-light">
                                        <div style={{ fontSize: "0.65rem", fontWeight: 700 }} className="text-muted">OTP</div>
                                        <div className="font-mono fw-bold" style={{ color: "var(--saffron)" }}>{r.pickupOtp}</div>
                                      </div>
                                      <button
                                        type="button"
                                        className={isVerified ? "btn btn-success btn-sm fw-semibold" : "btn-agri-outline py-1 px-3 small"}
                                        onClick={() => setVerifiedOtps({ ...verifiedOtps, [r.id]: !isVerified })}
                                      >
                                        {isVerified ? "✓ Loaded" : "Verify OTP"}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}

                            <div className="stop-node mandi-dest">
                              <div className="p-2 px-3 rounded-3 border" style={{ background: "var(--saffron-soft)", borderColor: "#f3c7a7" }}>
                                <strong>🏛️ Final Destination: {trip.targetMandi}</strong> ({trip.apmcCode}) — Scan Unified Manifest QR at Gate
                              </div>
                            </div>
                          </div>

                          {/* MODULE 6: TWO-STAGE WEIGHBRIDGE ESCROW SETTLEMENT */}
                          {riders.length > 0 && (
                            <div className="mt-3 p-3 rounded-3 border" style={{ background: "#f8fafc" }}>
                              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                                <div>
                                  <div className="fw-bold small">⚖️ Two-Stage APMC Weighbridge Escrow Settlement</div>
                                  <div className="text-muted" style={{ fontSize: "0.73rem" }}>
                                    Enter actual weighbridge kg per farmer at mandi drop-off to compute rupee-exact proportional split & UPI refund/top-up.
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  className="btn-agri-primary py-1 px-3 small"
                                  onClick={() => handleWeighbridgeSettle(trip.id)}
                                >
                                  ⚖️ Verify Weights & Settle Escrow
                                </button>
                              </div>
                              <div className="row g-2">
                                {riders.map((r) => (
                                  <div key={r.id} className="col-md-4 col-sm-6">
                                    <div className="p-2 rounded-2 border bg-white small">
                                      <div className="fw-bold">{r.farmerName} ({r.microZone || "ZONE"})</div>
                                      <div className="d-flex align-items-center gap-2 mt-1">
                                        <span className="text-muted">Actual kg:</span>
                                        <input
                                          type="number"
                                          className="agri-input py-0 px-2 small font-mono"
                                          style={{ width: "85px" }}
                                          value={weighbridgeEdits[r.id] ?? r.verifiedWeightKg ?? r.weightKg}
                                          onChange={(e) => setWeighbridgeEdits({ ...weighbridgeEdits, [r.id]: e.target.value })}
                                        />
                                      </div>
                                      <div className="mt-1 font-mono" style={{ fontSize: "0.72rem" }}>
                                        Final: <strong className="text-success">₹{r.allocatedCost}</strong>{" "}
                                        {r.settlementStatus === "WEIGHBRIDGE_SETTLED" && (
                                          <span className="badge bg-success ms-1">
                                            {r.settlementDelta >= 0 ? `Refund ₹${r.settlementDelta}` : `Topup ₹${Math.abs(r.settlementDelta)}`}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ---------------- VIEW 2: FARMER DISPATCH ---------------- */}
        {activeRole === "farmer" && (
          <>
            {/* LIVE CORRIDOR RADAR */}
            {trips.length > 0 && (
              <section className="mb-3">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="agri-label mb-0">📡 Live Corridor Pool Radar (Click any open truck to load its route)</span>
                  <span className="small text-muted">{trips.length} active shared vehicles</span>
                </div>
                <div className="radar-strip">
                  {trips.map((trip) => {
                    const freeKg = Math.max(0, trip.maxCapacityKg - trip.totalLoadedKg);
                    const pct = Math.min(100, Math.round((trip.totalLoadedKg / trip.maxCapacityKg) * 100));
                    const isSameMandi = trip.targetMandi === selectedMandi && trip.vehicleType === vehicleChoice;
                    return (
                      <div key={trip.id} className={`radar-card ${isSameMandi ? "active-taluk" : ""}`}>
                        <div className="d-flex justify-content-between align-items-start gap-2">
                          <div className="d-flex align-items-center gap-2">
                            <VehicleIllustration type={trip.vehicleType} active={isSameMandi} />
                            <div>
                              <div className="fw-bold small">{trip.vehicleType} • #{trip.id}</div>
                              <div className="text-muted" style={{ fontSize: "0.75rem" }}>{trip.targetMandi}</div>
                            </div>
                          </div>
                          <span className={`badge font-mono ${freeKg > 50 ? "bg-success" : "bg-secondary"}`}>
                            {freeKg} kg free
                          </span>
                        </div>
                        <div className="progress" style={{ height: "6px", background: "#e5decb" }}>
                          <div className="progress-bar bg-success" style={{ width: `${pct}%` }}></div>
                        </div>
                        <div className="d-flex justify-content-between align-items-center">
                          <span className="text-muted" style={{ fontSize: "0.72rem" }}>{trip.pickupSlot}</span>
                          <button
                            type="button"
                            className="btn-agri-outline py-1 px-2"
                            style={{ fontSize: "0.74rem" }}
                            onClick={() => handleJumpToRadarTrip(trip)}
                          >
                            Load & Join →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <div className="main-grid mb-4">
              {/* LEFT COLUMN: CONFIGURATOR */}
              <div className="d-flex flex-column gap-3">
                <form onSubmit={handleSearchTrucks} className="agri-card">
                  <div className="agri-card-header">
                    <span className="fw-bold">1. {t.talukMandiTitle}</span>
                    <code className="small">{apmcInfo.apmcId}</code>
                  </div>
                  <div className="agri-card-body">
                    <div className="row g-2 mb-3">
                      <div className="col-sm-4">
                        <label className="agri-label">{t.districtLbl}</label>
                        <select
                          className="agri-select"
                          value={selectedDistrict}
                          onChange={(e) => {
                            const nextDist = e.target.value;
                            const distObj = DISTRICT_DIRECTORY[nextDist];
                            const firstTaluk = distObj.taluks[0];
                            const info = TALUK_APMC_DIRECTORY[firstTaluk];
                            setSelectedDistrict(nextDist);
                            setSelectedTaluk(firstTaluk);
                            setSelectedMandi(info.mandiName);
                            setCropType(info.rates[0].item);
                            setFarmCoords({ lat: info.defaultFarmLat, lng: info.defaultFarmLng });
                            setSearchResult(null);
                          }}
                        >
                          {Object.keys(DISTRICT_DIRECTORY).map((dKey) => (
                            <option key={dKey} value={dKey}>{dKey}</option>
                          ))}
                        </select>
                      </div>
                      <div className="col-sm-4">
                        <label className="agri-label">{t.talukLbl}</label>
                        <select
                          className="agri-select"
                          value={selectedTaluk}
                          onChange={(e) => {
                            const nextTaluk = e.target.value;
                            const info = TALUK_APMC_DIRECTORY[nextTaluk];
                            setSelectedTaluk(nextTaluk);
                            setSelectedMandi(info.mandiName);
                            setCropType(info.rates[0].item);
                            setFarmCoords({ lat: info.defaultFarmLat, lng: info.defaultFarmLng });
                            setSearchResult(null);
                          }}
                        >
                          {districtInfo.taluks.map((talukKey) => (
                            <option key={talukKey} value={talukKey}>{talukKey}</option>
                          ))}
                        </select>
                      </div>
                      <div className="col-sm-4">
                        <label className="agri-label">{t.mandiLbl}</label>
                        <input
                          type="text"
                          className="agri-input"
                          value={selectedMandi}
                          onChange={(e) => { setSelectedMandi(e.target.value); setSearchResult(null); }}
                        />
                      </div>
                    </div>

                    {/* QUICK VILLAGE PIN PRESETS */}
                    <div className="mb-3">
                      <label className="agri-label">Quick Pickup Village Pin ({distanceToMandiKm} km to APMC)</label>
                      <div className="d-flex flex-wrap gap-2">
                        {apmcInfo.villages.map((v) => {
                          const isSelected = Math.abs(farmCoords.lat - v.lat) < 0.002 && Math.abs(farmCoords.lng - v.lng) < 0.002;
                          return (
                            <button
                              key={v.name}
                              type="button"
                              className={`btn btn-sm rounded-pill ${isSelected ? "btn-success" : "btn-outline-secondary"}`}
                              onClick={() => {
                                setFarmCoords({ lat: v.lat, lng: v.lng });
                                setSearchResult(null);
                              }}
                            >
                              📍 {v.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="row g-2 mb-3">
                      <div className="col-sm-5">
                        <label className="agri-label">{t.dateLbl}</label>
                        <input
                          type="date"
                          className="agri-input"
                          value={pickupDate}
                          onChange={(e) => { setPickupDate(e.target.value); setSearchResult(null); }}
                        />
                      </div>
                      <div className="col-sm-7">
                        <div className="d-flex justify-content-between align-items-center mb-1">
                          <label className="agri-label mb-0">{t.slotLbl}</label>
                          <button
                            type="button"
                            className="btn btn-link p-0 small fw-semibold text-success text-decoration-none"
                            onClick={() => {
                              const nextCustom = !isCustomSlot;
                              setIsCustomSlot(nextCustom);
                              if (nextCustom) {
                                setPickupSlot(`${formatTime12h(customStartTime)} - ${formatTime12h(customEndTime)}`);
                              } else {
                                setPickupSlot(PICKUP_SLOTS[0]);
                              }
                              setSearchResult(null);
                            }}
                          >
                            {isCustomSlot ? t.presetSlotBtn : t.customSlotBtn}
                          </button>
                        </div>

                        {!isCustomSlot ? (
                          <select
                            className="agri-select"
                            value={pickupSlot}
                            onChange={(e) => { setPickupSlot(e.target.value); setSearchResult(null); }}
                          >
                            {PICKUP_SLOTS.map((slot) => (
                              <option key={slot} value={slot}>{slot}</option>
                            ))}
                          </select>
                        ) : (
                          <div className="custom-slot-box">
                            <div className="row g-2 mb-2">
                              <div className="col-6">
                                <div className="text-muted" style={{ fontSize: "0.7rem", fontWeight: 700 }}>START</div>
                                <input
                                  type="time"
                                  className="agri-input py-1 px-2 small"
                                  value={customStartTime}
                                  onChange={(e) => {
                                    setCustomStartTime(e.target.value);
                                    setPickupSlot(`${formatTime12h(e.target.value)} - ${formatTime12h(customEndTime)}`);
                                    setSearchResult(null);
                                  }}
                                />
                              </div>
                              <div className="col-6">
                                <div className="text-muted" style={{ fontSize: "0.7rem", fontWeight: 700 }}>END</div>
                                <input
                                  type="time"
                                  className="agri-input py-1 px-2 small"
                                  value={customEndTime}
                                  onChange={(e) => {
                                    setCustomEndTime(e.target.value);
                                    setPickupSlot(`${formatTime12h(customStartTime)} - ${formatTime12h(e.target.value)}`);
                                    setSearchResult(null);
                                  }}
                                />
                              </div>
                            </div>
                            <input
                              type="text"
                              className="agri-input py-1 px-2 small font-mono"
                              value={pickupSlot}
                              onChange={(e) => { setPickupSlot(e.target.value); setSearchResult(null); }}
                              placeholder="e.g., 06:15 AM - 08:15 AM"
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* VISUAL VEHICLE SELECTOR */}
                    <div className="mb-4">
                      <label className="agri-label">{t.vehicleLbl}</label>
                      <div className="vehicle-grid">
                        {VEHICLES.map((v) => {
                          const isSelected = vehicleChoice === v.name;
                          return (
                            <button
                              key={v.name}
                              type="button"
                              className={`vehicle-option ${isSelected ? "selected" : ""}`}
                              onClick={() => { setVehicleChoice(v.name); setSearchResult(null); }}
                            >
                              <div className="d-flex justify-content-between align-items-center mb-1">
                                <VehicleIllustration type={v.name} active={isSelected} />
                                <span className="badge bg-light text-dark border font-mono">₹{v.fare}</span>
                              </div>
                              <div className="fw-bold small">{v.label}</div>
                              <div className="text-muted" style={{ fontSize: "0.74rem" }}>{v.tag} • {v.cap} kg</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <hr style={{ borderColor: "var(--border-warm)" }} />

                    <div className="fw-bold mb-2">2. {t.cropLoadTitle}</div>
                    <div className="row g-2 mb-3">
                      <div className="col-sm-6">
                        <label className="agri-label">{t.cropLbl}</label>
                        <select
                          className="agri-select"
                          value={cropType}
                          onChange={(e) => setCropType(e.target.value)}
                        >
                          {apmcInfo.rates.map((r) => (
                            <option key={r.item} value={r.item}>
                              {lang === "kn" && r.kn ? `${r.kn} — ${r.item}` : r.item} (₹{r.modal}/qtl)
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-sm-6">
                        <label className="agri-label">{t.weightLbl} — Max {selectedVehicleMeta.cap} kg</label>
                        <input
                          type="number"
                          min="20"
                          max={selectedVehicleMeta.cap}
                          className="agri-input font-mono fw-bold"
                          value={weightKg}
                          onChange={(e) => {
                            const val = Math.max(10, Math.min(selectedVehicleMeta.cap, Number(e.target.value) || 0));
                            setWeightKg(val);
                            setCrateCount(Math.max(1, Math.round(val / 25)));
                            setSearchResult(null);
                          }}
                        />
                      </div>
                    </div>

                    <div className="mb-3 p-3 rounded-3" style={{ background: "var(--bg-subtle)" }}>
                      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                        <div className="btn-group btn-group-sm">
                          <button
                            type="button"
                            className={`btn ${volumeUnit === "CRATES" ? "btn-success" : "btn-outline-secondary"}`}
                            onClick={() => setVolumeUnit("CRATES")}
                          >
                            Crates (~25 kg)
                          </button>
                          <button
                            type="button"
                            className={`btn ${volumeUnit === "QUINTALS" ? "btn-success" : "btn-outline-secondary"}`}
                            onClick={() => setVolumeUnit("QUINTALS")}
                          >
                            Quintals (100 kg)
                          </button>
                        </div>
                        <span className="small font-mono text-muted">
                          {crateCount} crates = {(weightKg / 100).toFixed(2)} qtl ({weightKg} kg / {selectedVehicleMeta.cap} kg)
                        </span>
                      </div>

                      {volumeUnit === "CRATES" ? (
                        <input
                          type="range"
                          min="1"
                          max={Math.floor(selectedVehicleMeta.cap / 25)}
                          value={crateCount}
                          className="agri-range"
                          onChange={(e) => {
                            const c = Number(e.target.value);
                            setCrateCount(c);
                            setWeightKg(c * 25);
                            setSearchResult(null);
                          }}
                        />
                      ) : (
                        <div className="d-flex align-items-center gap-2">
                          <label className="small fw-bold mb-0">Quintals:</label>
                          <input
                            type="number"
                            step="0.25"
                            min="0.25"
                            max={(selectedVehicleMeta.cap / 100).toFixed(2)}
                            className="agri-input py-1 px-2 small font-mono fw-bold"
                            style={{ width: "120px" }}
                            value={(weightKg / 100).toFixed(2)}
                            onChange={(e) => {
                              const qtl = Math.max(0.25, Math.min(selectedVehicleMeta.cap / 100, Number(e.target.value) || 0.25));
                              const kg = Math.round(qtl * 100);
                              setWeightKg(kg);
                              setCrateCount(Math.max(1, Math.round(kg / 25)));
                              setSearchResult(null);
                            }}
                          />
                          <span className="small text-muted">→ Auto-converts to <strong>{crateCount} crates</strong></span>
                        </div>
                      )}
                    </div>

                    {/* WEATHER ALERT BEFORE HARVEST WINDOW */}
                    <div className="mb-3 p-2 px-3 rounded-3 small border d-flex flex-wrap justify-content-between align-items-center gap-2" style={{ background: "#fffbeb", borderColor: "#fcd34d" }}>
                      <div>
                        🌦️ <strong>Harvest Weather Advisory ({selectedTaluk}):</strong> Clear dawn window (05:30–10:00 AM); drizzle risk after 3 PM.
                      </div>
                      <button type="button" className="btn btn-sm btn-warning text-dark fw-semibold py-0 px-2" onClick={handleWeatherReschedule}>
                        📅 1-Tap Weather Shift (Keep Pool)
                      </button>
                    </div>

                    <div className="mb-3 p-2 px-3 rounded-3 border small" style={{ background: "#f8fafc" }}>
                      <div className="d-flex flex-wrap justify-content-between align-items-center gap-1">
                        <span>🧪 <strong>Bio-Physics:</strong> Ethylene <b>{activeBio.ethyleneEmission}</b> • Sensitivity <b>{activeBio.ethyleneSensitivity}</b></span>
                        <span className="badge bg-dark font-mono">{activeBio.stackingNote}</span>
                      </div>
                      <div className="d-flex flex-wrap justify-content-between text-muted mt-1" style={{ fontSize: "0.73rem" }}>
                        <span>🏛️ Auction: <strong>{liveReverseSched.auctionWindow}</strong></span>
                        <span className="text-danger fw-bold">⏰ Hard Pickup Cutoff: {liveReverseSched.hardPickupCutoffTime}</span>
                      </div>
                    </div>

                    <div className="d-flex justify-content-between align-items-center p-2 px-3 rounded-3 border mb-2 bg-white">
                      <div>
                        <div className="fw-semibold small">Add Farm Loading Helper (+₹250)</div>
                        <div className="text-muted" style={{ fontSize: "0.73rem" }}>Driver brings 1 loader to stack crates from field</div>
                      </div>
                      <div className="form-check form-switch m-0">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          style={{ width: "2.5em", height: "1.3em", cursor: "pointer" }}
                          checked={needsLoader}
                          onChange={(e) => setNeedsLoader(e.target.checked)}
                        />
                      </div>
                    </div>

                    <div className="d-flex justify-content-between align-items-center p-2 px-3 rounded-3 border mb-2 bg-white">
                      <div>
                        <div className="fw-semibold small">Reserve {crateCount} FPO Plastic Crates (RPC Escrow)</div>
                        <div className="text-muted" style={{ fontSize: "0.73rem" }}>₹{crateCount * 50} refundable UPI hold • Prevents 15% sack bruising</div>
                      </div>
                      <div className="form-check form-switch m-0">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          style={{ width: "2.5em", height: "1.3em", cursor: "pointer" }}
                          checked={reserveRpcCrates}
                          onChange={(e) => setReserveRpcCrates(e.target.checked)}
                        />
                      </div>
                    </div>

                    <div className="d-flex justify-content-between align-items-center p-2 px-3 rounded-3 border mb-2 bg-white">
                      <div>
                        <div className="fw-semibold small">Standby Backfill Tier (-30% Freight)</div>
                        <div className="text-muted" style={{ fontSize: "0.73rem" }}>For flexible crops (Ragi/Onion/Pulses) filling dawn under-harvest slots</div>
                      </div>
                      <div className="form-check form-switch m-0">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          style={{ width: "2.5em", height: "1.3em", cursor: "pointer" }}
                          checked={standbyMode}
                          onChange={(e) => setStandbyMode(e.target.checked)}
                        />
                      </div>
                    </div>

                    <div className="p-2 px-3 rounded-3 border mb-3 bg-white">
                      <div className="d-flex justify-content-between align-items-center">
                        <div>
                          <div className="fw-semibold small">🏘️ Village Anchor Proxy Mode (2% Commission)</div>
                          <div className="text-muted" style={{ fontSize: "0.73rem" }}>Log harvest on behalf of a neighbor without a smartphone</div>
                        </div>
                        <div className="form-check form-switch m-0">
                          <input
                            className="form-check-input"
                            type="checkbox"
                            style={{ width: "2.5em", height: "1.3em", cursor: "pointer" }}
                            checked={villageAnchorMode}
                            onChange={(e) => setVillageAnchorMode(e.target.checked)}
                          />
                        </div>
                      </div>
                      {villageAnchorMode && (
                        <div className="row g-2 mt-2 pt-2 border-top">
                          <div className="col-6">
                            <input
                              type="text"
                              className="agri-input py-1 px-2 small"
                              placeholder="Neighbor Farmer Name"
                              value={proxyFarmerName}
                              onChange={(e) => setProxyFarmerName(e.target.value)}
                            />
                          </div>
                          <div className="col-6">
                            <input
                              type="text"
                              className="agri-input py-1 px-2 small font-mono"
                              placeholder="Neighbor Mobile (10-digit)"
                              value={proxyFarmerPhone}
                              onChange={(e) => setProxyFarmerPhone(e.target.value)}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 3-WAY NET TAKE-HOME COMPARISON: POOL VS SOLO VS LOCAL */}
                    <div className="p-3 rounded-3 mb-3" style={{ background: "var(--emerald-soft)", border: "1px solid #b7e4c7" }}>
                      <div className="d-flex justify-content-between small mb-2">
                        <span className="fw-bold">⚖️ 3-Way Net Take-Home ({weightKg} kg {cropType.split(" ")[0]})</span>
                        <strong className="font-mono text-muted">Mandi Gross: ₹{estimatedGrossValue.toLocaleString("en-IN")}</strong>
                      </div>
                      <div className="row g-2 text-center mb-2">
                        <div className="col-4">
                          <div className="p-2 rounded-2 bg-white border border-success">
                            <div className="text-muted" style={{ fontSize: "0.68rem" }}>Pooled APMC</div>
                            <div className="fw-bold font-mono text-success">₹{estNetValue.toLocaleString("en-IN")}</div>
                          </div>
                        </div>
                        <div className="col-4">
                          <div className="p-2 rounded-2 bg-white border">
                            <div className="text-muted" style={{ fontSize: "0.68rem" }}>Solo Truck</div>
                            <div className="fw-bold font-mono text-secondary">₹{estSoloNetValue.toLocaleString("en-IN")}</div>
                          </div>
                        </div>
                        <div className="col-4">
                          <div className="p-2 rounded-2 bg-white border">
                            <div className="text-muted" style={{ fontSize: "0.68rem" }}>Sell Locally</div>
                            <div className="fw-bold font-mono text-dark">₹{estLocalNetValue.toLocaleString("en-IN")}</div>
                          </div>
                        </div>
                      </div>
                      <div className="small text-success fw-semibold">
                        🏆 Pool Advantage: {poolVsSoloGain > 0 ? `+₹${poolVsSoloGain.toLocaleString("en-IN")} vs Solo` : "Search pool to unlock split savings"} • {poolVsLocalGain >= 0 ? `+₹${poolVsLocalGain.toLocaleString("en-IN")} vs Local Gate` : `Local Gate nets +₹${Math.abs(poolVsLocalGain).toLocaleString("en-IN")} (₹0 haul)`}
                      </div>
                      <div className="d-flex flex-wrap gap-2 mt-2 pt-2 border-top" style={{ borderColor: "#95d5b2" }}>
                        <button type="button" className="btn btn-sm btn-outline-success py-0 px-2" style={{ fontSize: "0.72rem" }} onClick={() => setActiveRole("market")}>
                          📈 Live 1D-5Y Chart
                        </button>
                        <button type="button" className="btn btn-sm btn-outline-dark py-0 px-2" style={{ fontSize: "0.72rem" }} onClick={() => setActiveRole("buyers")}>
                          🤝 Check Direct Land Buyers (₹0 Travel)
                        </button>
                        <button type="button" className="btn btn-sm btn-outline-primary py-0 px-2" style={{ fontSize: "0.72rem" }} onClick={() => setActiveRole("labor")}>
                          👷 Book 5km Harvest Squad
                        </button>
                      </div>
                    </div>

                    <button type="submit" className="btn-agri-primary w-100" disabled={isSearching}>
                      {isSearching ? t.searching : `🔍 ${t.findSharedRide}`}
                    </button>
                    {standbyMode && (
                      <button
                        type="button"
                        className="btn-agri-saffron w-100 mt-2"
                        disabled={isBooking}
                        onClick={() => handleConfirmBooking(false)}
                      >
                        ⚡ Queue Directly in Standby Tier (-30% Freight)
                      </button>
                    )}
                  </div>
                </form>
              </div>

              {/* RIGHT COLUMN: MATCH RESULT + MAP + MANDI RATES */}
              <div className="d-flex flex-column gap-3">
                {/* SEARCH RESULT CARD */}
                {searchResult && (
                  <div className="agri-card" style={{ borderColor: searchResult.matchFound ? "var(--emerald-bright)" : "var(--saffron)", borderWidth: "2px" }}>
                    <div className="agri-card-header" style={{ background: searchResult.matchFound ? "var(--emerald-soft)" : "var(--saffron-soft)" }}>
                      <span className="fw-bold" style={{ color: searchResult.matchFound ? "var(--emerald)" : "#9a3412" }}>
                        {searchResult.matchFound
                          ? `🎉 Pooled Ride Matched! (Trip #${searchResult.trip.id})`
                          : "🚛 No Existing Pool Yet — Start a New Corridor Pool"}
                      </span>
                      <div className="d-flex align-items-center gap-2">
                        <button
                          type="button"
                          className={`btn-voice ${speakingMatch ? "speaking" : ""}`}
                          onClick={() => {
                            const msg = searchResult.matchFound
                              ? `Pooled ride matched on ${searchResult.trip.vehicleType} to ${selectedMandi}. Solo cost is ${searchResult.soloFare} rupees, your split share is only ${Math.round(searchResult.estimatedShare + loaderExtra)} rupees.`
                              : `No active pool yet for ${vehicleChoice} to ${selectedMandi}. Solo guaranteed cap is ${searchResult.soloFare + loaderExtra} rupees, and nearby farmers can join later to cut your cost.`;
                            speakText(msg, () => setSpeakingMatch(true), () => setSpeakingMatch(false));
                          }}
                        >
                          🔊 {speakingMatch ? "Reading..." : "Listen"}
                        </button>
                        {searchResult.matchFound && (
                          <span className="badge bg-success font-mono">
                            Save {Math.round(((searchResult.soloFare - searchResult.estimatedShare) / searchResult.soloFare) * 100)}%
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="agri-card-body">
                      {searchResult.matchFound ? (
                        <>
                          <LoadBayVisualizer
                            maxCap={searchResult.trip.maxCapacityKg}
                            existingRiders={searchResult.coRiders}
                            yourWeight={Number(weightKg)}
                            yourName={user.fullName}
                          />

                          <div className="row g-2 my-3">
                            <div className="col-6">
                              <div className="p-2 px-3 rounded-3 border bg-light">
                                <div className="agri-label mb-0">Solo Vehicle Cost</div>
                                <div className="font-mono text-muted text-decoration-line-through fs-5">₹{searchResult.soloFare}</div>
                              </div>
                            </div>
                            <div className="col-6">
                              <div className="p-2 px-3 rounded-3" style={{ background: "var(--emerald-soft)", border: "1px solid #95d5b2" }}>
                                <div className="agri-label mb-0 text-success">Your Split-Load Share</div>
                                <div className="font-mono fw-bold text-success fs-4">
                                  ₹{Math.round((searchResult.estimatedShare + loaderExtra) * 100) / 100}
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="mb-3">
                            <div className="agri-label">Co-Farmers Along Your Route</div>
                            <div className="d-flex flex-wrap gap-2 mb-2">
                              {searchResult.coRiders.map((rider, i) => (
                                <span key={i} className="badge bg-light text-dark border px-2 py-2">
                                  🌾 {rider.farmerName} (★ 4.9 • {rider.village}) — {rider.weightKg} kg • {rider.microZone || "ZONE"}
                                </span>
                              ))}
                              <span className="badge bg-warning text-dark border px-2 py-2">
                                🚚 Driver ★ {searchResult.trip.driverReliabilityScore || 4.9}
                              </span>
                            </div>
                            {searchResult.compatibility && (
                              <div className="p-2 px-3 rounded-3 small border mb-2" style={{ background: "#f0fdf4", borderColor: "#86efac" }}>
                                <div className="d-flex justify-content-between align-items-center">
                                  <span>🧬 <strong>Ethylene & Crush Score:</strong> <strong className="text-success">{searchResult.compatibility.score}/100</strong></span>
                                  <span className="badge bg-success font-mono">{searchResult.compatibility.assignedMicroZone}</span>
                                </div>
                                <div className="text-muted mt-1" style={{ fontSize: "0.74rem" }}>{searchResult.compatibility.stackingRule}</div>
                              </div>
                            )}
                            <div className="p-2 px-3 rounded-3 small border bg-light text-muted mb-2">
                              ⚙️ <strong>Spatial Clustering + Bin-Packing Split:</strong> ({weightKg} kg / {searchResult.trip.totalLoadedKg + Number(weightKg)} kg total) × ₹{searchResult.soloFare} = <strong className="text-success">₹{searchResult.estimatedShare}</strong>
                            </div>
                            <div className="p-2 px-3 rounded-3 small border d-flex flex-wrap justify-content-between align-items-center" style={{ background: "#fff7ed", borderColor: "#fdba74" }}>
                              <span>⏳ <strong>Live Pool Cutoff:</strong> <span className="font-mono text-danger fw-bold">{formatCountdown(cutoffSeconds)}</span> left (locks before {liveReverseSched.hardPickupCutoffTime})</span>
                              <span className="fw-semibold text-success">+1 nearby farmer (~150 kg) cuts share to ₹{Math.round(searchResult.soloFare / ((searchResult.coRiders.length || 1) + 2) + loaderExtra)}</span>
                            </div>
                          </div>

                          <button
                            type="button"
                            className="btn-agri-primary w-100"
                            disabled={isBooking}
                            onClick={() => handleConfirmBooking(false)}
                          >
                            {isBooking ? "Issuing Gate Pass..." : `✅ ${t.joinPoolBtn}`}
                          </button>
                        </>
                      ) : (
                        <>
                          <LoadBayVisualizer
                            maxCap={searchResult.maxCapacityKg}
                            existingRiders={[]}
                            yourWeight={Number(weightKg)}
                            yourName={user.fullName}
                          />
                          {searchResult.compatibility && searchResult.compatibility.warnings && searchResult.compatibility.warnings.length > 0 && (
                            <div className="alert alert-warning py-2 small mt-3 mb-2">
                              ⚠️ <strong>Smart Spoilage Guard:</strong> {searchResult.compatibility.warnings[0]}
                            </div>
                          )}
                          <div className="p-2 px-3 rounded-3 small border d-flex flex-wrap justify-content-between align-items-center mt-2" style={{ background: "#fff7ed", borderColor: "#fdba74" }}>
                            <span>⏳ <strong>Perishable Cutoff Timer:</strong> <span className="font-mono text-danger fw-bold">{formatCountdown(cutoffSeconds)}</span></span>
                            <span className="text-muted">Need 2 more farmers within cutoff → drops solo ₹{searchResult.soloFare} by 55–68%</span>
                          </div>
                          <p className="small text-muted my-3">
                            No compatible <strong>{vehicleChoice}</strong> is scheduled for <strong>{pickupSlot}</strong> near{" "}
                            <strong>{user.village}</strong> yet. Confirming opens this trip (reserving a {searchResult.slackBufferKg || 75} kg elastic slack buffer) so nearby compatible farmers within 15 km can join and cut your fare!
                          </p>

                          {/* INTERACTIVE POOL SAVINGS SIMULATOR */}
                          <div className="simulator-box mb-3">
                            <div className="d-flex justify-content-between align-items-center mb-1">
                              <span className="small fw-bold" style={{ color: "#78350f" }}>
                                🔮 What-If Pool Simulator (+{simExtraKg} kg co-farmer load)
                              </span>
                              <span className="badge bg-warning text-dark font-mono">
                                Drops to ₹{Math.round((Number(weightKg) / (Number(weightKg) + simExtraKg)) * (searchResult.soloFare + loaderExtra))}
                              </span>
                            </div>
                            <input
                              type="range"
                              min="50"
                              max={Math.max(50, searchResult.maxCapacityKg - Number(weightKg))}
                              step="25"
                              value={Math.min(simExtraKg, Math.max(50, searchResult.maxCapacityKg - Number(weightKg)))}
                              className="agri-range"
                              onChange={(e) => setSimExtraKg(Number(e.target.value))}
                            />
                            <div className="d-flex justify-content-between text-muted" style={{ fontSize: "0.72rem" }}>
                              <span>Solo now: ₹{searchResult.soloFare + loaderExtra}</span>
                              <span>If neighbors add {simExtraKg} kg → you save ₹{Math.round((searchResult.soloFare + loaderExtra) - (Number(weightKg) / (Number(weightKg) + simExtraKg)) * (searchResult.soloFare + loaderExtra))}</span>
                            </div>
                          </div>

                          <button
                            type="button"
                            className="btn-agri-saffron w-100"
                            disabled={isBooking}
                            onClick={() => handleConfirmBooking(true)}
                          >
                            {isBooking ? "Confirming..." : `🚀 ${t.startSoloBtn}`}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* LIVE ROUTE MAP */}
                <div className="agri-card">
                  <div className="agri-card-header flex-wrap">
                    <span className="fw-bold">🗺️ {t.routeMapTitle}</span>
                    <span className="small text-muted">Click map to move farm pin • Click green market icons for APMC rates</span>
                  </div>
                  <div className="agri-card-body p-2">
                    <div className="map-wrapper">
                      <div id="routeMap"></div>
                      <div className="map-floating-badge">
                        📍 Farm: <span className="font-mono">{farmCoords.lat}, {farmCoords.lng}</span> •{" "}
                        <strong>{distanceToMandiKm} km</strong> to {selectedMandi}
                      </div>
                    </div>
                    <div className="map-legend-bar mt-1">
                      <span>🌾 <strong>Your Farm Pin</strong></span>
                      <span><span style={{ display: "inline-block", width: 14, height: 14, background: "#15803d", borderRadius: 4, verticalAlign: "middle", marginRight: 4, border: "1.5px solid #fde047" }}></span><strong>Target APMC Market</strong></span>
                      <span><span style={{ display: "inline-block", width: 13, height: 13, background: "#166534", borderRadius: 3, verticalAlign: "middle", marginRight: 4, border: "1px solid #bbf7d0" }}></span><strong>Demo APMC Markets ({DEMO_APMC_MARKETS.length})</strong></span>
                    </div>
                  </div>
                </div>

                {/* DAILY MANDI PRICE BOARD - ALL VEGETABLES */}
                <div className="agri-card">
                  <div className="agri-card-header flex-wrap gap-2">
                    <div>
                      <span className="fw-bold">🥬 {t.dailyMandiPrices}</span>
                      <div className="text-muted" style={{ fontSize: "0.73rem" }}>
                        {selectedDistrict} → {selectedTaluk} ({apmcInfo.rates.length} commodities)
                      </div>
                    </div>
                    <div className="d-flex flex-wrap align-items-center gap-2">
                      <div className="btn-group btn-group-sm">
                        {["ALL", "Vegetable", "Fruit", "Crop"].map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            className={`btn ${vegCategoryFilter === cat ? "btn-success" : "btn-outline-secondary"}`}
                            onClick={() => setVegCategoryFilter(cat)}
                          >
                            {cat === "ALL" ? "All" : cat}
                          </button>
                        ))}
                      </div>
                      <input
                        type="search"
                        className="agri-input py-1 px-2 small"
                        style={{ width: "165px" }}
                        placeholder="Search vegetable..."
                        value={vegSearch}
                        onChange={(e) => setVegSearch(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="table-responsive veg-table-scroll">
                    <table className="table table-hover align-middle mb-0 small">
                      <thead className="table-light sticky-top">
                        <tr>
                          <th>Commodity</th>
                          <th>7-Day Trend</th>
                          <th className="text-end">Min</th>
                          <th className="text-end">Modal (₹/qtl)</th>
                          <th className="text-end">₹/kg</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRates.map((r) => {
                          const isSelected = r.item === cropType;
                          const up = r.deltaPct >= 0;
                          return (
                            <tr
                              key={r.item}
                              className={`rate-row ${isSelected ? "selected-crop" : ""}`}
                              onClick={() => setCropType(r.item)}
                            >
                              <td>
                                <div>
                                  {isSelected && <span className="me-1">👉</span>}
                                  <span className="fw-semibold">{r.item}</span>
                                </div>
                                <div className="d-flex align-items-center gap-1 mt-1">
                                  <span className="badge bg-secondary bg-opacity-75" style={{ fontSize: "0.64rem" }}>{r.category}</span>
                                  {r.kn && <span className="text-muted" style={{ fontSize: "0.72rem" }}>{r.kn}</span>}
                                </div>
                              </td>
                              <td>
                                <div className="d-flex align-items-center gap-2">
                                  <PriceSparkline points={r.trend} positive={up} />
                                  <span className={`trend-pill ${up ? "trend-up" : "trend-down"}`}>
                                    {up ? "▲" : "▼"} {Math.abs(r.deltaPct)}%
                                  </span>
                                </div>
                              </td>
                              <td className="text-end font-mono text-muted">₹{r.min}</td>
                              <td className="text-end font-mono fw-bold text-success">₹{r.modal}</td>
                              <td className="text-end font-mono text-dark">₹{Math.round(r.modal / 100)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {bestMandiOffer && activeCropRate && bestMandiOffer.modal > activeCropRate.modal && (
                    <div className="p-2 px-3 small border-top d-flex flex-wrap justify-content-between align-items-center gap-2" style={{ background: "var(--gold-soft)" }}>
                      <span>
                        💡 <strong>Market Advisor:</strong> <strong>{bestMandiOffer.mandiName}</strong> ({bestMandiOffer.district}) is paying{" "}
                        <strong className="text-success font-mono">₹{bestMandiOffer.modal}/qtl</strong> (+₹{bestMandiOffer.modal - activeCropRate.modal}) for {bestMandiOffer.item}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-dark py-0 px-2"
                        onClick={() => {
                          const info = TALUK_APMC_DIRECTORY[bestMandiOffer.taluk];
                          setSelectedDistrict(info.district);
                          setSelectedTaluk(bestMandiOffer.taluk);
                          setSelectedMandi(info.mandiName);
                          setCropType(bestMandiOffer.item);
                          setSearchResult(null);
                        }}
                      >
                        Switch to {bestMandiOffer.taluk}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* ACTIVE BOOKINGS & GATE PASSES */}
            <section className="agri-card">
              <div className="agri-card-header flex-wrap gap-2">
                <span className="fw-bold">🎫 {t.myBookingsTitle} ({filteredHarvests.length})</span>
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <div className="btn-group btn-group-sm">
                    {["ALL", "POOLED", "SOLO_CONFIRMED"].map((st) => (
                      <button
                        key={st}
                        type="button"
                        className={`btn ${lotStatusFilter === st ? "btn-success" : "btn-outline-secondary"}`}
                        onClick={() => setLotStatusFilter(st)}
                      >
                        {st === "ALL" ? "All" : st === "POOLED" ? "Pooled" : "Solo"}
                      </button>
                    ))}
                  </div>
                  <input
                    type="search"
                    className="agri-input py-1 px-2 small"
                    style={{ width: "210px" }}
                    placeholder="Search farmer, crop, OTP..."
                    value={lotSearch}
                    onChange={(e) => setLotSearch(e.target.value)}
                  />
                </div>
              </div>
              <div className="table-responsive">
                <table className="table align-middle mb-0 small">
                  <thead className="table-light">
                    <tr>
                      <th>Farmer & Village</th>
                      <th>Commodity</th>
                      <th>Vehicle & Slot</th>
                      <th>Status</th>
                      <th>Pickup OTP</th>
                      <th>Share Cost</th>
                      <th className="text-end">e-NAM Gate Pass</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHarvests.length === 0 ? (
                      <tr>
                        <td colSpan="7" className="text-center py-4 text-muted">
                          No matching harvest lots found.
                        </td>
                      </tr>
                    ) : (
                      filteredHarvests.map((lot) => (
                        <tr key={lot.id}>
                          <td>
                            <div className="fw-bold">{lot.farmerName}</div>
                            <div className="text-muted">{lot.village} → {lot.targetMandi}</div>
                          </td>
                          <td>
                            <div className="fw-semibold">{lot.cropType}</div>
                            <div className="text-muted">{lot.crateCount} crates ({lot.weightKg} kg)</div>
                          </td>
                          <td>
                            <div>{lot.vehicleChoice}</div>
                            <div className="text-muted">{lot.harvestDate} • {lot.pickupSlot}</div>
                          </td>
                          <td>
                            <span className={`badge ${lot.status === "POOLED" ? "bg-success" : "bg-warning text-dark"}`}>
                              {lot.status}
                            </span>
                          </td>
                          <td>
                            <span className="badge bg-dark font-mono fs-6">{lot.pickupOtp}</span>
                          </td>
                          <td className="font-mono fw-bold text-success fs-6">₹{lot.allocatedCost}</td>
                          <td className="text-end">
                            <div className="d-inline-flex gap-1 flex-wrap justify-content-end">
                              <button
                                type="button"
                                className="btn-agri-outline py-1 px-2 small"
                                onClick={() => setActiveTicket(lot)}
                              >
                                🎫 Pass
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-warning text-dark py-1 px-2"
                                onClick={() => setDisputeLot(lot)}
                              >
                                📸 Dispute
                              </button>
                              {lot.status !== "CANCELLED" && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-danger py-1 px-2"
                                  onClick={() => handleCancelLot(lot.id)}
                                >
                                  ✕ Cancel
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      <GatePassModal lot={activeTicket} onClose={() => setActiveTicket(null)} onCopyMessage={showToast} />

      {disputeLot && (
        <div className="ticket-modal-backdrop" onClick={() => setDisputeLot(null)}>
          <div className="gate-pass-ticket p-4" onClick={(e) => e.stopPropagation()}>
            <h5 className="fw-bold mb-1">📸 Raise Load / Weight Dispute</h5>
            <div className="small text-muted mb-3">
              Lot #{disputeLot.id} • {disputeLot.farmerName} ({disputeLot.cropType}, {disputeLot.weightKg} kg)
            </div>
            <form onSubmit={handleSubmitDispute}>
              <div className="mb-3">
                <label className="agri-label">Dispute Reason</label>
                <input
                  type="text"
                  className="agri-input"
                  required
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                />
              </div>
              <div className="mb-3">
                <label className="agri-label">Attach Crate / Hanging Scale Photo Evidence</label>
                <input
                  type="file"
                  accept="image/*"
                  className="agri-input"
                  onChange={(e) => {
                    const f = e.target.files && e.target.files[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => setDisputePhoto(String(reader.result || ""));
                    reader.readAsDataURL(f);
                  }}
                />
              </div>
              <div className="d-flex gap-2 justify-content-end">
                <button type="button" className="btn-agri-outline py-2 px-3" onClick={() => setDisputeLot(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-agri-saffron py-2 px-3">
                  Submit Photo Dispute
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
