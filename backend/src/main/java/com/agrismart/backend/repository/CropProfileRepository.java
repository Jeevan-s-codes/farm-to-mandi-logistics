package com.agrismart.backend.repository;

import com.agrismart.backend.model.CropProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface CropProfileRepository extends JpaRepository<CropProfile, Long> {
    Optional<CropProfile> findByCropNameIgnoreCase(String cropName);
}
