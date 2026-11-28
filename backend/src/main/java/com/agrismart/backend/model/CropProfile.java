package com.agrismart.backend.model;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "crop_profiles")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class CropProfile {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true)
    private String cropName;

    // LOW, MEDIUM, HIGH
    private String ethyleneEmissionLevel;

    // LOW, MEDIUM, HIGH
    private String ethyleneSensitivity;

    // 1 = Soft/Top-Rack, 2 = Medium, 3 = Heavy/Floor-Base
    private int crushResistanceTier;

    private String auctionWindowStart;
    private String auctionWindowEnd;
    private boolean standbyEligible;
}
