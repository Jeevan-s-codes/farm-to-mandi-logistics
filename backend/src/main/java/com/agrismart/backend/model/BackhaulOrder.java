package com.agrismart.backend.model;

import jakarta.persistence.*;
import lombok.Data;

@Entity
@Table(name = "backhaul_orders")
@Data
public class BackhaulOrder {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long tripId;
    private String farmerName;
    private String village;
    private String shopName;
    private String itemName;
    private int quantity;
    private double itemCost;
    private double backhaulFreightFee;
    private double morningRebateCredit;
    private String status = "DISPATCHED_ON_RETURN";
}
