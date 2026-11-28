package com.agrismart.backend.repository;

import com.agrismart.backend.model.FareAdjustment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface FareAdjustmentRepository extends JpaRepository<FareAdjustment, Long> {
    List<FareAdjustment> findByLotIdOrderByIdDesc(Long lotId);
    List<FareAdjustment> findByTripIdOrderByIdDesc(Long tripId);
}
