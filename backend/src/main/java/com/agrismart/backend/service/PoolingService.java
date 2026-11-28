package com.agrismart.backend.service;

import com.agrismart.backend.model.*;
import com.agrismart.backend.repository.*;
import org.springframework.http.*;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class PoolingService {

    private final HarvestLotRepository lotRepo;
    private final PooledTripRepository tripRepo;
    private final FareAdjustmentRepository adjustmentRepo;
    private final PayoutRepository payoutRepo;
    private final CompatibilityScoringService compatibilityService;
    private final NotificationService notificationService;

    public static final double CLUSTER_RADIUS_KM = 15.0; // Unified 15 km radius everywhere
    private static final double SLACK_BUFFER_RATIO = 0.15;
    private static final double STANDBY_DISCOUNT_RATIO = 0.30;
    private static final double WEIGHT_SPLIT_FACTOR = 0.80;
    private static final double DETOUR_SPLIT_FACTOR = 0.20;

    public PoolingService(HarvestLotRepository lotRepo,
                          PooledTripRepository tripRepo,
                          FareAdjustmentRepository adjustmentRepo,
                          PayoutRepository payoutRepo,
                          CompatibilityScoringService compatibilityService,
                          NotificationService notificationService) {
        this.lotRepo = lotRepo;
        this.tripRepo = tripRepo;
        this.adjustmentRepo = adjustmentRepo;
        this.payoutRepo = payoutRepo;
        this.compatibilityService = compatibilityService;
        this.notificationService = notificationService;
    }

    /**
     * Time-Aware Grouping by (APMC, date, slot) + DBSCAN (eps=15 km) + Ethylene/Crush FFD Bin-Packing.
     */
    public List<PooledTrip> runPoolingForMandi(LocalDate date, String mandi) {
        List<HarvestLot> pendingLots = new ArrayList<>(lotRepo.findByHarvestDateAndTargetMandiAndStatus(date, mandi, "PENDING"));
        // Spoilage-Risk Priority: perishables (leafy greens, tomatoes, Tier-1) matched and dispatched ahead of durable grains
        pendingLots.sort((a, b) -> Integer.compare(spoilagePriority(b), spoilagePriority(a)));

        Map<String, List<HarvestLot>> bySlot = new LinkedHashMap<>();
        for (HarvestLot lot : pendingLots) {
            String key = lot.getTargetMandi() + "|" + lot.getHarvestDate() + "|" + lot.getPickupSlot();
            bySlot.computeIfAbsent(key, k -> new ArrayList<>()).add(lot);
        }

        List<PooledTrip> createdTrips = new ArrayList<>();
        for (List<HarvestLot> slotGroup : bySlot.values()) {
            List<List<HarvestLot>> clusters = dbscanCluster(slotGroup, CLUSTER_RADIUS_KM);
            clusters.sort((c1, c2) -> Integer.compare(
                    c2.stream().mapToInt(this::spoilagePriority).max().orElse(1),
                    c1.stream().mapToInt(this::spoilagePriority).max().orElse(1)));

            for (List<HarvestLot> cluster : clusters) {
                cluster.sort((a, b) -> {
                    int tierCmp = Integer.compare(b.getCrushTier(), a.getCrushTier());
                    if (tierCmp != 0) return tierCmp;
                    int spoilCmp = Integer.compare(spoilagePriority(b), spoilagePriority(a));
                    return spoilCmp != 0 ? spoilCmp : Double.compare(b.getWeightKg(), a.getWeightKg());
                });

                double vehicleCap = 750.0;
                double vehicleCost = 1800.0;
                double effectiveCap = vehicleCap * (1.0 - SLACK_BUFFER_RATIO);

                List<List<HarvestLot>> bins = new ArrayList<>();
                List<Double> binWeights = new ArrayList<>();

                for (HarvestLot lot : cluster) {
                    boolean placed = false;
                    for (int i = 0; i < bins.size(); i++) {
                        boolean fitsWeight = binWeights.get(i) + lot.getWeightKg() <= effectiveCap;
                        Map<String, Object> compat = compatibilityService.evaluateCompatibility(lot.getCropType(), bins.get(i));
                        if (fitsWeight && Boolean.TRUE.equals(compat.get("compatible"))) {
                            bins.get(i).add(lot);
                            binWeights.set(i, binWeights.get(i) + lot.getWeightKg());
                            placed = true;
                            break;
                        }
                    }
                    if (!placed) {
                        List<HarvestLot> newBin = new ArrayList<>();
                        newBin.add(lot);
                        bins.add(newBin);
                        binWeights.add(lot.getWeightKg());
                    }
                }

                for (int i = 0; i < bins.size(); i++) {
                    double totalWeight = binWeights.get(i);
                    PooledTrip trip = new PooledTrip();
                    trip.setVehicleType("Tata Ace");
                    trip.setMaxCapacityKg(vehicleCap);
                    trip.setSlackBufferKg(Math.round(vehicleCap * SLACK_BUFFER_RATIO));
                    trip.setTotalLoadedKg(totalWeight);
                    trip.setTotalTripCost(vehicleCost);
                    trip.setTripDate(date);
                    trip.setPickupSlot(bins.get(i).get(0).getPickupSlot());
                    trip.setTargetMandi(mandi);
                    trip.setOriginLat(bins.get(i).get(0).getLatitude());
                    trip.setOriginLng(bins.get(i).get(0).getLongitude());
                    trip = tripRepo.save(trip);
                    trip.setUnifiedEntryQrCode("APMC-MANIFEST-" + trip.getId() + "-" + date);
                    trip = tripRepo.save(trip);

                    for (HarvestLot lot : bins.get(i)) {
                        lot.setAssignedTripId(trip.getId());
                        lot.setStatus(bins.get(i).size() > 1 ? "POOLED" : "SOLO_CONFIRMED");
                        lotRepo.save(lot);
                    }
                    optimizeRouteOrder(trip.getId(), 13.0285, 77.5409);
                    recalculateProportionalSplits(trip, "INITIAL_DBSCAN_POOL");
                    createdTrips.add(trip);
                }
            }
        }
        return createdTrips;
    }

    /**
     * Density-Based Spatial Clustering (DBSCAN, eps = 15 km, minPts = 1).
     */
    public List<List<HarvestLot>> dbscanCluster(List<HarvestLot> lots, double epsKm) {
        List<List<HarvestLot>> clusters = new ArrayList<>();
        Set<Integer> visited = new HashSet<>();

        for (int i = 0; i < lots.size(); i++) {
            if (visited.contains(i)) continue;
            visited.add(i);

            List<HarvestLot> cluster = new ArrayList<>();
            Queue<Integer> queue = new ArrayDeque<>();
            queue.add(i);
            cluster.add(lots.get(i));

            while (!queue.isEmpty()) {
                int currIdx = queue.poll();
                HarvestLot curr = lots.get(currIdx);
                for (int j = 0; j < lots.size(); j++) {
                    if (!visited.contains(j) && haversineKm(curr.getLatitude(), curr.getLongitude(),
                            lots.get(j).getLatitude(), lots.get(j).getLongitude()) <= epsKm) {
                        visited.add(j);
                        queue.add(j);
                        cluster.add(lots.get(j));
                    }
                }
            }
            clusters.add(cluster);
        }
        return clusters;
    }

    /**
     * Nearest-Neighbour + 2-Opt Pickup Order Optimization for Driver Route Sheet.
     */
    public Map<String, Object> optimizeRouteOrder(Long tripId, double mandiLat, double mandiLng) {
        PooledTrip trip = tripRepo.findById(tripId).orElseThrow();
        List<HarvestLot> riders = lotRepo.findByAssignedTripId(tripId).stream()
                .filter(l -> !l.isCancelled())
                .toList();
        if (riders.isEmpty()) {
            return Map.of("trip", trip, "orderedRiders", List.of(), "savedKm", 0.0);
        }

        double rawKm = computeTourKm(riders, mandiLat, mandiLng);
        List<HarvestLot> remaining = new ArrayList<>(riders);
        List<HarvestLot> ordered = new ArrayList<>();
        ordered.add(remaining.remove(0));

        while (!remaining.isEmpty()) {
            HarvestLot last = ordered.get(ordered.size() - 1);
            int nearestIdx = 0;
            double bestDist = Double.MAX_VALUE;
            for (int i = 0; i < remaining.size(); i++) {
                double d = haversineKm(last.getLatitude(), last.getLongitude(),
                        remaining.get(i).getLatitude(), remaining.get(i).getLongitude());
                if (d < bestDist) {
                    bestDist = d;
                    nearestIdx = i;
                }
            }
            ordered.add(remaining.remove(nearestIdx));
        }

        // 2-Opt improvement pass
        boolean improved = true;
        while (improved && ordered.size() >= 3) {
            improved = false;
            double currentLen = computeTourKm(ordered, mandiLat, mandiLng);
            for (int i = 1; i < ordered.size() - 1; i++) {
                for (int j = i + 1; j < ordered.size(); j++) {
                    List<HarvestLot> candidate = new ArrayList<>(ordered);
                    Collections.reverse(candidate.subList(i, j + 1));
                    double candLen = computeTourKm(candidate, mandiLat, mandiLng);
                    if (candLen + 1e-4 < currentLen) {
                        ordered = candidate;
                        currentLen = candLen;
                        improved = true;
                    }
                }
            }
        }

        double optKm = Math.round(computeTourKm(ordered, mandiLat, mandiLng) * 100.0) / 100.0;
        double savedKm = Math.round(Math.max(0.0, rawKm - optKm) * 100.0) / 100.0;

        for (int idx = 0; idx < ordered.size(); idx++) {
            HarvestLot lot = ordered.get(idx);
            lot.setPickupSequence(idx + 1);
            // Marginal detour km from trip origin corridor
            double detour = haversineKm(trip.getOriginLat(), trip.getOriginLng(), lot.getLatitude(), lot.getLongitude());
            lot.setDetourKm(Math.round(detour * 100.0) / 100.0);
            lotRepo.save(lot);
        }

        trip.setRouteDistanceKm(optKm);
        trip.setRouteSavedKm(savedKm);
        tripRepo.save(trip);
        return Map.of("trip", trip, "orderedRiders", ordered, "routeDistanceKm", optKm, "savedKm", savedKm);
    }

    private double computeTourKm(List<HarvestLot> seq, double mandiLat, double mandiLng) {
        if (seq.isEmpty()) return 0.0;
        double total = 0.0;
        for (int i = 0; i < seq.size() - 1; i++) {
            total += haversineKm(seq.get(i).getLatitude(), seq.get(i).getLongitude(),
                    seq.get(i + 1).getLatitude(), seq.get(i + 1).getLongitude());
        }
        HarvestLot last = seq.get(seq.size() - 1);
        total += haversineKm(last.getLatitude(), last.getLongitude(), mandiLat, mandiLng);
        return total;
    }

    public Map<String, String> computeReverseSchedule(String cropName, int totalCrates, double avgDistanceKm) {
        CropProfile profile = compatibilityService.resolveProfile(cropName);
        String deadlineStr = profile.getAuctionWindowEnd() != null ? profile.getAuctionWindowEnd() : "08:00";
        LocalTime deadline = LocalTime.parse(deadlineStr);

        int loadingMinutes = Math.max(8, (int) Math.ceil((totalCrates / 10.0) * 8.0));
        int driveMinutes = Math.max(15, (int) Math.round((avgDistanceKm / 28.0) * 60.0));
        int bottleneckBuffer = 15;

        LocalTime cutoff = deadline.minusMinutes(loadingMinutes + driveMinutes + bottleneckBuffer);
        DateTimeFormatter fmt = DateTimeFormatter.ofPattern("hh:mm a");
        return Map.of(
                "auctionWindow", profile.getAuctionWindowStart() + " - " + profile.getAuctionWindowEnd(),
                "auctionDeadlineTime", deadline.format(fmt),
                "hardPickupCutoffTime", cutoff.format(fmt),
                "loadingMinutes", String.valueOf(loadingMinutes),
                "driveMinutes", String.valueOf(driveMinutes)
        );
    }

    public Map<String, Object> rebalanceUnderHarvest(Long lotId, double actualHarvestKg) {
        HarvestLot lot = lotRepo.findById(lotId).orElseThrow();
        double originalKg = lot.getWeightKg();
        double freedKg = Math.max(0.0, originalKg - actualHarvestKg);

        lot.setWeightKg(actualHarvestKg);
        lot.setCrateCount(Math.max(1, (int) Math.round(actualHarvestKg / 25.0)));
        lot.setQuintals(Math.round((actualHarvestKg / 100.0) * 100.0) / 100.0);
        lotRepo.save(lot);

        PooledTrip trip = tripRepo.findById(lot.getAssignedTripId()).orElseThrow();
        trip.setTotalLoadedKg(Math.max(0.0, trip.getTotalLoadedKg() - freedKg));

        List<HarvestLot> backfilledLots = new ArrayList<>();
        if (freedKg > 0) {
            List<HarvestLot> standbyPool = lotRepo.findByHarvestDateAndTargetMandiAndStatus(
                    trip.getTripDate(), trip.getTargetMandi(), "STANDBY");

            for (HarvestLot candidate : standbyPool) {
                boolean withinRoute = haversineKm(trip.getOriginLat(), trip.getOriginLng(),
                        candidate.getLatitude(), candidate.getLongitude()) <= CLUSTER_RADIUS_KM;
                boolean fitsSpace = trip.getTotalLoadedKg() + candidate.getWeightKg() <= trip.getMaxCapacityKg();
                List<HarvestLot> currentOnTrip = lotRepo.findByAssignedTripId(trip.getId());
                Map<String, Object> compat = compatibilityService.evaluateCompatibility(candidate.getCropType(), currentOnTrip);

                if (withinRoute && fitsSpace && Boolean.TRUE.equals(compat.get("compatible"))) {
                    candidate.setAssignedTripId(trip.getId());
                    candidate.setStatus("POOLED_BACKFILL");
                    candidate.setStandbyDiscountApplied(true);
                    candidate.setMicroZone((String) compat.get("assignedMicroZone"));
                    trip.setTotalLoadedKg(trip.getTotalLoadedKg() + candidate.getWeightKg());
                    lotRepo.save(candidate);
                    backfilledLots.add(candidate);
                }
            }
        }
        tripRepo.save(trip);

        List<HarvestLot> allOnTrip = recalculateProportionalSplits(trip, "STANDBY_BACKFILL");
        return Map.of("trip", trip, "freedKg", freedKg, "backfilledCount", backfilledLots.size(),
                "backfilledLots", backfilledLots, "updatedRiders", allOnTrip);
    }

    public Map<String, Object> cancelLotAndResplit(Long lotId) {
        HarvestLot lot = lotRepo.findById(lotId).orElseThrow();
        lot.setCancelled(true);
        lot.setStatus("CANCELLED");
        lotRepo.save(lot);

        if (lot.getAssignedTripId() == null) {
            return Map.of("cancelledLot", lot, "updatedRiders", List.of());
        }

        PooledTrip trip = tripRepo.findById(lot.getAssignedTripId()).orElseThrow();
        trip.setTotalLoadedKg(Math.max(0.0, trip.getTotalLoadedKg() - lot.getWeightKg()));
        tripRepo.save(trip);

        List<HarvestLot> remaining = recalculateProportionalSplits(trip, "CANCELLATION_RESPLIT");
        for (HarvestLot r : remaining) {
            notificationService.sendAlert(
                    r.getPhone(),
                    "SMS",
                    "CANCELLATION_RESPLIT",
                    "Pool Alert: " + lot.getFarmerName() + " cancelled on Trip #" + trip.getId() +
                            ". Your updated split fare is INR " + r.getAllocatedCost()
            );
        }
        return Map.of("cancelledLot", lot, "trip", trip, "updatedRiders", remaining);
    }

    public Map<String, Object> enforcePerishableCutoff(Long tripId) {
        PooledTrip trip = tripRepo.findById(tripId).orElseThrow();
        trip.setSoloFallbackConfirmed(true);
        tripRepo.save(trip);
        List<HarvestLot> riders = recalculateProportionalSplits(trip, "PERISHABLE_CUTOFF_LOCK");
        for (HarvestLot r : riders) {
            notificationService.sendAlert(
                    r.getPhone(),
                    "SMS",
                    "RIDE_CONFIRMED",
                    "Perishable Cutoff Locked for Trip #" + trip.getId() + ". Dispatching at INR " + r.getAllocatedCost()
            );
        }
        return Map.of("trip", trip, "riders", riders);
    }

    public Map<String, Object> settleByWeighbridge(Long tripId, Map<Long, Double> verifiedWeights) {
        PooledTrip trip = tripRepo.findById(tripId).orElseThrow();
        List<HarvestLot> riders = lotRepo.findByAssignedTripId(tripId).stream()
                .filter(l -> !l.isCancelled())
                .toList();

        double totalVerifiedWeight = 0.0;
        double totalDetourKm = 0.0;
        for (HarvestLot member : riders) {
            double actualKg = verifiedWeights.getOrDefault(member.getId(), member.getWeightKg());
            member.setVerifiedWeightKg(actualKg);
            totalVerifiedWeight += actualKg;
            totalDetourKm += member.getDetourKm();
        }
        trip.setTotalLoadedKg(totalVerifiedWeight);

        double netCostAfterBackhaul = Math.max(200.0, trip.getTotalTripCost() - trip.getBackhaulDiscountPool());
        for (HarvestLot member : riders) {
            double prevCost = member.getAllocatedCost();
            double actualKg = member.getVerifiedWeightKg() != null ? member.getVerifiedWeightKg() : member.getWeightKg();
            double exactShare = computeDetourAwareShare(actualKg, totalVerifiedWeight, member.getDetourKm(), totalDetourKm, netCostAfterBackhaul);
            if (member.isStandbyDiscountApplied()) {
                exactShare *= (1.0 - STANDBY_DISCOUNT_RATIO);
            }
            exactShare = Math.round(exactShare * 100.0) / 100.0;
            double locked = member.getEscrowLockedAmount() > 0 ? member.getEscrowLockedAmount() : prevCost;
            member.setAllocatedCost(exactShare);
            member.setSettlementDelta(Math.round((locked - exactShare) * 100.0) / 100.0);
            member.setSettlementStatus("WEIGHBRIDGE_SETTLED");
            lotRepo.save(member);

            recordFareAdjustment(member, trip.getId(), prevCost, exactShare, "WEIGHBRIDGE_SETTLEMENT");
        }

        trip.setSettlementState("SETTLED_TO_DRIVER");
        tripRepo.save(trip);

        Payout driverPayout = new Payout();
        driverPayout.setRecipientType("DRIVER");
        driverPayout.setRecipientName("Trip #" + trip.getId() + " Driver");
        driverPayout.setReferenceId(trip.getId());
        driverPayout.setAmount(netCostAfterBackhaul);
        driverPayout.setUpiRef("UPI-DRV-" + trip.getId() + "-" + (100 + new Random().nextInt(899)));
        payoutRepo.save(driverPayout);

        return Map.of("trip", trip, "riders", riders, "netDriverPayout", netCostAfterBackhaul, "driverPayout", driverPayout);
    }

    public List<HarvestLot> recalculateProportionalSplits(PooledTrip trip, String reason) {
        List<HarvestLot> allOnTrip = lotRepo.findByAssignedTripId(trip.getId()).stream()
                .filter(l -> !l.isCancelled())
                .toList();
        double totalWeight = Math.max(1.0, allOnTrip.stream().mapToDouble(HarvestLot::getWeightKg).sum());
        double totalDetour = allOnTrip.stream().mapToDouble(HarvestLot::getDetourKm).sum();
        double netCost = Math.max(200.0, trip.getTotalTripCost() - trip.getBackhaulDiscountPool());

        for (HarvestLot member : allOnTrip) {
            double prevCost = member.getAllocatedCost();
            double rawShare = computeDetourAwareShare(member.getWeightKg(), totalWeight, member.getDetourKm(), totalDetour, netCost);
            if (member.isStandbyDiscountApplied()) {
                rawShare *= (1.0 - STANDBY_DISCOUNT_RATIO);
            }
            double finalShare = Math.round(rawShare * 100.0) / 100.0;
            member.setAllocatedCost(finalShare);
            if (member.getEscrowLockedAmount() <= 0) {
                member.setEscrowLockedAmount(finalShare);
            }
            if (allOnTrip.size() > 1 && !"POOLED_BACKFILL".equals(member.getStatus())) {
                member.setStatus("POOLED");
            }
            lotRepo.save(member);

            if (Math.abs(prevCost - finalShare) >= 0.5) {
                String adjReason = (prevCost > 0 && finalShare < prevCost && allOnTrip.size() > 1 && "INITIAL_DBSCAN_POOL".equals(reason))
                        ? "SOLO_TO_POOLED" : reason;
                recordFareAdjustment(member, trip.getId(), prevCost, finalShare, adjReason);
            }
        }
        return allOnTrip;
    }

    public double computeDetourAwareShare(double weightKg, double totalWeightKg, double detourKm, double totalDetourKm, double netTripCost) {
        double weightPart = (weightKg / Math.max(1.0, totalWeightKg)) * netTripCost;
        if (totalDetourKm <= 0.01) {
            return weightPart;
        }
        double detourPart = (detourKm / totalDetourKm) * netTripCost;
        return (WEIGHT_SPLIT_FACTOR * weightPart) + (DETOUR_SPLIT_FACTOR * detourPart);
    }

    private void recordFareAdjustment(HarvestLot member, Long tripId, double prevCost, double newCost, String reason) {
        FareAdjustment adj = new FareAdjustment();
        adj.setLotId(member.getId());
        adj.setTripId(tripId);
        adj.setFarmerName(member.getFarmerName());
        adj.setPreviousCost(prevCost);
        adj.setNewCost(newCost);
        adj.setDeltaRefund(Math.round((prevCost - newCost) * 100.0) / 100.0);
        adj.setReason(reason);
        adjustmentRepo.save(adj);
    }

    public int spoilagePriority(HarvestLot lot) {
        if (lot == null) return 1;
        String crop = lot.getCropType() != null ? lot.getCropType().toLowerCase() : "";
        if (crop.contains("spinach") || crop.contains("palak") || crop.contains("coriander")
                || crop.contains("tomato") || crop.contains("okra") || crop.contains("beans")
                || lot.getCrushTier() == 1 || "HIGH".equalsIgnoreCase(lot.getEthyleneSensitivity())) {
            return 3; // Urgent Perishable Tier
        }
        if (lot.getCrushTier() == 2) {
            return 2; // Medium Perishable
        }
        return 1; // Durable Grain / Root Bulb
    }

    public Map<String, Object> rescheduleTripKeepPool(Long tripId, LocalDate newDate, String newSlot) {
        PooledTrip trip = tripRepo.findById(tripId).orElseThrow();
        trip.setTripDate(newDate);
        if (newSlot != null && !newSlot.isBlank()) {
            trip.setPickupSlot(newSlot);
        }
        tripRepo.save(trip);

        List<HarvestLot> riders = lotRepo.findByAssignedTripId(tripId).stream()
                .filter(l -> !l.isCancelled())
                .toList();
        for (HarvestLot r : riders) {
            r.setHarvestDate(newDate);
            if (newSlot != null && !newSlot.isBlank()) {
                r.setPickupSlot(newSlot);
            }
            lotRepo.save(r);
            notificationService.sendAlert(
                    r.getPhone(),
                    "WHATSAPP",
                    "WEATHER_RESCHEDULE",
                    "Weather Safe Move: Pool Trip #" + trip.getId() + " shifted to " + newDate + " (" + trip.getPickupSlot() + ") with all co-riders kept intact."
            );
        }
        return Map.of("trip", trip, "riders", riders, "rescheduledCount", riders.size());
    }

    public Map<String, Object> getTripCutoffCountdown(Long tripId) {
        PooledTrip trip = tripRepo.findById(tripId).orElseThrow();
        List<HarvestLot> riders = lotRepo.findByAssignedTripId(tripId).stream()
                .filter(l -> !l.isCancelled())
                .toList();
        double remainingCap = Math.max(0.0, (trip.getMaxCapacityKg() - trip.getSlackBufferKg()) - trip.getTotalLoadedKg());
        double currentAvgFare = riders.isEmpty() ? trip.getTotalTripCost()
                : Math.round(riders.stream().mapToDouble(HarvestLot::getAllocatedCost).average().orElse(trip.getTotalTripCost()));
        double projectedWithOneMore = Math.round((trip.getTotalTripCost() / (riders.size() + 1.0)) * 100.0) / 100.0;
        long minutesRemaining = trip.getSpoilagePriorityScore() >= 3 ? 20L : 45L;
        return Map.of(
                "tripId", tripId,
                "hardPickupCutoffTime", trip.getHardPickupCutoffTime(),
                "minutesRemaining", minutesRemaining,
                "remainingCapKg", remainingCap,
                "currentAvgFare", currentAvgFare,
                "projectedWithOneMoreFarmer", projectedWithOneMore,
                "spoilagePriorityScore", trip.getSpoilagePriorityScore(),
                "driverReliabilityScore", trip.getDriverReliabilityScore()
        );
    }

    private static final String OSM_USER_AGENT = "KisanShare-AgriLogistics/1.0 (contact@kisanshare.in)";

    /**
     * Optional live OSRM road distance lookup with Nominatim/OSM-compliant User-Agent header.
     * Falls back cleanly to curved rural Haversine distance when offline.
     */
    @SuppressWarnings("unchecked")
    public double fetchOsrmRoadDistanceKm(double lat1, double lon1, double lat2, double lon2) {
        try {
            SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
            factory.setConnectTimeout(1500);
            factory.setReadTimeout(1500);
            RestTemplate restTemplate = new RestTemplate(factory);

            HttpHeaders headers = new HttpHeaders();
            headers.set("User-Agent", OSM_USER_AGENT);
            HttpEntity<Void> entity = new HttpEntity<>(headers);

            String url = String.format(Locale.US,
                    "https://router.project-osrm.org/route/v1/driving/%.6f,%.6f;%.6f,%.6f?overview=false",
                    lon1, lat1, lon2, lat2);
            ResponseEntity<Map> res = restTemplate.exchange(url, HttpMethod.GET, entity, Map.class);
            Object routesObj = res.getBody() != null ? res.getBody().get("routes") : null;
            if (routesObj instanceof List<?> routes && !routes.isEmpty() && routes.get(0) instanceof Map<?, ?> first) {
                Object distObj = first.get("distance");
                if (distObj instanceof Number n) {
                    return Math.round((n.doubleValue() / 1000.0) * 100.0) / 100.0;
                }
            }
        } catch (Exception ignored) {
            // Safe rural offline fallback
        }
        return Math.round(haversineKm(lat1, lon1, lat2, lon2) * 1.25 * 100.0) / 100.0;
    }

    public double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        final double R = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) *
                        Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
