package com.agrismart.backend.repository;

import com.agrismart.backend.model.PooledTrip;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;

public interface PooledTripRepository extends JpaRepository<PooledTrip, Long> {
    List<PooledTrip> findByTripDateAndPickupSlotAndTargetMandi(
            LocalDate tripDate, String pickupSlot, String targetMandi);
}