CREATE TABLE IF NOT EXISTS users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(150),
    phone VARCHAR(30) UNIQUE,
    password VARCHAR(255),
    state VARCHAR(100),
    district VARCHAR(100),
    taluk VARCHAR(100),
    village VARCHAR(120),
    latitude DOUBLE NOT NULL DEFAULT 12.9141,
    longitude DOUBLE NOT NULL DEFAULT 77.4855
);

CREATE TABLE IF NOT EXISTS crop_profiles (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    crop_name VARCHAR(120) UNIQUE NOT NULL,
    ethylene_emission_level VARCHAR(20) NOT NULL,
    ethylene_sensitivity VARCHAR(20) NOT NULL,
    crush_resistance_tier INT NOT NULL,
    auction_window_start VARCHAR(20),
    auction_window_end VARCHAR(20),
    standby_eligible BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS pooled_trips (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    vehicle_type VARCHAR(80),
    max_capacity_kg DOUBLE NOT NULL,
    total_loaded_kg DOUBLE NOT NULL,
    total_trip_cost DOUBLE NOT NULL,
    trip_date DATE,
    pickup_slot VARCHAR(80),
    target_mandi VARCHAR(150),
    apmc_code VARCHAR(80),
    origin_lat DOUBLE NOT NULL,
    origin_lng DOUBLE NOT NULL,
    solo_fallback_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    auction_deadline_time VARCHAR(30) DEFAULT '07:30 AM',
    hard_pickup_cutoff_time VARCHAR(30) DEFAULT '06:00 AM',
    unified_entry_qr_code VARCHAR(150),
    backhaul_open BOOLEAN NOT NULL DEFAULT TRUE,
    backhaul_discount_pool DOUBLE NOT NULL DEFAULT 0,
    slack_buffer_kg DOUBLE NOT NULL DEFAULT 0,
    settlement_state VARCHAR(40) DEFAULT 'OPEN',
    route_distance_km DOUBLE NOT NULL DEFAULT 0,
    route_saved_km DOUBLE NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS harvest_lots (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    farmer_name VARCHAR(150),
    phone VARCHAR(30),
    village VARCHAR(120),
    taluk VARCHAR(100),
    district VARCHAR(100),
    state VARCHAR(100),
    crop_type VARCHAR(120),
    crate_count INT NOT NULL,
    weight_kg DOUBLE NOT NULL,
    volume_unit VARCHAR(20) DEFAULT 'CRATES',
    quintals DOUBLE NOT NULL DEFAULT 0,
    latitude DOUBLE NOT NULL,
    longitude DOUBLE NOT NULL,
    harvest_date DATE,
    pickup_slot VARCHAR(80),
    vehicle_choice VARCHAR(80),
    target_mandi VARCHAR(150),
    apmc_code VARCHAR(80),
    status VARCHAR(40) DEFAULT 'PENDING',
    assigned_trip_id BIGINT,
    allocated_cost DOUBLE NOT NULL DEFAULT 0,
    pickup_otp VARCHAR(12),
    apmc_gate_pass_id VARCHAR(120),
    needs_loader BOOLEAN NOT NULL DEFAULT FALSE,
    ethylene_emission VARCHAR(20) DEFAULT 'LOW',
    ethylene_sensitivity VARCHAR(20) DEFAULT 'LOW',
    crush_tier INT NOT NULL DEFAULT 2,
    micro_zone VARCHAR(40) DEFAULT 'MID_RACK_B',
    standby_eligible BOOLEAN NOT NULL DEFAULT FALSE,
    standby_discount_applied BOOLEAN NOT NULL DEFAULT FALSE,
    verified_weight_kg DOUBLE,
    escrow_locked_amount DOUBLE NOT NULL DEFAULT 0,
    settlement_delta DOUBLE NOT NULL DEFAULT 0,
    settlement_status VARCHAR(40) DEFAULT 'ESCROW_LOCKED',
    proxy_anchor_phone VARCHAR(30),
    anchor_commission DOUBLE NOT NULL DEFAULT 0,
    reserved_crates_count INT NOT NULL DEFAULT 0,
    detour_km DOUBLE NOT NULL DEFAULT 0,
    pickup_sequence INT NOT NULL DEFAULT 1,
    perishable_cutoff_time VARCHAR(30),
    cancelled BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS fare_adjustments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    lot_id BIGINT NOT NULL,
    trip_id BIGINT,
    farmer_name VARCHAR(150),
    previous_cost DOUBLE NOT NULL,
    new_cost DOUBLE NOT NULL,
    delta_refund DOUBLE NOT NULL,
    reason VARCHAR(80) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS backhaul_orders (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    trip_id BIGINT,
    farmer_name VARCHAR(150),
    village VARCHAR(120),
    shop_name VARCHAR(150),
    item_name VARCHAR(150),
    quantity INT NOT NULL DEFAULT 1,
    item_cost DOUBLE NOT NULL DEFAULT 0,
    backhaul_freight_fee DOUBLE NOT NULL DEFAULT 0,
    morning_rebate_credit DOUBLE NOT NULL DEFAULT 0,
    status VARCHAR(40) DEFAULT 'DISPATCHED_ON_RETURN'
);

CREATE TABLE IF NOT EXISTS crate_escrow_assets (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    crate_serial_code VARCHAR(100) UNIQUE,
    fpo_owner VARCHAR(150),
    assigned_lot_id BIGINT,
    farmer_name VARCHAR(150),
    crate_quantity INT NOT NULL DEFAULT 0,
    custody_state VARCHAR(40) DEFAULT 'HUB',
    upi_hold_amount DOUBLE NOT NULL DEFAULT 0,
    hold_status VARCHAR(30) DEFAULT 'HELD'
);

CREATE TABLE IF NOT EXISTS ivr_labor_alerts (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    farmer_name VARCHAR(150),
    village VARCHAR(120),
    crop_type VARCHAR(120),
    laborer_name VARCHAR(150),
    laborer_phone VARCHAR(30),
    radius_km DOUBLE NOT NULL DEFAULT 0,
    wage_offered DOUBLE NOT NULL DEFAULT 0,
    shift_window VARCHAR(80),
    ivr_status VARCHAR(30) DEFAULT 'RINGING',
    dtmf_key_pressed VARCHAR(10)
);

CREATE TABLE IF NOT EXISTS dispute_tickets (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    lot_id BIGINT NOT NULL,
    trip_id BIGINT,
    farmer_name VARCHAR(150),
    reason VARCHAR(255),
    claimed_weight_kg DOUBLE NOT NULL DEFAULT 0,
    weighbridge_weight_kg DOUBLE NOT NULL DEFAULT 0,
    photo_data_url LONGTEXT,
    status VARCHAR(40) DEFAULT 'OPEN_REVIEW',
    resolution_note VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
