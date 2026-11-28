package com.agrismart.backend.model;

import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDateTime;

@Entity
@Table(name = "payouts")
@Data
public class Payout {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String recipientType; // DRIVER, WORKER, LOADER, FARMER_REFUND
    private String recipientName;
    private String recipientPhone;
    private Long referenceId;
    private double amount;
    private String upiRef;
    private String status = "SETTLED";
    private LocalDateTime createdAt = LocalDateTime.now();
}
