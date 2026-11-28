package com.agrismart.backend.model;

import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDateTime;

@Entity
@Table(name = "sms_notifications")
@Data
public class SmsNotification {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String recipientPhone;
    private String channel = "SMS"; // SMS, WHATSAPP, IVR
    private String eventType;
    @Column(length = 500)
    private String messageBody;
    @Column(length = 600)
    private String kannadaBody;
    private String status = "SENT";
    private LocalDateTime createdAt = LocalDateTime.now();
}
