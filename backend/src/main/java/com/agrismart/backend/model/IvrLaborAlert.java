package com.agrismart.backend.model;

import jakarta.persistence.*;
import lombok.Data;

@Entity
@Table(name = "ivr_labor_alerts")
@Data
public class IvrLaborAlert {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String farmerName;
    private String village;
    private String cropType;
    private String laborerName;
    private String laborerPhone;
    private double radiusKm;
    private double wageOffered;
    private String shiftWindow;

    // RINGING, ACCEPTED_KEY_1, DECLINED_KEY_2
    private String ivrStatus = "RINGING";
    private String dtmfKeyPressed = "";
}
