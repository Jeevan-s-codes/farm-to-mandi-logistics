package com.agrismart.backend.model;

import jakarta.persistence.*;
import lombok.Data;

@Entity
@Table(name = "crate_escrow_assets")
@Data
public class CrateEscrowAsset {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true)
    private String crateSerialCode;

    private String fpoOwner;
    private Long assignedLotId;
    private String farmerName;
    private int crateQuantity;

    // State machine: HUB -> FARM -> TRUCK -> MANDI_AGENT -> RETURN_HUB
    private String custodyState = "HUB";

    private double upiHoldAmount;
    private String holdStatus = "HELD";
}
