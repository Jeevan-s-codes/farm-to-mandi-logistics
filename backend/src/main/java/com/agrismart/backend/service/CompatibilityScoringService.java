package com.agrismart.backend.service;

import com.agrismart.backend.model.CropProfile;
import com.agrismart.backend.model.HarvestLot;
import com.agrismart.backend.repository.CropProfileRepository;
import org.springframework.stereotype.Service;

import java.util.*;

/**
 * Multi-Constraint Compatibility Matrix & Weighted Constraint-Satisfaction Scorer.
 * Evaluates ethylene emission/sensitivity conflicts and crate-stacking crush tiers.
 */
@Service
public class CompatibilityScoringService {

    private final CropProfileRepository cropRepo;

    public CompatibilityScoringService(CropProfileRepository cropRepo) {
        this.cropRepo = cropRepo;
    }

    public CropProfile resolveProfile(String cropName) {
        if (cropName != null) {
            Optional<CropProfile> dbProfile = cropRepo.findByCropNameIgnoreCase(cropName);
            if (dbProfile.isPresent()) return dbProfile.get();
        }
        return defaultBiologicalProfile(cropName == null ? "" : cropName);
    }

    public Map<String, Object> evaluateCompatibility(String incomingCrop, List<HarvestLot> existingLoads) {
        CropProfile incoming = resolveProfile(incomingCrop);
        int score = 100;
        List<String> warnings = new ArrayList<>();
        boolean hardConflict = false;

        String assignedZone = assignMicroZone(incoming.getCrushResistanceTier());
        String stackingRule = stackingDescription(incoming.getCrushResistanceTier());

        for (HarvestLot existing : existingLoads) {
            CropProfile exProfile = resolveProfile(existing.getCropType());

            // Rule 1: High Ethylene Emission vs High Ethylene Sensitivity
            if (isEthyleneClash(incoming, exProfile) || isEthyleneClash(exProfile, incoming)) {
                score -= 55;
                hardConflict = true;
                warnings.add("Ethylene rot risk: " + incoming.getCropName() + " cannot share micro-zone with " + existing.getCropType());
            } else if ("HIGH".equals(incoming.getEthyleneEmissionLevel()) && "MEDIUM".equals(exProfile.getEthyleneSensitivity())) {
                score -= 15;
                warnings.add("Ventilation partition required between " + incoming.getCropName() + " and " + existing.getCropType());
            }

            // Rule 2: Crush-Resistance Tier enforcement
            if (incoming.getCrushResistanceTier() == 1 && exProfile.getCrushResistanceTier() == 3) {
                score -= 5;
                stackingRule = "TOP_RACK_B: Place soft crates (" + incoming.getCropName() + ") strictly ABOVE heavy sacks (" + existing.getCropType() + ")";
            } else if (incoming.getCrushResistanceTier() == 3 && exProfile.getCrushResistanceTier() == 1) {
                score -= 5;
                stackingRule = "FLOOR_ZONE_A: Load heavy sacks (" + incoming.getCropName() + ") on truck floor BELOW soft crates (" + existing.getCropType() + ")";
            }
        }

        score = Math.max(0, Math.min(100, score));
        boolean compatible = !hardConflict && score >= 50;

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("compatible", compatible);
        result.put("score", score);
        result.put("ethyleneEmission", incoming.getEthyleneEmissionLevel());
        result.put("ethyleneSensitivity", incoming.getEthyleneSensitivity());
        result.put("crushTier", incoming.getCrushResistanceTier());
        result.put("assignedMicroZone", assignedZone);
        result.put("stackingRule", stackingRule);
        result.put("auctionWindow", incoming.getAuctionWindowStart() + " - " + incoming.getAuctionWindowEnd());
        result.put("standbyEligible", incoming.isStandbyEligible());
        result.put("warnings", warnings);
        return result;
    }

    private boolean isEthyleneClash(CropProfile emitter, CropProfile receiver) {
        return "HIGH".equalsIgnoreCase(emitter.getEthyleneEmissionLevel())
                && "HIGH".equalsIgnoreCase(receiver.getEthyleneSensitivity());
    }

    private String assignMicroZone(int crushTier) {
        if (crushTier >= 3) return "FLOOR_ZONE_A";
        if (crushTier == 2) return "MID_RACK_B";
        return "TOP_RACK_C";
    }

    private String stackingDescription(int crushTier) {
        if (crushTier >= 3) return "Heavy Tier-3 Base (Stack on truck floor only)";
        if (crushTier == 2) return "Medium Tier-2 Mid-Deck (Ventilated crates)";
        return "Soft Tier-1 Top-Rack (Zero weight on top)";
    }

    private CropProfile defaultBiologicalProfile(String cropName) {
        String lower = cropName.toLowerCase();
        if (lower.contains("tomato")) {
            return new CropProfile(null, cropName, "HIGH", "LOW", 1, "06:30", "08:00", false);
        }
        if (lower.contains("banana") || lower.contains("mango") || lower.contains("guava")) {
            return new CropProfile(null, cropName, "HIGH", "MEDIUM", 1, "06:00", "08:00", false);
        }
        if (lower.contains("spinach") || lower.contains("palak") || lower.contains("coriander")
                || lower.contains("cucumber") || lower.contains("okra") || lower.contains("bhindi")
                || lower.contains("beans") || lower.contains("cauliflower") || lower.contains("cabbage")) {
            return new CropProfile(null, cropName, "LOW", "HIGH", 1, "05:30", "07:30", false);
        }
        if (lower.contains("onion") || lower.contains("potato") || lower.contains("garlic") || lower.contains("ginger")) {
            return new CropProfile(null, cropName, "LOW", "LOW", 3, "08:00", "11:30", true);
        }
        if (lower.contains("ragi") || lower.contains("paddy") || lower.contains("groundnut")
                || lower.contains("tur") || lower.contains("jaggery") || lower.contains("byadgi")) {
            return new CropProfile(null, cropName, "LOW", "LOW", 3, "09:00", "13:00", true);
        }
        return new CropProfile(null, cropName, "LOW", "MEDIUM", 2, "06:30", "09:00", false);
    }
}
