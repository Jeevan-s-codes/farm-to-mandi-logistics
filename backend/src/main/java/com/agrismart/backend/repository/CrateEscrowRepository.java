package com.agrismart.backend.repository;

import com.agrismart.backend.model.CrateEscrowAsset;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface CrateEscrowRepository extends JpaRepository<CrateEscrowAsset, Long> {
    List<CrateEscrowAsset> findByAssignedLotId(Long lotId);
}
