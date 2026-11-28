package com.agrismart.backend.repository;

import com.agrismart.backend.model.SquadRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;

public interface SquadRequestRepository extends JpaRepository<SquadRequest, Long> {
    List<SquadRequest> findByShiftDate(LocalDate shiftDate);
}
