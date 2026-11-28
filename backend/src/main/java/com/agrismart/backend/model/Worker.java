package com.agrismart.backend.model;

import jakarta.persistence.*;
import lombok.Data;

@Entity
@Table(name = "workers")
@Data
public class Worker {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;
    @Column(unique = true)
    private String phone;
    private String village;
    private String skills;
    private double latitude;
    private double longitude;
    private boolean available = true;
    private double rating = 4.8;
    private int noShowCount = 0;
    private double penaltyBalance = 0.0;
}
