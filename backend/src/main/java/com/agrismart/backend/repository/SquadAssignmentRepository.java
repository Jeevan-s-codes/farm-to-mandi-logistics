package com.agrismart.backend.repository;

import com.agrismart.backend.model.SquadAssignment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SquadAssignmentRepository extends JpaRepository<SquadAssignment, Long> {
    List<SquadAssignment> findByRequestId(Long requestId);
}
