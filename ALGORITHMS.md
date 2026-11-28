# KisanShare Core Algorithms & Complexity Analysis

## 1. Time-Aware Spatial Clustering (DBSCAN)
- **Grouping Key**: `(targetMandi, harvestDate, pickupSlot)` partitions incoming lots in $O(n)$ time.
- **Spatial Clustering**: Within each time-slot partition of size $m$, DBSCAN (`eps = 15.0 km`, `minPts = 1`) forms density-reachable farm clusters using Haversine great-circle distance.
- **Complexity**: $O(m^2)$ per time-slot partition (typically $m \le 50$, sub-millisecond execution).

## 2. Ethylene & Crush-Aware First-Fit Decreasing (FFD) Bin-Packing
- **Sorting**: Lots in each cluster are sorted descending by `crushTier` (heavy Tier-3 sacks on truck floor first) and then by `weightKg` in $O(k \log k)$.
- **Multi-Constraint Placement**: Each lot is placed into the first vehicle bin satisfying:
  1. Weight capacity including 15% elastic slack buffer: `loadedKg + lot.weightKg <= maxCap * 0.85`
  2. Biological & physics matrix (`CompatibilityScoringService`): blocks `HIGH` ethylene emitters (Tomato, Banana) from sharing micro-zones with `HIGH` sensitivity crops (Spinach, Okra, Beans), and enforces `FLOOR_ZONE_A` vs `TOP_RACK_C` stacking.
- **Complexity**: $O(k \log k + k \cdot B)$ where $B$ is the number of open trucks in the cluster.

## 3. Detour-Aware Proportional Cost Splitting & Immutable Ledger
- Each farmer's share combines **80% Weight Share** + **20% Marginal Detour Share**:
  $$\text{Share}_i = 0.8 \cdot C_{\text{net}} \cdot \frac{w_i}{\sum w_j} + 0.2 \cdot C_{\text{net}} \cdot \frac{d_i}{\sum d_j}$$
  (falling back to pure weight split when $\sum d_j = 0$).
- Every conversion (`SOLO_TO_POOLED`, `CANCELLATION_RESPLIT`, `BACKHAUL_REBATE`, `WEIGHBRIDGE_SETTLEMENT`) inserts an immutable `fare_adjustments` ledger record for full auditability.

## 4. Pickup Route Optimization (Nearest-Neighbour + 2-Opt)
- Constructs an initial pickup tour via greedy **Nearest-Neighbour** ($O(s^2)$) and iteratively eliminates crossing edges via **2-Opt swaps** until local optimality ($O(s^2)$ per improvement pass, $s \le 8$ stops per mini-truck).

## 5. Labor Squad Chained Shift Packing (5 km Radius)
- Filters available workers within $5.0\text{ km}$ matching crop skills and links adjacent farm shifts ($\le 3.5\text{ km}$ apart) into chained half-day schedules (`chained_shift_order = 1, 2`).
