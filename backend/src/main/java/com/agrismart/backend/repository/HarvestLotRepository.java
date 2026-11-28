package com.agrismart.backend.repository;

import com.agrismart.backend.model.HarvestLot;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;

public interface HarvestLotRepository extends JpaRepository<HarvestLot, Long> {
    List<HarvestLot> findByAssignedTripId(Long tripId);
    List<HarvestLot> findByHarvestDateAndTargetMandi(LocalDate harvestDate, String targetMandi);
    List<HarvestLot> findByHarvestDateAndTargetMandiAndStatus(
            LocalDate harvestDate, String targetMandi, String status);
}