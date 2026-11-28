package com.agrismart.backend.model;

import jakarta.persistence.*;
import lombok.Data;

@Entity
@Table(name = "users")
@Data
public class UserAccount {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String fullName;
    @Column(unique = true)
    private String phone;
    private String password;

    private String state;
    private String district;
    private String taluk;
    private String village;
    private double latitude;
    private double longitude;
    private double reliabilityScore = 4.9;
    private int onTimePickups = 0;
    private int noShowCount = 0;
}
