package com.agrismart.backend.service;

import com.agrismart.backend.model.Payout;
import com.agrismart.backend.model.SquadAssignment;
import com.agrismart.backend.model.SquadRequest;
import com.agrismart.backend.model.Worker;
import com.agrismart.backend.repository.PayoutRepository;
import com.agrismart.backend.repository.SquadAssignmentRepository;
import com.agrismart.backend.repository.SquadRequestRepository;
import com.agrismart.backend.repository.WorkerRepository;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class LaborSquadService {

    private static final double WORKER_RADIUS_KM = 5.0;
    private static final double CHAINED_SHIFT_MAX_KM = 3.5;

    private final WorkerRepository workerRepo;
    private final SquadRequestRepository requestRepo;
    private final SquadAssignmentRepository assignmentRepo;
    private final PayoutRepository payoutRepo;
    private final NotificationService notificationService;

    public LaborSquadService(WorkerRepository workerRepo,
                             SquadRequestRepository requestRepo,
                             SquadAssignmentRepository assignmentRepo,
                             PayoutRepository payoutRepo,
                             NotificationService notificationService) {
        this.workerRepo = workerRepo;
        this.requestRepo = requestRepo;
        this.assignmentRepo = assignmentRepo;
        this.payoutRepo = payoutRepo;
        this.notificationService = notificationService;
    }

    public Map<String, Object> createAndGeoMatchSquad(SquadRequest req) {
        if ("QUINTALS".equalsIgnoreCase(req.getVolumeUnit())) {
            req.setCratesEquivalent((int) Math.max(1, Math.round(req.getVolumeAmount() * 4.0)));
        } else if ("ACRES".equalsIgnoreCase(req.getVolumeUnit())) {
            req.setCratesEquivalent((int) Math.max(4, Math.round(req.getVolumeAmount() * 18.0)));
        } else {
            req.setCratesEquivalent((int) Math.max(1, Math.round(req.getVolumeAmount())));
        }

        // Chained Shift Detection: check if adjacent farm within 3.5 km has a request on same date
        List<SquadRequest> sameDay = requestRepo.findByShiftDate(req.getShiftDate());
        String chainedGroupId = null;
        int shiftOrder = 1;
        for (SquadRequest other : sameDay) {
            double dist = haversineKm(req.getLatitude(), req.getLongitude(), other.getLatitude(), other.getLongitude());
            if (dist <= CHAINED_SHIFT_MAX_KM && !Objects.equals(other.getShiftWindow(), req.getShiftWindow())) {
                chainedGroupId = other.getChainedGroupId() != null ? other.getChainedGroupId() : "CHAIN-" + other.getId();
                other.setChainedGroupId(chainedGroupId);
                other.setStatus("CHAINED");
                requestRepo.save(other);
                shiftOrder = 2;
                break;
            }
        }

        req.setChainedGroupId(chainedGroupId);
        req.setStatus(chainedGroupId != null ? "CHAINED" : "OPEN");
        SquadRequest savedReq = requestRepo.save(req);

        // 5 km Geo-Match available workers sorted by skill relevance & distance
        List<Worker> available = workerRepo.findByAvailableTrue();
        List<Map.Entry<Worker, Double>> candidates = new ArrayList<>();
        for (Worker w : available) {
            double dist = haversineKm(savedReq.getLatitude(), savedReq.getLongitude(), w.getLatitude(), w.getLongitude());
            if (dist <= WORKER_RADIUS_KM) {
                candidates.add(Map.entry(w, Math.round(dist * 100.0) / 100.0));
            }
        }
        candidates.sort(Comparator.comparingDouble(Map.Entry::getValue));

        List<SquadAssignment> assigned = new ArrayList<>();
        Random rnd = new Random();
        for (int i = 0; i < Math.min(savedReq.getWorkersNeeded(), candidates.size()); i++) {
            Worker w = candidates.get(i).getKey();
            double distKm = candidates.get(i).getValue();

            SquadAssignment sa = new SquadAssignment();
            sa.setRequestId(savedReq.getId());
            sa.setWorkerId(w.getId());
            sa.setWorkerName(w.getName());
            sa.setWorkerPhone(w.getPhone());
            sa.setDistanceKm(distKm);
            sa.setCheckinOtp(String.valueOf(1000 + rnd.nextInt(9000)));
            sa.setCheckoutOtp(String.valueOf(1000 + rnd.nextInt(9000)));
            sa.setChainedShiftOrder(shiftOrder);
            sa.setStatus("ACCEPTED");
            assigned.add(assignmentRepo.save(sa));

            notificationService.sendAlert(
                    w.getPhone(),
                    "SMS",
                    "SQUAD_OFFERED",
                    "Shift Offered: " + savedReq.getCratesEquivalent() + " crates " + savedReq.getCropType() +
                            " at " + savedReq.getVillage() + " (" + distKm + " km). Check-in OTP: " + sa.getCheckinOtp()
            );
        }

        if (assigned.size() >= savedReq.getWorkersNeeded() && chainedGroupId == null) {
            savedReq.setStatus("FILLED");
            requestRepo.save(savedReq);
        }

        return Map.of("request", savedReq, "assignments", assigned, "chainedShift", chainedGroupId != null);
    }

    public SquadAssignment checkIn(Long assignmentId, String otp) {
        SquadAssignment sa = assignmentRepo.findById(assignmentId).orElseThrow();
        if (!Objects.equals(sa.getCheckinOtp(), otp)) {
            throw new IllegalArgumentException("Invalid Check-In OTP");
        }
        sa.setCheckedIn(true);
        sa.setStatus("CHECKED_IN");
        return assignmentRepo.save(sa);
    }

    public Map<String, Object> checkOutAndPay(Long assignmentId, String otp, int cratesCompleted, double ratingGiven) {
        SquadAssignment sa = assignmentRepo.findById(assignmentId).orElseThrow();
        if (!Objects.equals(sa.getCheckoutOtp(), otp)) {
            throw new IllegalArgumentException("Invalid Check-Out OTP");
        }
        SquadRequest req = requestRepo.findById(sa.getRequestId()).orElseThrow();

        sa.setCheckedOut(true);
        sa.setCratesCompleted(cratesCompleted);
        sa.setStatus("COMPLETED");
        assignmentRepo.save(sa);

        double wage = "PER_HOUR".equalsIgnoreCase(req.getPayMode())
                ? req.getRateAmount() * 4.0
                : cratesCompleted * req.getRateAmount();
        wage = Math.round(wage * 100.0) / 100.0;

        Payout payout = new Payout();
        payout.setRecipientType("WORKER");
        payout.setRecipientName(sa.getWorkerName());
        payout.setRecipientPhone(sa.getWorkerPhone());
        payout.setReferenceId(sa.getId());
        payout.setAmount(wage);
        payout.setUpiRef("UPI-SQ-" + (10000 + new Random().nextInt(89999)));
        payoutRepo.save(payout);

        workerRepo.findById(sa.getWorkerId()).ifPresent(w -> {
            double updatedRating = Math.round(((w.getRating() * 4 + ratingGiven) / 5.0) * 100.0) / 100.0;
            w.setRating(updatedRating);
            workerRepo.save(w);
        });

        notificationService.sendAlert(
                sa.getWorkerPhone(),
                "SMS",
                "WORKER_PAYOUT",
                "Payout Settled: INR " + wage + " (" + cratesCompleted + " crates) via " + payout.getUpiRef()
        );

        return Map.of("assignment", sa, "payout", payout);
    }

    public Map<String, Object> markNoShow(Long assignmentId) {
        SquadAssignment sa = assignmentRepo.findById(assignmentId).orElseThrow();
        sa.setStatus("NO_SHOW");
        assignmentRepo.save(sa);

        Worker worker = workerRepo.findById(sa.getWorkerId()).orElse(null);
        if (worker != null) {
            worker.setNoShowCount(worker.getNoShowCount() + 1);
            worker.setPenaltyBalance(worker.getPenaltyBalance() + 150.0);
            worker.setRating(Math.max(1.0, Math.round((worker.getRating() - 0.3) * 100.0) / 100.0));
            workerRepo.save(worker);
        }

        notificationService.sendAlert(
                sa.getWorkerPhone(),
                "SMS",
                "NO_SHOW_PENALTY",
                "No-show logged for shift #" + sa.getRequestId() + ". INR 150 reliability penalty applied."
        );
        return Map.of("assignment", sa, "worker", worker != null ? worker : Map.of());
    }

    private double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        final double R = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) *
                        Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
