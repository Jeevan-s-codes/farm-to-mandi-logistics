package com.agrismart.backend.model;

import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDate;

@Entity
@Table(name = "harvest_lots")
@Data
public class HarvestLot {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String farmerName;
    private String phone;
    private String village;
    private String taluk;
    private String district;
    private String state;

    private String cropType;
    private int crateCount;
    private double weightKg;

    private double latitude;
    private double longitude;

    private LocalDate harvestDate;
    private String pickupSlot;
    private String vehicleChoice;
    private String targetMandi;
    private String apmcCode;

    private String status = "PENDING";
    private Long assignedTripId;
    private double allocatedCost;

    // New Porter / e-NAM inspired fields
    private String pickupOtp;
    private String apmcGatePassId;
    private boolean needsLoader;

    // 1. Ethylene & Crush-Resistance Co-Loading Fields
    private String ethyleneEmission = "LOW";
    private String ethyleneSensitivity = "LOW";
    private int crushTier = 2;
    private String microZone = "MID_ZONE";

    // 5. Dynamic Slack-Buffer & Standby Harvest Backfill
    private boolean standbyEligible;
    private boolean standbyDiscountApplied;

    // 6. Trustless Two-Stage Weighbridge Settlement
    private Double verifiedWeightKg;
    private double escrowLockedAmount;
    private double settlementDelta;
    private String settlementStatus = "ESCROW_LOCKED";

    // 7. Village Anchor Proxy Delegation & RPC Crates
    private String proxyAnchorPhone;
    private double anchorCommission;
    private int reservedCratesCount;

    // 8. Unit Conversion, Detour-Aware Split, Route Order & Perishable Cutoff
    private String volumeUnit = "CRATES";
    private double quintals;
    private double detourKm;
    private int pickupSequence = 1;
    private String perishableCutoffTime;
    private boolean cancelled;
}