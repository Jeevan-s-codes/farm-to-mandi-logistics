package com.agrismart.backend.model;

import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDateTime;

@Entity
@Table(name = "fare_adjustments")
@Data
public class FareAdjustment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long lotId;
    private Long tripId;
    private String farmerName;
    private double previousCost;
    private double newCost;
    private double deltaRefund;
    private String reason;
    private LocalDateTime createdAt = LocalDateTime.now();
}
