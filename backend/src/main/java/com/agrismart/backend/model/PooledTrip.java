package com.agrismart.backend.model;

import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDate;

@Entity
@Table(name = "pooled_trips")
@Data
public class PooledTrip {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String vehicleType;
    private double maxCapacityKg;
    private double totalLoadedKg;
    private double totalTripCost;
    private LocalDate tripDate;
    private String pickupSlot;
    private String targetMandi;
    private String apmcCode;
    private double originLat;
    private double originLng;
    private boolean soloFallbackConfirmed;

    // 2. APMC Auction-Window Reverse Scheduling & Unified Entry Manifest
    private String auctionDeadlineTime = "07:30 AM";
    private String hardPickupCutoffTime = "06:00 AM";
    private String unifiedEntryQrCode;

    // 3. Empty-Backhaul Reverse Logistics
    private boolean backhaulOpen = true;
    private double backhaulDiscountPool;

    // 5. 15% Dynamic Slack-Buffer
    private double slackBufferKg;

    // 6. Weighbridge Settlement Status
    private String settlementState = "OPEN";

    // 8. NN + 2-Opt Route Optimization Metrics
    private double routeDistanceKm;
    private double routeSavedKm;

    // 9. Reliability & Spoilage-Risk Dispatch Priority
    private double driverReliabilityScore = 4.9;
    private int spoilagePriorityScore = 1;
}