package com.agrismart.backend.repository;

import com.agrismart.backend.model.BackhaulOrder;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface BackhaulOrderRepository extends JpaRepository<BackhaulOrder, Long> {
    List<BackhaulOrder> findByTripId(Long tripId);
}
