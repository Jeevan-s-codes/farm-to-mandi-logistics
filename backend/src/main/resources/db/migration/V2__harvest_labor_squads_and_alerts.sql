CREATE TABLE IF NOT EXISTS workers (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    phone VARCHAR(30) UNIQUE NOT NULL,
    village VARCHAR(120) NOT NULL,
    skills VARCHAR(255) NOT NULL,
    latitude DOUBLE NOT NULL,
    longitude DOUBLE NOT NULL,
    available BOOLEAN NOT NULL DEFAULT TRUE,
    rating DOUBLE NOT NULL DEFAULT 4.8,
    no_show_count INT NOT NULL DEFAULT 0,
    penalty_balance DOUBLE NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS squad_requests (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    farmer_name VARCHAR(150) NOT NULL,
    farmer_phone VARCHAR(30),
    village VARCHAR(120),
    crop_type VARCHAR(120),
    volume_unit VARCHAR(20) NOT NULL DEFAULT 'CRATES',
    volume_amount DOUBLE NOT NULL,
    crates_equivalent INT NOT NULL,
    shift_date DATE,
    shift_window VARCHAR(80),
    workers_needed INT NOT NULL DEFAULT 3,
    pay_mode VARCHAR(20) NOT NULL DEFAULT 'PER_CRATE',
    rate_amount DOUBLE NOT NULL,
    latitude DOUBLE NOT NULL,
    longitude DOUBLE NOT NULL,
    status VARCHAR(40) DEFAULT 'OPEN',
    chained_group_id VARCHAR(60),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS squad_assignments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    request_id BIGINT NOT NULL,
    worker_id BIGINT NOT NULL,
    worker_name VARCHAR(150),
    worker_phone VARCHAR(30),
    distance_km DOUBLE NOT NULL DEFAULT 0,
    checkin_otp VARCHAR(12),
    checkout_otp VARCHAR(12),
    checked_in BOOLEAN NOT NULL DEFAULT FALSE,
    checked_out BOOLEAN NOT NULL DEFAULT FALSE,
    crates_completed INT NOT NULL DEFAULT 0,
    chained_shift_order INT NOT NULL DEFAULT 1,
    status VARCHAR(30) DEFAULT 'ACCEPTED'
);

CREATE TABLE IF NOT EXISTS payouts (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    recipient_type VARCHAR(40) NOT NULL,
    recipient_name VARCHAR(150) NOT NULL,
    recipient_phone VARCHAR(30),
    reference_id BIGINT,
    amount DOUBLE NOT NULL,
    upi_ref VARCHAR(80),
    status VARCHAR(30) DEFAULT 'SETTLED',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sms_notifications (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    recipient_phone VARCHAR(30),
    channel VARCHAR(20) DEFAULT 'SMS',
    event_type VARCHAR(50),
    message_body VARCHAR(500),
    status VARCHAR(30) DEFAULT 'SENT',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT IGNORE INTO workers (id, name, phone, village, skills, latitude, longitude, available, rating, no_show_count, penalty_balance) VALUES
(1, 'Ramaiah K', '9880112233', 'Tavarekere', 'Tomato Picking,Beans Picking,Crate Loading', 12.9280, 77.4690, TRUE, 4.9, 0, 0),
(2, 'Mahadevamma S', '9900445566', 'Kengeri', 'Tomato Picking,Spinach Cutting,Grading', 12.9105, 77.4820, TRUE, 4.95, 0, 0),
(3, 'Suresh Gowda', '9740881122', 'Kengeri', 'Ragi Cutting,Onion Bagging,Crate Loading', 12.9195, 77.4950, TRUE, 4.8, 0, 0),
(4, 'Lakshmi Bai', '9611778899', 'Bidadi', 'Tomato Picking,Okra Picking,Banana Cutting', 12.9050, 77.4720, TRUE, 4.85, 0, 0),
(5, 'Kempegowda M', '9844223311', 'Kaggalipura', 'Ragi Cutting,Paddy Harvesting,Heavy Loading', 12.8980, 77.5010, TRUE, 4.75, 0, 0);
