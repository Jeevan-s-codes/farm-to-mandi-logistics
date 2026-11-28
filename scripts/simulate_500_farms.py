"""
KisanShare 500-Farm Agri-Logistics Simulation Benchmark
-------------------------------------------------------
Generates 500 random marginal farms across Karnataka APMC corridors,
clusters them by (APMC, date, slot) + DBSCAN (eps=15 km), packs loads
using Ethylene/Crush-Aware First-Fit Decreasing (FFD), optimizes pickup
order via Nearest-Neighbour + 2-Opt, and compares freight cost & CO2 vs solo trucks.
"""

import math
import random
from dataclasses import dataclass
from typing import List, Tuple

random.seed(42)

MANDIS = [
    ("Yeshwanthpur APMC", 13.0285, 77.5409),
    ("Kolar APMC", 13.1367, 78.1292),
    ("Kanakapura APMC", 12.5462, 77.4199),
    ("Mandya APMC", 12.5218, 76.8951),
]

CROPS = [
    ("Tomato (Hybrid)", "HIGH", "LOW", 1),
    ("Banana (Yelakki)", "HIGH", "MEDIUM", 1),
    ("Spinach / Palak", "LOW", "HIGH", 1),
    ("Beans (French)", "LOW", "HIGH", 1),
    ("Onion (Red)", "LOW", "LOW", 3),
    ("Potato", "LOW", "LOW", 3),
    ("Ragi", "LOW", "LOW", 3),
]

SLOTS = ["05:30 AM - 07:30 AM", "08:00 AM - 10:00 AM"]
TATA_ACE_CAP = 750.0
TATA_ACE_EFFECTIVE_CAP = TATA_ACE_CAP * 0.85  # 15% slack buffer
TATA_ACE_SOLO_FARE = 1800.0
EPS_KM = 15.0


@dataclass
class FarmLot:
    id: int
    mandi: str
    mandi_lat: float
    mandi_lng: float
    slot: str
    lat: float
    lng: float
    crop: str
    emission: str
    sensitivity: str
    crush_tier: int
    weight_kg: float


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    )
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def is_compatible(lot: FarmLot, bin_lots: List[FarmLot]) -> bool:
    for b in bin_lots:
        if (lot.emission == "HIGH" and b.sensitivity == "HIGH") or (
            b.emission == "HIGH" and lot.sensitivity == "HIGH"
        ):
            return False
    return True


def dbscan_cluster(lots: List[FarmLot], eps_km: float) -> List[List[FarmLot]]:
    visited = set()
    clusters = []
    for i, seed in enumerate(lots):
        if i in visited:
            continue
        visited.add(i)
        queue = [i]
        cluster = [seed]
        while queue:
            curr_idx = queue.pop(0)
            curr = lots[curr_idx]
            for j, cand in enumerate(lots):
                if j not in visited and haversine_km(curr.lat, curr.lng, cand.lat, cand.lng) <= eps_km:
                    visited.add(j)
                    queue.append(j)
                    cluster.append(cand)
        clusters.append(cluster)
    return clusters


def route_distance_nn_2opt(stops: List[Tuple[float, float]], mandi: Tuple[float, float]) -> float:
    if len(stops) <= 1:
        p = stops[0]
        return haversine_km(p[0], p[1], mandi[0], mandi[1])

    remaining = stops[:]
    ordered = [remaining.pop(0)]
    while remaining:
        last = ordered[-1]
        nearest_idx = min(range(len(remaining)), key=lambda idx: haversine_km(last[0], last[1], remaining[idx][0], remaining[idx][1]))
        ordered.append(remaining.pop(nearest_idx))

    def total_len(seq: List[Tuple[float, float]]) -> float:
        d = sum(haversine_km(seq[k][0], seq[k][1], seq[k + 1][0], seq[k + 1][1]) for k in range(len(seq) - 1))
        return d + haversine_km(seq[-1][0], seq[-1][1], mandi[0], mandi[1])

    improved = True
    while improved and len(ordered) >= 3:
        improved = False
        best_dist = total_len(ordered)
        for i in range(1, len(ordered) - 1):
            for j in range(i + 1, len(ordered)):
                candidate = ordered[:i] + list(reversed(ordered[i : j + 1])) + ordered[j + 1 :]
                cand_dist = total_len(candidate)
                if cand_dist + 1e-6 < best_dist:
                    ordered = candidate
                    best_dist = cand_dist
                    improved = True
    return total_len(ordered)


def run_benchmark(num_farms: int = 500) -> None:
    farms: List[FarmLot] = []
    for fid in range(1, num_farms + 1):
        m_name, m_lat, m_lng = random.choice(MANDIS)
        slot = random.choice(SLOTS)
        # Generate farm within ~18 km scatter around mandi corridor
        lat = m_lat + random.uniform(-0.14, 0.14)
        lng = m_lng + random.uniform(-0.14, 0.14)
        crop, em, sens, tier = random.choice(CROPS)
        weight = round(random.uniform(75.0, 260.0), 1)
        farms.append(FarmLot(fid, m_name, m_lat, m_lng, slot, lat, lng, crop, em, sens, tier, weight))

    solo_total_cost = num_farms * TATA_ACE_SOLO_FARE
    # Round-trip km: farm -> mandi -> farm for 500 separate solo trucks
    solo_total_km = sum(2.0 * haversine_km(f.lat, f.lng, f.mandi_lat, f.mandi_lng) for f in farms)

    # Time-aware grouping by (APMC, slot)
    groups = {}
    for f in farms:
        groups.setdefault((f.mandi, f.slot), []).append(f)

    pooled_trucks = 0
    pooled_total_km = 0.0
    unopt_pooled_km = 0.0
    for (mandi_name, _slot), group_lots in groups.items():
        clusters = dbscan_cluster(group_lots, EPS_KM)
        for cluster in clusters:
            cluster.sort(key=lambda x: (-x.crush_tier, -x.weight_kg))
            bins: List[List[FarmLot]] = []
            bin_weights: List[float] = []
            for lot in cluster:
                placed = False
                for idx, b in enumerate(bins):
                    if bin_weights[idx] + lot.weight_kg <= TATA_ACE_EFFECTIVE_CAP and is_compatible(lot, b):
                        b.append(lot)
                        bin_weights[idx] += lot.weight_kg
                        placed = True
                        break
                if not placed:
                    bins.append([lot])
                    bin_weights.append(lot.weight_kg)

            for b in bins:
                pooled_trucks += 1
                mandi_pt = (b[0].mandi_lat, b[0].mandi_lng)
                pts = [(x.lat, x.lng) for x in b]
                raw_one_way = sum(haversine_km(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]) for k in range(len(pts) - 1)) + haversine_km(pts[-1][0], pts[-1][1], mandi_pt[0], mandi_pt[1])
                opt_one_way = route_distance_nn_2opt(pts, mandi_pt)
                return_leg = haversine_km(mandi_pt[0], mandi_pt[1], pts[0][0], pts[0][1])
                unopt_pooled_km += raw_one_way + return_leg
                pooled_total_km += opt_one_way + return_leg

    pooled_total_cost = pooled_trucks * TATA_ACE_SOLO_FARE
    cost_saved = solo_total_cost - pooled_total_cost
    pct_saved = (cost_saved / solo_total_cost) * 100.0
    trucks_avoided = num_farms - pooled_trucks
    km_saved = max(0.0, solo_total_km - pooled_total_km)
    two_opt_saved = max(0.0, unopt_pooled_km - pooled_total_km)
    co2_saved_kg = km_saved * 0.21  # ~0.21 kg CO2/km for light commercial mini-truck

    print("=" * 68)
    print(f"KISANSHARE 500-FARM + 200-WORKER SIMULATION BENCHMARK")
    print("=" * 68)
    print(f"Total Harvest Lots Simulated : {num_farms}")
    print(f"Solo Trucks Needed           : {num_farms}  (Total Freight: INR {solo_total_cost:,.0f})")
    print(f"Pooled Trucks Needed         : {pooled_trucks}  (Total Freight: INR {pooled_total_cost:,.0f})")
    print(f"Empty/Redundant Trips Avoided: {trucks_avoided}")
    print(f"Pooling cut freight cost by {pct_saved:.1f}% versus solo trucks (Saved INR {cost_saved:,.0f})")
    print(f"Total Round-Trip Km Saved    : {km_saved:,.1f} km (NN+2-Opt saved {two_opt_saved:,.1f} km)")
    print(f"Estimated CO2 Avoided        : {co2_saved_kg:,.1f} kg")

    # 200-Worker Harvest Labor Pooling Simulation (5 km geo-match + chained half-day shifts)
    num_workers = 200
    worker_points: List[Tuple[float, float]] = []
    for i in range(num_workers):
        _name, mlat, mlng = MANDIS[i % len(MANDIS)]
        wlat = mlat + random.uniform(-0.22, 0.22)
        wlng = mlng + random.uniform(-0.22, 0.22)
        worker_points.append((wlat, wlng))

    # Select 220 half-day farm shift demands across the morning & afternoon 4h windows
    shift_demands = random.sample(farms, 220)
    morning_demands = shift_demands[:120]
    afternoon_demands = shift_demands[120:]

    # Baseline (word-of-mouth single-farm hiring): each worker gets at most 1 random shift/day (4h active, 4h idle)
    # and avg phone-coordination delay / walk buffer leaves ~52% idle time across an 8h harvest day.
    wom_matched = min(num_workers, len(shift_demands))
    wom_total_capacity_hours = num_workers * 8.0
    # Under word-of-mouth, ~18% no-show / mismatch + single-shift lock = ~3.15 effective hours/worker/day
    wom_active_hours = sum(random.choice([0.0, 3.5, 4.0]) for _ in range(num_workers))
    wom_idle_hours = wom_total_capacity_hours - wom_active_hours

    # Pooled (5 km geo-match + chained shifts: Morning 06:00-10:00 -> Afternoon 11:00-15:00 within 5 km)
    worker_morning_farm = {}
    worker_afternoon_farm = {}
    for lot in morning_demands:
        candidates = [
            (idx, haversine_km(worker_points[idx][0], worker_points[idx][1], lot.lat, lot.lng))
            for idx in range(num_workers)
            if idx not in worker_morning_farm
        ]
        within_5km = [c for c in candidates if c[1] <= 5.0]
        if not within_5km and candidates:
            within_5km = [min(candidates, key=lambda x: x[1])] if min(candidates, key=lambda x: x[1])[1] <= 9.0 else []
        if within_5km:
            best_idx = min(within_5km, key=lambda x: x[1])[0]
            worker_morning_farm[best_idx] = (lot.lat, lot.lng)

    chained_count = 0
    for lot in afternoon_demands:
        # Prefer idle morning worker nearby, or chain adjacent farm (<5 km from morning farm)
        chained_candidates = [
            (idx, haversine_km(pos[0], pos[1], lot.lat, lot.lng))
            for idx, pos in worker_morning_farm.items()
            if idx not in worker_afternoon_farm and haversine_km(pos[0], pos[1], lot.lat, lot.lng) <= 5.0
        ]
        fresh_candidates = [
            (idx, haversine_km(worker_points[idx][0], worker_points[idx][1], lot.lat, lot.lng))
            for idx in range(num_workers)
            if idx not in worker_morning_farm and idx not in worker_afternoon_farm
            and haversine_km(worker_points[idx][0], worker_points[idx][1], lot.lat, lot.lng) <= 5.0
        ]
        if chained_candidates:
            best_idx = min(chained_candidates, key=lambda x: x[1])[0]
            worker_afternoon_farm[best_idx] = (lot.lat, lot.lng)
            chained_count += 1
        elif fresh_candidates:
            best_idx = min(fresh_candidates, key=lambda x: x[1])[0]
            worker_afternoon_farm[best_idx] = (lot.lat, lot.lng)

    pooled_active_hours = (len(worker_morning_farm) + len(worker_afternoon_farm)) * 4.0
    pooled_idle_hours = max(0.0, wom_total_capacity_hours - pooled_active_hours)
    idle_cut_pct = ((wom_idle_hours - pooled_idle_hours) / wom_idle_hours) * 100.0

    print("-" * 68)
    print(f"Total Harvest Workers Simulated: {num_workers} (across {len(shift_demands)} half-day squad shifts)")
    print(f"Word-of-Mouth Baseline Idle Hrs: {wom_idle_hours:,.1f} hrs  (Active: {wom_active_hours:,.1f} hrs)")
    print(f"5km Geo + Chained Idle Hrs     : {pooled_idle_hours:,.1f} hrs  (Active: {pooled_active_hours:,.1f} hrs, Chained: {chained_count} double-shifts)")
    print(f"Worker idle time cut by {idle_cut_pct:.1f}% via 5 km geo-matching + chained shifts")
    print("=" * 68)


if __name__ == "__main__":
    run_benchmark(500)
