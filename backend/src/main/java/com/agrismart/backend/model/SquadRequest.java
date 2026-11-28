package com.agrismart.backend.model;

import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "squad_requests")
@Data
public class SquadRequest {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String farmerName;
    private String farmerPhone;
    private String village;
    private String cropType;
    private String volumeUnit = "CRATES"; // CRATES, QUINTALS, ACRES
    private double volumeAmount;
    private int cratesEquivalent;
    private LocalDate shiftDate;
    private String shiftWindow;
    private int workersNeeded = 3;
    private String payMode = "PER_CRATE"; // PER_CRATE, PER_HOUR
    private double rateAmount;
    private double latitude;
    private double longitude;
    private String status = "OPEN"; // OPEN, FILLED, CHAINED, IN_PROGRESS, COMPLETED
    private String chainedGroupId;
    private LocalDateTime createdAt = LocalDateTime.now();
}
