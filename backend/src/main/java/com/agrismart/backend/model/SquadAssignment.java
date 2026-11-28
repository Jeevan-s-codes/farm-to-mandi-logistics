package com.agrismart.backend.model;

import jakarta.persistence.*;
import lombok.Data;

@Entity
@Table(name = "squad_assignments")
@Data
public class SquadAssignment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long requestId;
    private Long workerId;
    private String workerName;
    private String workerPhone;
    private double distanceKm;
    private String checkinOtp;
    private String checkoutOtp;
    private boolean checkedIn = false;
    private boolean checkedOut = false;
    private int cratesCompleted = 0;
    private int chainedShiftOrder = 1;
    private String status = "ACCEPTED"; // ACCEPTED, CHECKED_IN, COMPLETED, NO_SHOW
}
