package com.agrismart.backend;

import com.agrismart.backend.model.HarvestLot;
import com.agrismart.backend.model.PooledTrip;
import com.agrismart.backend.repository.*;
import com.agrismart.backend.service.CompatibilityScoringService;
import com.agrismart.backend.service.PoolingService;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class PoolingAlgorithmsTest {

    private CompatibilityScoringService buildCompatibilityService() {
        CropProfileRepository cropRepo = mock(CropProfileRepository.class);
        return new CompatibilityScoringService(cropRepo);
    }

    private PoolingService buildPoolingService() {
        return new PoolingService(
                mock(HarvestLotRepository.class),
                mock(PooledTripRepository.class),
                mock(FareAdjustmentRepository.class),
                mock(PayoutRepository.class),
                buildCompatibilityService(),
                mock(com.agrismart.backend.service.NotificationService.class)
        );
    }

    @Test
    void haversineZeroAndKnownDistance() {
        PoolingService svc = buildPoolingService();
        assertEquals(0.0, svc.haversineKm(12.9141, 77.4855, 12.9141, 77.4855), 1e-6);
        double kengeriToYeshwanthpur = svc.haversineKm(12.9141, 77.4855, 13.0285, 77.5409);
        assertTrue(kengeriToYeshwanthpur > 12.0 && kengeriToYeshwanthpur < 16.0);
    }

    @Test
    void ethyleneIncompatibilityBlocksTomatoAndSpinach() {
        CompatibilityScoringService compat = buildCompatibilityService();
        HarvestLot tomatoLot = new HarvestLot();
        tomatoLot.setCropType("Tomato (Hybrid)");

        Map<String, Object> spinachCheck = compat.evaluateCompatibility("Spinach / Palak", List.of(tomatoLot));
        assertEquals(false, spinachCheck.get("compatible"));
        assertTrue((int) spinachCheck.get("score") < 50);

        Map<String, Object> onionCheck = compat.evaluateCompatibility("Onion (Red)", List.of(tomatoLot));
        assertEquals(true, onionCheck.get("compatible"));
        assertEquals("FLOOR_ZONE_A", onionCheck.get("assignedMicroZone"));
    }

    @Test
    void detourAwareCostSplittingFavorsMainRoadFarmer() {
        PoolingService svc = buildPoolingService();
        double totalWeight = 400.0;
        double totalDetour = 4.0;
        double netCost = 1000.0;

        double mainRoadShare = svc.computeDetourAwareShare(200.0, totalWeight, 0.0, totalDetour, netCost);
        double detourFarmerShare = svc.computeDetourAwareShare(200.0, totalWeight, 4.0, totalDetour, netCost);

        assertEquals(400.0, mainRoadShare, 0.01);
        assertEquals(600.0, detourFarmerShare, 0.01);
        assertEquals(netCost, mainRoadShare + detourFarmerShare, 0.01);
    }

    @Test
    void dbscanClusteringGroupsByUnified15KmRadius() {
        PoolingService svc = buildPoolingService();
        HarvestLot a = new HarvestLot();
        a.setLatitude(12.9141);
        a.setLongitude(77.4855);
        HarvestLot b = new HarvestLot();
        b.setLatitude(12.9522);
        b.setLongitude(77.4036); // ~9.8 km from A
        HarvestLot far = new HarvestLot();
        far.setLatitude(13.1367);
        far.setLongitude(78.1292); // ~74 km from A

        List<List<HarvestLot>> clusters = svc.dbscanCluster(List.of(a, b, far), PoolingService.CLUSTER_RADIUS_KM);
        assertEquals(2, clusters.size());
    }

    @Test
    void reverseTimeScheduleEnforcesHardCutoffBeforeAuction() {
        PoolingService svc = buildPoolingService();
        Map<String, String> sched = svc.computeReverseSchedule("Tomato (Hybrid)", 20, 14.0);
        assertEquals("08:00 AM", sched.get("auctionDeadlineTime"));
        assertNotNull(sched.get("hardPickupCutoffTime"));
        assertNotEquals("08:00 AM", sched.get("hardPickupCutoffTime"));
    }

    @Test
    void nearestNeighbourPlus2OptOptimizesPickupOrder() {
        HarvestLotRepository lotRepo = mock(HarvestLotRepository.class);
        PooledTripRepository tripRepo = mock(PooledTripRepository.class);
        PoolingService svc = new PoolingService(
                lotRepo,
                tripRepo,
                mock(FareAdjustmentRepository.class),
                mock(PayoutRepository.class),
                buildCompatibilityService(),
                mock(com.agrismart.backend.service.NotificationService.class)
        );

        PooledTrip trip = new PooledTrip();
        trip.setId(1L);
        trip.setTripDate(LocalDate.now());
        trip.setOriginLat(12.90);
        trip.setOriginLng(77.45);

        HarvestLot s1 = new HarvestLot(); s1.setId(1L); s1.setLatitude(12.90); s1.setLongitude(77.45);
        HarvestLot s2 = new HarvestLot(); s2.setId(2L); s2.setLatitude(13.01); s2.setLongitude(77.53);
        HarvestLot s3 = new HarvestLot(); s3.setId(3L); s3.setLatitude(12.94); s3.setLongitude(77.48);

        when(tripRepo.findById(1L)).thenReturn(java.util.Optional.of(trip));
        when(lotRepo.findByAssignedTripId(1L)).thenReturn(List.of(s1, s2, s3));
        when(tripRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(lotRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));

        Map<String, Object> opt = svc.optimizeRouteOrder(1L, 13.0285, 77.5409);
        assertTrue((double) opt.get("savedKm") >= 0.0);
        assertEquals(3, ((List<?>) opt.get("orderedRiders")).size());
    }
}
