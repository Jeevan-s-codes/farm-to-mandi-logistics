package com.agrismart.backend.model;

import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDateTime;

@Entity
@Table(name = "dispute_tickets")
@Data
public class DisputeTicket {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long lotId;
    private Long tripId;
    private String farmerName;
    private String reason;
    private double claimedWeightKg;
    private double weighbridgeWeightKg;
    @Lob
    @Column(columnDefinition = "LONGTEXT")
    private String photoDataUrl;
    private String status = "OPEN_REVIEW";
    private String resolutionNote;
    private LocalDateTime createdAt = LocalDateTime.now();
}
