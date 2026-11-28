package com.agrismart.backend.controller;

import com.agrismart.backend.model.*;
import com.agrismart.backend.repository.*;
import com.agrismart.backend.service.CompatibilityScoringService;
import com.agrismart.backend.service.LaborSquadService;
import com.agrismart.backend.service.NotificationService;
import com.agrismart.backend.service.PoolingService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class LogisticsController {

    private final UserRepository userRepo;
    private final HarvestLotRepository lotRepo;
    private final PooledTripRepository tripRepo;
    private final BackhaulOrderRepository backhaulRepo;
    private final CrateEscrowRepository crateRepo;
    private final IvrLaborAlertRepository ivrRepo;
    private final FareAdjustmentRepository adjustmentRepo;
    private final DisputeTicketRepository disputeRepo;
    private final WorkerRepository workerRepo;
    private final SquadRequestRepository squadRequestRepo;
    private final SquadAssignmentRepository squadAssignmentRepo;
    private final PayoutRepository payoutRepo;
    private final SmsNotificationRepository smsRepo;
    private final CompatibilityScoringService compatibilityService;
    private final PoolingService poolingService;
    private final LaborSquadService laborSquadService;
    private final NotificationService notificationService;

    private static final List<String> CUSTODY_STATES = List.of("HUB", "FARM", "TRUCK", "MANDI_AGENT", "RETURN_HUB");

    public LogisticsController(UserRepository userRepo,
                               HarvestLotRepository lotRepo,
                               PooledTripRepository tripRepo,
                               BackhaulOrderRepository backhaulRepo,
                               CrateEscrowRepository crateRepo,
                               IvrLaborAlertRepository ivrRepo,
                               FareAdjustmentRepository adjustmentRepo,
                               DisputeTicketRepository disputeRepo,
                               WorkerRepository workerRepo,
                               SquadRequestRepository squadRequestRepo,
                               SquadAssignmentRepository squadAssignmentRepo,
                               PayoutRepository payoutRepo,
                               SmsNotificationRepository smsRepo,
                               CompatibilityScoringService compatibilityService,
                               PoolingService poolingService,
                               LaborSquadService laborSquadService,
                               NotificationService notificationService) {
        this.userRepo = userRepo;
        this.lotRepo = lotRepo;
        this.tripRepo = tripRepo;
        this.backhaulRepo = backhaulRepo;
        this.crateRepo = crateRepo;
        this.ivrRepo = ivrRepo;
        this.adjustmentRepo = adjustmentRepo;
        this.disputeRepo = disputeRepo;
        this.workerRepo = workerRepo;
        this.squadRequestRepo = squadRequestRepo;
        this.squadAssignmentRepo = squadAssignmentRepo;
        this.payoutRepo = payoutRepo;
        this.smsRepo = smsRepo;
        this.compatibilityService = compatibilityService;
        this.poolingService = poolingService;
        this.laborSquadService = laborSquadService;
        this.notificationService = notificationService;
    }

    @PostMapping("/auth/signup")
    public ResponseEntity<?> signup(@RequestBody UserAccount user) {
        return ResponseEntity.ok(userRepo.save(user));
    }

    @PostMapping("/auth/signin")
    public ResponseEntity<?> signin(@RequestBody Map<String, String> creds) {
        return userRepo.findByPhoneAndPassword(creds.get("phone"), creds.get("password"))
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.status(401).body(Map.of("error", "Invalid phone or password")));
    }

    @GetMapping("/trips/search")
    public Map<String, Object> searchMatchingRoute(
            @RequestParam String date,
            @RequestParam String slot,
            @RequestParam String mandi,
            @RequestParam String vehicleType,
            @RequestParam double weightKg,
            @RequestParam double lat,
            @RequestParam double lng,
            @RequestParam(required = false, defaultValue = "Tomato (Hybrid)") String cropType) {

        LocalDate tripDate = LocalDate.parse(date);
        double maxCap = getVehicleCapacity(vehicleType);
        double baseFare = getVehicleFare(vehicleType);
        double slackReservedKg = Math.round(maxCap * 0.15);

        List<PooledTrip> activeTrips = tripRepo.findByTripDateAndPickupSlotAndTargetMandi(tripDate, slot, mandi);
        for (PooledTrip trip : activeTrips) {
            boolean withinRoute = poolingService.haversineKm(trip.getOriginLat(), trip.getOriginLng(), lat, lng) <= PoolingService.CLUSTER_RADIUS_KM;
            double effectiveCap = trip.getMaxCapacityKg() - trip.getSlackBufferKg();
            boolean hasSpace = (trip.getTotalLoadedKg() + weightKg) <= Math.max(effectiveCap, trip.getMaxCapacityKg() * 0.85);

            if (withinRoute && hasSpace && trip.getVehicleType().equalsIgnoreCase(vehicleType)) {
                List<HarvestLot> coRiders = lotRepo.findByAssignedTripId(trip.getId()).stream()
                        .filter(l -> !l.isCancelled())
                        .toList();
                Map<String, Object> compat = compatibilityService.evaluateCompatibility(cropType, coRiders);
                if (!Boolean.TRUE.equals(compat.get("compatible"))) {
                    continue;
                }

                double detourKm = Math.round(poolingService.haversineKm(trip.getOriginLat(), trip.getOriginLng(), lat, lng) * 100.0) / 100.0;
                double totalDetour = coRiders.stream().mapToDouble(HarvestLot::getDetourKm).sum() + detourKm;
                double projectedTotalWeight = trip.getTotalLoadedKg() + weightKg;
                double netTripCost = Math.max(200.0, trip.getTotalTripCost() - trip.getBackhaulDiscountPool());
                double estimatedShare = Math.round(poolingService.computeDetourAwareShare(weightKg, projectedTotalWeight, detourKm, totalDetour, netTripCost) * 100.0) / 100.0;
                Map<String, String> reverseSchedule = poolingService.computeReverseSchedule(cropType, (int) Math.ceil(projectedTotalWeight / 25.0), 18.0);

                Map<String, Object> res = new HashMap<>();
                res.put("matchFound", true);
                res.put("trip", trip);
                res.put("coRiders", coRiders);
                res.put("detourKm", detourKm);
                res.put("estimatedShare", estimatedShare);
                res.put("soloFare", trip.getTotalTripCost());
                res.put("compatibility", compat);
                res.put("reverseSchedule", reverseSchedule);
                return res;
            }
        }

        Map<String, Object> compat = compatibilityService.evaluateCompatibility(cropType, List.of());
        Map<String, String> reverseSchedule = poolingService.computeReverseSchedule(cropType, (int) Math.ceil(weightKg / 25.0), 18.0);

        Map<String, Object> soloRes = new HashMap<>();
        soloRes.put("matchFound", false);
        soloRes.put("estimatedShare", baseFare);
        soloRes.put("soloFare", baseFare);
        soloRes.put("maxCapacityKg", maxCap);
        soloRes.put("slackBufferKg", slackReservedKg);
        soloRes.put("compatibility", compat);
        soloRes.put("reverseSchedule", reverseSchedule);
        return soloRes;
    }

    @PostMapping("/bookings/confirm")
    public Map<String, Object> confirmBooking(
            @RequestBody HarvestLot lot,
            @RequestParam(required = false) Long existingTripId,
            @RequestParam(defaultValue = "false") boolean confirmSolo,
            @RequestParam(defaultValue = "false") boolean standbyMode) {

        CropProfile profile = compatibilityService.resolveProfile(lot.getCropType());
        lot.setEthyleneEmission(profile.getEthyleneEmissionLevel());
        lot.setEthyleneSensitivity(profile.getEthyleneSensitivity());
        lot.setCrushTier(profile.getCrushResistanceTier());
        lot.setStandbyEligible(standbyMode || profile.isStandbyEligible());
        lot.setQuintals(Math.round((lot.getWeightKg() / 100.0) * 100.0) / 100.0);

        if (lot.getProxyAnchorPhone() != null && !lot.getProxyAnchorPhone().isBlank()) {
            lot.setAnchorCommission(Math.round(lot.getWeightKg() * 0.15 * 100.0) / 100.0);
        }

        if (standbyMode) {
            lot.setStatus("STANDBY");
            lot.setAllocatedCost(Math.round(getVehicleFare(lot.getVehicleChoice()) * 0.25 * 100.0) / 100.0);
            HarvestLot savedStandby = lotRepo.save(lot);
            return Map.of("standbyQueued", true, "lot", savedStandby, "riders", List.of(savedStandby));
        }

        double maxCap = getVehicleCapacity(lot.getVehicleChoice());
        double baseFare = getVehicleFare(lot.getVehicleChoice());
        double helperFee = lot.isNeedsLoader() ? 250.0 : 0.0;
        PooledTrip trip;

        if (existingTripId != null) {
            trip = tripRepo.findById(existingTripId).orElseThrow();
            trip.setTotalLoadedKg(trip.getTotalLoadedKg() + lot.getWeightKg());
            trip.setTotalTripCost(trip.getTotalTripCost() + helperFee);
            trip = tripRepo.save(trip);
        } else {
            trip = new PooledTrip();
            trip.setVehicleType(lot.getVehicleChoice());
            trip.setMaxCapacityKg(maxCap);
            trip.setSlackBufferKg(Math.round(maxCap * 0.15));
            trip.setTotalLoadedKg(lot.getWeightKg());
            trip.setTotalTripCost(baseFare + helperFee);
            trip.setTripDate(lot.getHarvestDate());
            trip.setPickupSlot(lot.getPickupSlot());
            trip.setTargetMandi(lot.getTargetMandi());
            trip.setApmcCode(lot.getApmcCode());
            trip.setOriginLat(lot.getLatitude());
            trip.setOriginLng(lot.getLongitude());
            trip.setSoloFallbackConfirmed(confirmSolo);

            Map<String, String> sched = poolingService.computeReverseSchedule(lot.getCropType(), lot.getCrateCount(), 18.0);
            trip.setAuctionDeadlineTime(sched.get("auctionDeadlineTime"));
            trip.setHardPickupCutoffTime(sched.get("hardPickupCutoffTime"));
            trip.setSpoilagePriorityScore(poolingService.spoilagePriority(lot));
            trip.setDriverReliabilityScore(4.9);
            trip = tripRepo.save(trip);
            trip.setUnifiedEntryQrCode("APMC-QR-" + trip.getApmcCode() + "-T" + trip.getId());
            trip = tripRepo.save(trip);
        }

        List<HarvestLot> existingOnTrip = lotRepo.findByAssignedTripId(trip.getId());
        Map<String, Object> compat = compatibilityService.evaluateCompatibility(lot.getCropType(), existingOnTrip);
        lot.setMicroZone((String) compat.get("assignedMicroZone"));
        lot.setPerishableCutoffTime(trip.getHardPickupCutoffTime());

        String otp = String.valueOf(1000 + new Random().nextInt(9000));
        lot.setPickupOtp(otp);
        lot.setApmcGatePassId("GP-" + lot.getApmcCode() + "-" + otp);
        lot.setAssignedTripId(trip.getId());
        lot.setStatus(existingTripId != null ? "POOLED" : "SOLO_CONFIRMED");
        lotRepo.save(lot);

        if (lot.getReservedCratesCount() > 0) {
            CrateEscrowAsset crate = new CrateEscrowAsset();
            crate.setCrateSerialCode("RPC-" + lot.getApmcCode() + "-" + otp);
            crate.setFpoOwner("Taluk FPO Crate Hub");
            crate.setAssignedLotId(lot.getId());
            crate.setFarmerName(lot.getFarmerName());
            crate.setCrateQuantity(lot.getReservedCratesCount());
            crate.setCustodyState("FARM");
            crate.setUpiHoldAmount(lot.getReservedCratesCount() * 50.0);
            crate.setHoldStatus("HELD");
            crateRepo.save(crate);
        }

        poolingService.optimizeRouteOrder(trip.getId(), 13.0285, 77.5409);
        List<HarvestLot> allOnTrip = poolingService.recalculateProportionalSplits(
                trip, existingTripId != null ? "SOLO_TO_POOLED" : "INITIAL_BOOKING");

        notificationService.sendAlert(
                lot.getPhone(),
                "SMS",
                existingTripId != null ? "POOL_UPDATED" : "RIDE_CONFIRMED",
                "KisanShare: Ride confirmed to " + lot.getTargetMandi() + " (" + lot.getPickupSlot() + "). Pickup OTP: " + otp
        );

        return Map.of("trip", trip, "riders", allOnTrip, "compatibility", compat);
    }

    @PostMapping("/trips/optimize-route/{tripId}")
    public Map<String, Object> optimizeTripRoute(
            @PathVariable Long tripId,
            @RequestParam(defaultValue = "13.0285") double mandiLat,
            @RequestParam(defaultValue = "77.5409") double mandiLng) {
        return poolingService.optimizeRouteOrder(tripId, mandiLat, mandiLng);
    }

    @PostMapping("/lots/{lotId}/cancel")
    public Map<String, Object> cancelLot(@PathVariable Long lotId) {
        return poolingService.cancelLotAndResplit(lotId);
    }

    @PostMapping("/trips/{tripId}/cutoff-lock")
    public Map<String, Object> lockPerishableCutoff(@PathVariable Long tripId) {
        return poolingService.enforcePerishableCutoff(tripId);
    }

    @PostMapping("/trips/{tripId}/reschedule")
    public Map<String, Object> rescheduleWeatherSafe(
            @PathVariable Long tripId,
            @RequestParam String newDate,
            @RequestParam(required = false) String newSlot) {
        return poolingService.rescheduleTripKeepPool(tripId, LocalDate.parse(newDate), newSlot);
    }

    @GetMapping("/trips/{tripId}/countdown")
    public Map<String, Object> getCutoffCountdown(@PathVariable Long tripId) {
        return poolingService.getTripCutoffCountdown(tripId);
    }

    @GetMapping("/ledger/adjustments")
    public List<FareAdjustment> getFareAdjustments() {
        return adjustmentRepo.findAll();
    }

    @GetMapping("/payouts")
    public List<Payout> getAllPayouts() {
        return payoutRepo.findAll();
    }

    @GetMapping("/disputes")
    public List<DisputeTicket> getDisputes() {
        return disputeRepo.findAll();
    }

    @PostMapping("/disputes")
    public DisputeTicket submitDispute(@RequestBody DisputeTicket ticket) {
        ticket.setStatus("OPEN_REVIEW");
        return disputeRepo.save(ticket);
    }

    // Harvest Labor Squads (5 km geo-match + chained shifts + OTP + payouts + no-show)
    @GetMapping("/labor/workers")
    public List<Worker> getWorkers() {
        return workerRepo.findAll();
    }

    @GetMapping("/labor/requests")
    public List<Map<String, Object>> getSquadRequests() {
        List<SquadRequest> reqs = squadRequestRepo.findAll();
        List<Map<String, Object>> out = new ArrayList<>();
        for (SquadRequest r : reqs) {
            out.add(Map.of("request", r, "assignments", squadAssignmentRepo.findByRequestId(r.getId())));
        }
        return out;
    }

    @PostMapping("/labor/request")
    public Map<String, Object> createSquadRequest(@RequestBody SquadRequest req) {
        return laborSquadService.createAndGeoMatchSquad(req);
    }

    @PostMapping("/labor/assignments/{id}/checkin")
    public SquadAssignment workerCheckIn(@PathVariable Long id, @RequestParam String otp) {
        return laborSquadService.checkIn(id, otp);
    }

    @PostMapping("/labor/assignments/{id}/checkout")
    public Map<String, Object> workerCheckOut(
            @PathVariable Long id,
            @RequestParam String otp,
            @RequestParam int cratesCompleted,
            @RequestParam(defaultValue = "5.0") double rating) {
        return laborSquadService.checkOutAndPay(id, otp, cratesCompleted, rating);
    }

    @PostMapping("/labor/assignments/{id}/noshow")
    public Map<String, Object> markWorkerNoShow(@PathVariable Long id) {
        return laborSquadService.markNoShow(id);
    }

    @GetMapping("/alerts/sms")
    public List<SmsNotification> getSmsAlerts() {
        return smsRepo.findAll();
    }

    @GetMapping("/impact/dashboard")
    public Map<String, Object> getFpoImpactDashboard() {
        List<HarvestLot> allLots = lotRepo.findAll().stream().filter(l -> !l.isCancelled()).toList();
        List<PooledTrip> allTrips = tripRepo.findAll();
        long tripsAvoided = Math.max(0, allLots.size() - allTrips.size());
        double totalSavedInr = allLots.stream()
                .mapToDouble(l -> Math.max(0.0, getVehicleFare(l.getVehicleChoice()) - l.getAllocatedCost()))
                .sum();
        double co2SavedKg = Math.round((tripsAvoided * 16.5 * 0.21 + allTrips.stream().mapToDouble(PooledTrip::getRouteSavedKm).sum() * 0.21) * 10.0) / 10.0;
        long workerHours = squadAssignmentRepo.findAll().stream()
                .filter(a -> !"NO_SHOW".equals(a.getStatus()))
                .count() * 4L;

        return Map.of(
                "totalLots", allLots.size(),
                "activeTrips", allTrips.size(),
                "tripsAvoided", tripsAvoided,
                "totalRupeesSaved", Math.round(totalSavedInr),
                "co2SavedKg", co2SavedKg,
                "workerHoursEmployed", workerHours
        );
    }

    @GetMapping("/crops/compatibility")
    public Map<String, Object> checkCropCompatibility(
            @RequestParam String cropType,
            @RequestParam(required = false) Long tripId) {
        List<HarvestLot> existing = tripId != null ? lotRepo.findByAssignedTripId(tripId) : List.of();
        return compatibilityService.evaluateCompatibility(cropType, existing);
    }

    @PostMapping("/lots/{lotId}/rebalance")
    public Map<String, Object> rebalanceLot(@PathVariable Long lotId, @RequestParam double actualWeightKg) {
        return poolingService.rebalanceUnderHarvest(lotId, actualWeightKg);
    }

    @PostMapping("/trips/{tripId}/weighbridge-settle")
    public Map<String, Object> weighbridgeSettle(@PathVariable Long tripId, @RequestBody Map<Long, Double> verifiedWeights) {
        return poolingService.settleByWeighbridge(tripId, verifiedWeights);
    }

    @GetMapping("/backhaul")
    public List<BackhaulOrder> getAllBackhaulOrders() {
        return backhaulRepo.findAll();
    }

    @PostMapping("/backhaul/order")
    public Map<String, Object> placeBackhaulOrder(@RequestBody BackhaulOrder order) {
        BackhaulOrder saved = backhaulRepo.save(order);
        PooledTrip trip = null;
        if (order.getTripId() != null) {
            Optional<PooledTrip> opt = tripRepo.findById(order.getTripId());
            if (opt.isPresent()) {
                trip = opt.get();
                trip.setBackhaulDiscountPool(trip.getBackhaulDiscountPool() + order.getMorningRebateCredit());
                trip = tripRepo.save(trip);
                poolingService.recalculateProportionalSplits(trip, "BACKHAUL_REBATE");
            }
        }
        return Map.of("order", saved, "updatedTrip", trip != null ? trip : Map.of());
    }

    @GetMapping("/crates")
    public List<CrateEscrowAsset> getAllCrates() {
        return crateRepo.findAll();
    }

    @PostMapping("/crates/reserve")
    public CrateEscrowAsset reserveCrates(@RequestBody CrateEscrowAsset asset) {
        if (asset.getCrateSerialCode() == null || asset.getCrateSerialCode().isBlank()) {
            asset.setCrateSerialCode("RPC-KA-" + (1000 + new Random().nextInt(9000)));
        }
        asset.setCustodyState("HUB");
        asset.setHoldStatus("HELD");
        return crateRepo.save(asset);
    }

    @PostMapping("/crates/{id}/advance")
    public CrateEscrowAsset advanceCrateCustody(@PathVariable Long id) {
        CrateEscrowAsset asset = crateRepo.findById(id).orElseThrow();
        int idx = CUSTODY_STATES.indexOf(asset.getCustodyState());
        int nextIdx = Math.min(CUSTODY_STATES.size() - 1, Math.max(0, idx + 1));
        String nextState = CUSTODY_STATES.get(nextIdx);
        asset.setCustodyState(nextState);
        if ("RETURN_HUB".equals(nextState)) {
            asset.setHoldStatus("REFUNDED");
        }
        return crateRepo.save(asset);
    }

    @GetMapping("/ivr/alerts")
    public List<IvrLaborAlert> getIvrAlerts() {
        return ivrRepo.findAll();
    }

    @PostMapping("/ivr/dispatch")
    public IvrLaborAlert dispatchIvrCall(@RequestBody IvrLaborAlert alert) {
        alert.setIvrStatus("RINGING");
        notificationService.sendAlert(alert.getLaborerPhone(), "IVR", "IVR_CALL", "Voice Call: " + alert.getCropType() + " shift at " + alert.getVillage());
        return ivrRepo.save(alert);
    }

    @PostMapping("/ivr/webhook")
    public IvrLaborAlert handleIvrDtmfWebhook(@RequestParam Long alertId, @RequestParam String digits) {
        IvrLaborAlert alert = ivrRepo.findById(alertId).orElseThrow();
        alert.setDtmfKeyPressed(digits);
        alert.setIvrStatus("1".equals(digits) ? "ACCEPTED_KEY_1" : "DECLINED_KEY_2");
        return ivrRepo.save(alert);
    }

    @PostMapping("/proxy/batch-log")
    public Map<String, Object> batchLogVillageAnchor(@RequestBody List<HarvestLot> proxyLots) {
        List<HarvestLot> saved = new ArrayList<>();
        for (HarvestLot lot : proxyLots) {
            lot.setAnchorCommission(Math.round(lot.getWeightKg() * 0.15 * 100.0) / 100.0);
            saved.add(lotRepo.save(lot));
        }
        return Map.of("count", saved.size(), "lots", saved);
    }

    @GetMapping("/harvests")
    public List<HarvestLot> getAllHarvests() {
        return lotRepo.findAll();
    }

    @GetMapping("/trips")
    public List<PooledTrip> getAllTrips() {
        return tripRepo.findAll();
    }

    private double getVehicleCapacity(String type) {
        if ("Piaggio Ape".equalsIgnoreCase(type)) return 500.0;
        if ("Bolero Pickup".equalsIgnoreCase(type)) return 1500.0;
        return 750.0;
    }

    private double getVehicleFare(String type) {
        if ("Piaggio Ape".equalsIgnoreCase(type)) return 900.0;
        if ("Bolero Pickup".equalsIgnoreCase(type)) return 2800.0;
        return 1800.0;
    }
}
